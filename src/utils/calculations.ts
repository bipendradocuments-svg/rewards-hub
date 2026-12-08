import {
  MembershipAccount,
  PointsExpiryBatch,
  PointsTransaction,
  ReminderOverride,
  ReminderTargetType,
  VoucherBenefit,
} from '../types/domain';
import { addMonthsIso, daysUntil, formatPoints, todayIso } from './format';

export interface ComputedMembershipSummary {
  membership: MembershipAccount;
  currentBalance: number;
  estimatedValueInr: number;
  activeBatches: PointsExpiryBatch[];
  expiringWithin90dPoints: number;
  nextExpiryDate?: string;
  nextExpiryKind?: 'batch' | 'inactivity' | 'renewal';
  lastActivityDate?: string;
  transactionCount: number;
}

export interface UnifiedExpiryItem {
  id: string; // deterministic key matching ReminderOverride.id
  targetType: ReminderTargetType;
  targetId?: string;
  membershipId?: string;
  title: string;
  subtitle: string;
  programmeName: string;
  amountLabel: string;
  expiryRuleKind: 'fixed_date' | 'inactivity';
  expiryDate: string;
  daysRemaining: number;
  urgency: 'expired' | 'urgent' | 'soon' | 'upcoming' | 'scheduled';
  leadDays: number[];
  triggeredMilestoneDays?: number;
  status: 'active' | 'snoozed' | 'completed' | 'dismissed';
  snoozedUntil?: string;
  isSnoozedCurrently: boolean;
  isCustom: boolean;
  navigationPath: string;
  notes?: string;
}

export interface PortfolioValuationSummary {
  totalEstimatedLoyaltyValueInr: number;
  totalGuaranteedVoucherValueInr: number;
  totalEstimatedBenefitValueInr: number;
  combinedPortfolioValueInr: number;
  individualLoyaltyValueInr: number;
  familyPooledLoyaltyValueInr: number;
  byProgramme: {
    membershipId: string;
    programmeName: string;
    category: MembershipAccount['category'];
    balance: number;
    currencyUnit: string;
    unitValueInr: number;
    estimatedValueInr: number;
    sharePercent: number;
    isFamilyPooled: boolean;
  }[];
}

export function calculateMembershipBalance(
  membership: Pick<MembershipAccount, 'id' | 'openingBalance'>,
  transactions: PointsTransaction[]
): number {
  const txSum = transactions
    .filter((tx) => tx.membershipId === membership.id)
    .reduce((acc, tx) => acc + tx.pointsDelta, 0);
  return Math.max(0, membership.openingBalance + txSum);
}

export function getLastQualifyingActivityDate(
  membership: Pick<MembershipAccount, 'id' | 'joiningDate'>,
  transactions: PointsTransaction[]
): string | undefined {
  const accountTxs = transactions
    .filter((tx) => tx.membershipId === membership.id && tx.pointsDelta !== 0)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (accountTxs.length > 0) {
    return accountTxs[0].date;
  }
  return membership.joiningDate;
}

export function computeInactivityExpiryDate(
  membership: Pick<MembershipAccount, 'id' | 'expiryRuleType' | 'inactivityMonths' | 'joiningDate'>,
  transactions: PointsTransaction[]
): string | undefined {
  if (membership.expiryRuleType !== 'inactivity_months' || !membership.inactivityMonths) {
    return undefined;
  }
  const anchorDate = getLastQualifyingActivityDate(membership, transactions);
  if (!anchorDate) return undefined;
  return addMonthsIso(anchorDate, membership.inactivityMonths);
}

/**
 * Deducts redeemed/transferred points across active PointsExpiryBatch items in FIFO order
 * (earliest expiryDate first) so individual batch balances remain accurate.
 */
export function deductFromBatchesFIFO(
  batches: PointsExpiryBatch[],
  pointsToDeduct: number,
  referenceDate = todayIso()
): PointsExpiryBatch[] {
  let remainingToDeduct = Math.max(0, Math.abs(pointsToDeduct));
  const sorted = [...batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  return sorted.map((batch) => {
    if (batch.expiryDate < referenceDate && batch.remainingPoints > 0) {
      return { ...batch, status: 'expired' as const };
    }
    if (remainingToDeduct <= 0 || batch.status !== 'active' || batch.remainingPoints <= 0) {
      return batch;
    }
    const deducted = Math.min(batch.remainingPoints, remainingToDeduct);
    remainingToDeduct -= deducted;
    const nextRemaining = batch.remainingPoints - deducted;
    return {
      ...batch,
      remainingPoints: nextRemaining,
      status: nextRemaining === 0 ? ('depleted' as const) : ('active' as const),
    };
  });
}

export function computeMembershipSummaries(
  memberships: MembershipAccount[],
  transactions: PointsTransaction[],
  batches: PointsExpiryBatch[],
  referenceDate = todayIso()
): ComputedMembershipSummary[] {
  return memberships.map((membership) => {
    const accountTxs = transactions.filter((tx) => tx.membershipId === membership.id);
    const currentBalance = calculateMembershipBalance(membership, accountTxs);
    const estimatedValueInr = currentBalance * (membership.estimatedInrPerUnit || 0);

    const activeBatches = batches
      .filter(
        (b) =>
          b.membershipId === membership.id &&
          b.remainingPoints > 0 &&
          b.status === 'active'
      )
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    let expiringWithin90dPoints = 0;
    let nextExpiryDate: string | undefined;
    let nextExpiryKind: 'batch' | 'inactivity' | 'renewal' | undefined;

    if (activeBatches.length > 0) {
      nextExpiryDate = activeBatches[0].expiryDate;
      nextExpiryKind = 'batch';
      expiringWithin90dPoints = activeBatches
        .filter((b) => {
          const d = daysUntil(b.expiryDate, referenceDate);
          return d >= 0 && d <= 90;
        })
        .reduce((sum, b) => sum + b.remainingPoints, 0);
    } else if (membership.expiryRuleType === 'inactivity_months' && currentBalance > 0) {
      const inactivityDate = computeInactivityExpiryDate(membership, accountTxs);
      if (inactivityDate) {
        nextExpiryDate = inactivityDate;
        nextExpiryKind = 'inactivity';
        const d = daysUntil(inactivityDate, referenceDate);
        if (d >= 0 && d <= 90) {
          expiringWithin90dPoints = currentBalance;
        }
      }
    } else if (membership.renewalDate) {
      nextExpiryDate = membership.renewalDate;
      nextExpiryKind = 'renewal';
    }

    return {
      membership,
      currentBalance,
      estimatedValueInr,
      activeBatches,
      expiringWithin90dPoints,
      nextExpiryDate,
      nextExpiryKind,
      lastActivityDate: getLastQualifyingActivityDate(membership, accountTxs),
      transactionCount: accountTxs.length,
    };
  });
}

function classifyUrgency(daysRemaining: number): UnifiedExpiryItem['urgency'] {
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining <= 14) return 'urgent';
  if (daysRemaining <= 45) return 'soon';
  if (daysRemaining <= 90) return 'upcoming';
  return 'scheduled';
}

function findTriggeredMilestone(daysRemaining: number, leadDays: number[]): number | undefined {
  if (daysRemaining < 0) return 0;
  const sortedAsc = [...leadDays].sort((a, b) => a - b);
  return sortedAsc.find((milestone) => daysRemaining <= milestone);
}

function mapCategoryToTargetType(category: MembershipAccount['category']): ReminderTargetType {
  if (category === 'airlines') return 'airline_miles';
  if (category === 'hotels') return 'hotel_points';
  if (category === 'cards') return 'credit_card_rewards';
  return 'loyalty_points';
}

function mapVoucherToTargetType(category: VoucherBenefit['category']): ReminderTargetType {
  switch (category) {
    case 'free_night':
      return 'free_night_certificate';
    case 'flight_voucher':
    case 'flight_upgrade':
      return 'flight_voucher';
    case 'hotel_voucher':
    case 'room_upgrade':
      return 'hotel_voucher';
    case 'lounge_pass':
      return 'lounge_pass';
    default:
      return 'other_benefit';
  }
}

export function deriveUnifiedExpiryAlerts(params: {
  memberships: MembershipAccount[];
  transactions: PointsTransaction[];
  batches: PointsExpiryBatch[];
  vouchers: VoucherBenefit[];
  reminderOverrides: ReminderOverride[];
  defaultLeadDays: number[];
  referenceDate?: string;
}): UnifiedExpiryItem[] {
  const {
    memberships,
    transactions,
    batches,
    vouchers,
    reminderOverrides,
    defaultLeadDays,
    referenceDate = todayIso(),
  } = params;

  const overrideMap = new Map<string, ReminderOverride>();
  for (const ov of reminderOverrides) {
    overrideMap.set(ov.id, ov);
  }

  const activeMemberships = memberships.filter((m) => !m.isArchived);
  const membershipMap = new Map(activeMemberships.map((m) => [m.id, m]));
  const items: UnifiedExpiryItem[] = [];

  const applyOverride = (
    base: Omit<
      UnifiedExpiryItem,
      | 'leadDays'
      | 'triggeredMilestoneDays'
      | 'status'
      | 'snoozedUntil'
      | 'isSnoozedCurrently'
      | 'urgency'
      | 'daysRemaining'
    >
  ): UnifiedExpiryItem => {
    const ov = overrideMap.get(base.id);
    const expiryDate = ov?.expiryDate || base.expiryDate;
    const daysRemaining = daysUntil(expiryDate, referenceDate);
    const leadDays = ov?.leadDays?.length ? ov.leadDays : defaultLeadDays;
    const status = ov?.status || 'active';
    const snoozedUntil = ov?.snoozedUntil;
    const isSnoozedCurrently =
      status === 'snoozed' && Boolean(snoozedUntil && snoozedUntil > referenceDate);

    return {
      ...base,
      expiryDate,
      daysRemaining,
      urgency: classifyUrgency(daysRemaining),
      leadDays,
      triggeredMilestoneDays: findTriggeredMilestone(daysRemaining, leadDays),
      status: isSnoozedCurrently ? 'snoozed' : status === 'snoozed' ? 'active' : status,
      snoozedUntil,
      isSnoozedCurrently,
      notes: ov?.notes ?? base.notes,
    };
  };

  // 1. Points Expiry Batches
  for (const batch of batches) {
    if (batch.remainingPoints <= 0 || batch.status === 'depleted') continue;
    const membership = membershipMap.get(batch.membershipId);
    if (!membership) continue;

    items.push(
      applyOverride({
        id: `batch:${batch.id}`,
        targetType: mapCategoryToTargetType(membership.category),
        targetId: batch.id,
        membershipId: membership.id,
        title: `${formatPoints(batch.remainingPoints)} ${membership.currencyUnit} (${batch.label})`,
        subtitle: `Points batch earned ${batch.earnedDate}`,
        programmeName: membership.programmeName,
        amountLabel: `${formatPoints(batch.remainingPoints)} ${membership.currencyUnit}`,
        expiryRuleKind: 'fixed_date',
        expiryDate: batch.expiryDate,
        isCustom: false,
        navigationPath: `/memberships/${membership.id}`,
        notes: batch.notes,
      })
    );
  }

  // 2. Inactivity-Based Balance Expiries (when no separate batch tracks the whole balance)
  for (const membership of activeMemberships) {
    if (membership.expiryRuleType !== 'inactivity_months' || !membership.inactivityMonths) continue;
    const balance = calculateMembershipBalance(membership, transactions);
    if (balance <= 0) continue;

    const batchTrackedSum = batches
      .filter((b) => b.membershipId === membership.id && b.remainingPoints > 0 && b.status === 'active')
      .reduce((s, b) => s + b.remainingPoints, 0);

    const untrackedBalance = balance - batchTrackedSum;
    if (untrackedBalance <= 0) continue;

    const inactivityExpiry = computeInactivityExpiryDate(membership, transactions);
    if (!inactivityExpiry) continue;
    const lastAct = getLastQualifyingActivityDate(membership, transactions);

    items.push(
      applyOverride({
        id: `inactivity:${membership.id}`,
        targetType: mapCategoryToTargetType(membership.category),
        targetId: membership.id,
        membershipId: membership.id,
        title: `${formatPoints(untrackedBalance)} ${membership.currencyUnit} inactivity deadline`,
        subtitle: `${membership.inactivityMonths}m inactivity rule (last activity: ${lastAct || 'joining'})`,
        programmeName: membership.programmeName,
        amountLabel: `${formatPoints(untrackedBalance)} ${membership.currencyUnit}`,
        expiryRuleKind: 'inactivity',
        expiryDate: inactivityExpiry,
        isCustom: false,
        navigationPath: `/memberships/${membership.id}`,
      })
    );
  }

  // 3. Membership Renewals & Tier Status Expiry
  for (const membership of activeMemberships) {
    if (membership.renewalDate) {
      items.push(
        applyOverride({
          id: `renewal:${membership.id}`,
          targetType: 'membership_status',
          targetId: membership.id,
          membershipId: membership.id,
          title: `${membership.programmeName} (${membership.tierStatus}) Renewal`,
          subtitle: `Account holder: ${membership.accountHolderName}`,
          programmeName: membership.programmeName,
          amountLabel: membership.tierStatus,
          expiryRuleKind: 'fixed_date',
          expiryDate: membership.renewalDate,
          isCustom: false,
          navigationPath: `/memberships/${membership.id}`,
        })
      );
    }
    if (
      membership.statusExpiryDate &&
      membership.statusExpiryDate !== membership.renewalDate
    ) {
      items.push(
        applyOverride({
          id: `status:${membership.id}`,
          targetType: 'membership_status',
          targetId: membership.id,
          membershipId: membership.id,
          title: `${membership.tierStatus} Tier Status Expiry`,
          subtitle: `${membership.programmeName} tier qualification deadline`,
          programmeName: membership.programmeName,
          amountLabel: membership.tierStatus,
          expiryRuleKind: 'fixed_date',
          expiryDate: membership.statusExpiryDate,
          isCustom: false,
          navigationPath: `/memberships/${membership.id}`,
        })
      );
    }
  }

  // 4. Vouchers & Membership Benefits
  for (const voucher of vouchers) {
    if (voucher.status === 'redeemed' || voucher.remainingUses <= 0) continue;
    items.push(
      applyOverride({
        id: `voucher:${voucher.id}`,
        targetType: mapVoucherToTargetType(voucher.category),
        targetId: voucher.id,
        membershipId: voucher.membershipId,
        title: voucher.name,
        subtitle: `${voucher.remainingUses} of ${voucher.totalUses} use(s) left${
          voucher.conditions ? ` • ${voucher.conditions}` : ''
        }`,
        programmeName: voucher.issuingProgramme,
        amountLabel: `${voucher.remainingUses} left`,
        expiryRuleKind: 'fixed_date',
        expiryDate: voucher.expiryDate,
        isCustom: false,
        navigationPath: '/vouchers',
      })
    );
  }

  // 5. Standalone Custom Reminders
  for (const ov of reminderOverrides) {
    if (!ov.isCustom) continue;
    items.push(
      applyOverride({
        id: ov.id,
        targetType: ov.targetType,
        targetId: ov.targetId,
        title: ov.title,
        subtitle: ov.notes || 'Custom scheduled reminder',
        programmeName: ov.programmeName,
        amountLabel: ov.amountLabel || 'Custom',
        expiryRuleKind: ov.expiryRuleKind,
        expiryDate: ov.expiryDate,
        isCustom: true,
        navigationPath: '/reminders',
        notes: ov.notes,
      })
    );
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

export function computePortfolioValuation(
  memberships: MembershipAccount[],
  transactions: PointsTransaction[],
  vouchers: VoucherBenefit[],
  referenceDate = todayIso()
): PortfolioValuationSummary {
  const activeMemberships = memberships.filter((m) => !m.isArchived);

  let totalEstimatedLoyaltyValueInr = 0;
  let individualLoyaltyValueInr = 0;
  let familyPooledLoyaltyValueInr = 0;

  const rawRows = activeMemberships.map((m) => {
    const balance = calculateMembershipBalance(m, transactions);
    const unitValueInr = m.estimatedInrPerUnit || 0;
    const estimatedValueInr = balance * unitValueInr;

    totalEstimatedLoyaltyValueInr += estimatedValueInr;
    if (m.isFamilyPooled) {
      familyPooledLoyaltyValueInr += estimatedValueInr;
    } else {
      individualLoyaltyValueInr += estimatedValueInr;
    }

    return {
      membershipId: m.id,
      programmeName: m.programmeName,
      category: m.category,
      balance,
      currencyUnit: m.currencyUnit,
      unitValueInr,
      estimatedValueInr,
      sharePercent: 0,
      isFamilyPooled: m.isFamilyPooled,
    };
  });

  const byProgramme = rawRows
    .map((row) => ({
      ...row,
      sharePercent:
        totalEstimatedLoyaltyValueInr > 0
          ? (row.estimatedValueInr / totalEstimatedLoyaltyValueInr) * 100
          : 0,
    }))
    .sort((a, b) => b.estimatedValueInr - a.estimatedValueInr);

  let totalGuaranteedVoucherValueInr = 0;
  let totalEstimatedBenefitValueInr = 0;

  for (const v of vouchers) {
    if (v.status === 'redeemed' || v.remainingUses <= 0) continue;
    if (daysUntil(v.expiryDate, referenceDate) < 0) continue;
    const val = (v.monetaryValueInr || 0) * (v.remainingUses / Math.max(1, v.totalUses));
    if (v.isGuaranteedCashValue) {
      totalGuaranteedVoucherValueInr += val;
    } else {
      totalEstimatedBenefitValueInr += val;
    }
  }

  return {
    totalEstimatedLoyaltyValueInr,
    totalGuaranteedVoucherValueInr,
    totalEstimatedBenefitValueInr,
    combinedPortfolioValueInr:
      totalEstimatedLoyaltyValueInr +
      totalGuaranteedVoucherValueInr +
      totalEstimatedBenefitValueInr,
    individualLoyaltyValueInr,
    familyPooledLoyaltyValueInr,
    byProgramme,
  };
}
