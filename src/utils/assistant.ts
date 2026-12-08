import { PROGRAMME_CATALOG } from '../data/catalog';
import {
  MembershipAccount,
  PointsExpiryBatch,
  PointsTransaction,
  VoucherBenefit,
} from '../types/domain';
import {
  computeMembershipSummaries,
  computePortfolioValuation,
  UnifiedExpiryItem,
} from './calculations';
import { daysUntil, formatDateHuman, formatInr, formatPoints, todayIso } from './format';

export interface AssistantAnswer {
  question: string;
  headline: string;
  bullets: string[];
  uncertaintyDisclaimer: string;
}

export const SUGGESTED_ASSISTANT_QUESTIONS = [
  'Which points are expiring next?',
  'Which vouchers and benefits should I use before they expire?',
  'What is the estimated value of my rewards?',
  'What rewards do I currently have?',
  'How many points did I earn this year?',
  'Which membership should I use for my next trip?',
];

export function answerRewardsQuestion(params: {
  question: string;
  memberships: MembershipAccount[];
  transactions: PointsTransaction[];
  batches: PointsExpiryBatch[];
  vouchers: VoucherBenefit[];
  expiryAlerts: UnifiedExpiryItem[];
  referenceDate?: string;
}): AssistantAnswer {
  const {
    question,
    memberships,
    transactions,
    batches,
    vouchers,
    expiryAlerts,
    referenceDate = todayIso(),
  } = params;

  const q = question.trim().toLowerCase();
  const activeMemberships = memberships.filter((m) => !m.isArchived);
  const summaries = computeMembershipSummaries(activeMemberships, transactions, batches, referenceDate);
  const valuation = computePortfolioValuation(activeMemberships, transactions, vouchers, referenceDate);

  if (activeMemberships.length === 0 && vouchers.length === 0) {
    return {
      question,
      headline: 'No verified memberships or vouchers are stored in this vault yet.',
      bullets: [
        'Add a membership manually, import a booking/statement in Sync Centre, or toggle Demo Mode in the top bar to test queries with realistic sample records.',
      ],
      uncertaintyDisclaimer:
        'Verified Account Rule: Rewards Assistant only uses records present in your active vault and never guesses external balances.',
    };
  }

  // 1. Expiring points
  if (q.includes('expir') && (q.includes('point') || q.includes('mile') || q.includes('next'))) {
    const pointExpiries = expiryAlerts.filter(
      (a) =>
        a.status !== 'completed' &&
        a.status !== 'dismissed' &&
        ['loyalty_points', 'airline_miles', 'hotel_points', 'credit_card_rewards'].includes(a.targetType)
    );

    if (pointExpiries.length === 0) {
      return {
        question,
        headline: 'No points batches or inactivity deadlines are currently flagged for expiry.',
        bullets: [
          'Programmes with no-expiry rules (or without dated batches) do not show an upcoming points deadline.',
        ],
        uncertaintyDisclaimer:
          'Based strictly on your recorded expiry batches and inactivity dates. Verify airline/hotel statements periodically for promotional bonus batches.',
      };
    }

    const top = pointExpiries.slice(0, 4);
    return {
      question,
      headline: `Next points expiry: ${top[0].programmeName} (${top[0].amountLabel}) on ${formatDateHuman(
        top[0].expiryDate
      )} (${top[0].daysRemaining < 0 ? 'Expired' : `${top[0].daysRemaining} days left`}).`,
      bullets: top.map(
        (item) =>
          `${item.programmeName}: ${item.title} — ${formatDateHuman(item.expiryDate)} (${
            item.expiryRuleKind === 'inactivity' ? 'Inactivity rule' : 'Fixed batch date'
          })`
      ),
      uncertaintyDisclaimer:
        'Calculated strictly from verified points batches and last recorded qualifying transactions in your vault.',
    };
  }

  // 2. Unused vouchers & expiring benefits
  if (q.includes('voucher') || q.includes('benefit') || q.includes('unused') || q.includes('certificate') || q.includes('lounge')) {
    const activeVouchers = vouchers
      .filter((v) => v.status !== 'redeemed' && v.remainingUses > 0 && daysUntil(v.expiryDate, referenceDate) >= 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    if (activeVouchers.length === 0) {
      return {
        question,
        headline: 'You currently have 0 unused active vouchers or tracked benefits.',
        bullets: ['Add free-night certificates, flight vouchers, or lounge passes in Vouchers & Benefits.'],
        uncertaintyDisclaimer: 'Only explicitly logged or imported vouchers in your account are included.',
      };
    }

    return {
      question,
      headline: `You have ${activeVouchers.length} unused voucher/benefit record(s) active right now.`,
      bullets: activeVouchers.slice(0, 5).map((v) => {
        const d = daysUntil(v.expiryDate, referenceDate);
        const valText = v.monetaryValueInr
          ? ` • ${formatInr(v.monetaryValueInr)} (${v.isGuaranteedCashValue ? 'Face value' : 'Est. value'})`
          : '';
        return `${v.name} (${v.issuingProgramme}): ${v.remainingUses}/${v.totalUses} left • Expires ${formatDateHuman(
          v.expiryDate
        )} (${d}d)${valText}`;
      }),
      uncertaintyDisclaimer:
        'Subject to issuer terms, blackout dates, and availability recorded in each voucher’s conditions.',
    };
  }

  // 3. Estimated value
  if (q.includes('value') || q.includes('worth') || q.includes('valuation')) {
    return {
      question,
      headline: `Estimated loyalty currency value: ${formatInr(
        valuation.totalEstimatedLoyaltyValueInr
      )} + Guaranteed cash vouchers: ${formatInr(valuation.totalGuaranteedVoucherValueInr)}.`,
      bullets: [
        ...valuation.byProgramme.slice(0, 4).map(
          (row) =>
            `${row.programmeName}: ${formatPoints(row.balance)} ${row.currencyUnit} × ₹${row.unitValueInr.toFixed(
              2
            )} = ${formatInr(row.estimatedValueInr)} (est.)`
        ),
        valuation.totalEstimatedBenefitValueInr > 0
          ? `Non-cash perks & free-night certificates estimated at ${formatInr(
              valuation.totalEstimatedBenefitValueInr
            )} (not guaranteed cash).`
          : 'No non-cash benefit estimates currently pending.',
      ],
      uncertaintyDisclaimer:
        'Estimated point values reflect your configured per-unit redemption rates and are NOT guaranteed cash value. Actual value depends on cabin/hotel award pricing.',
    };
  }

  // 4. Points earned this year
  if (q.includes('year') || q.includes('earn')) {
    const currentYear = referenceDate.slice(0, 4);
    const earnedTxs = transactions.filter(
      (tx) =>
        tx.date.startsWith(currentYear) &&
        (tx.type === 'earned' || tx.type === 'transferred_in') &&
        tx.pointsDelta > 0
    );
    const totalEarned = earnedTxs.reduce((s, tx) => s + tx.pointsDelta, 0);
    const byMembership = new Map<string, number>();
    for (const tx of earnedTxs) {
      byMembership.set(tx.membershipId, (byMembership.get(tx.membershipId) || 0) + tx.pointsDelta);
    }
    const breakdown = Array.from(byMembership.entries())
      .map(([mId, pts]) => {
        const m = memberships.find((x) => x.id === mId);
        return { name: m?.programmeName || 'Programme', unit: m?.currencyUnit || 'Points', pts };
      })
      .sort((a, b) => b.pts - a.pts);

    return {
      question,
      headline: `In ${currentYear}, you have recorded ${formatPoints(totalEarned)} earned/transferred-in units across ${
        earnedTxs.length
      } transaction(s).`,
      bullets:
        breakdown.length > 0
          ? breakdown.map((b) => `${b.name}: +${formatPoints(b.pts)} ${b.unit}`)
          : [`No earned transactions dated in ${currentYear} have been logged yet.`],
      uncertaintyDisclaimer:
        'Note: Different loyalty currencies have distinct per-point values; opening balances without dated transactions in this calendar year are excluded.',
    };
  }

  // 5. Next trip recommendation
  if (q.includes('trip') || q.includes('use') || q.includes('recommend') || q.includes('flight') || q.includes('hotel')) {
    const topAirlines = summaries
      .filter((s) => s.membership.category === 'airlines')
      .sort((a, b) => b.estimatedValueInr - a.estimatedValueInr);
    const topHotels = summaries
      .filter((s) => s.membership.category === 'hotels')
      .sort((a, b) => b.estimatedValueInr - a.estimatedValueInr);
    const transferableCards = summaries.filter((s) => {
      const cat = PROGRAMME_CATALOG.find((c) => c.name.toLowerCase() === s.membership.programmeName.toLowerCase());
      return s.membership.category === 'cards' && (cat?.conversionPartners?.length || 0) > 0;
    });

    const bullets: string[] = [];
    if (topAirlines[0]) {
      bullets.push(
        `Top Airline Balance: ${topAirlines[0].membership.programmeName} (${topAirlines[0].membership.tierStatus}) with ${formatPoints(
          topAirlines[0].currentBalance
        )} ${topAirlines[0].membership.currencyUnit}${
          topAirlines[0].expiringWithin90dPoints > 0
            ? ` — prioritize using ${formatPoints(topAirlines[0].expiringWithin90dPoints)} expiring within 90 days!`
            : '.'
        }`
      );
    }
    if (topHotels[0]) {
      bullets.push(
        `Top Hotel Balance: ${topHotels[0].membership.programmeName} (${topHotels[0].membership.tierStatus}) with ${formatPoints(
          topHotels[0].currentBalance
        )} ${topHotels[0].membership.currencyUnit}.`
      );
    }
    if (transferableCards[0]) {
      bullets.push(
        `Flexible Transfer Partner Card: ${transferableCards[0].membership.programmeName} holds ${formatPoints(
          transferableCards[0].currentBalance
        )} ${transferableCards[0].membership.currencyUnit} ready to top up airline/hotel partners.`
      );
    }

    return {
      question,
      headline: 'Verified balances & expiring rewards available for your next trip:',
      bullets: bullets.length > 0 ? bullets : ['Add airline, hotel, or card memberships to compare trip options.'],
      uncertaintyDisclaimer:
        'Live flight fares, route networks, and award seat availability are not connected; always check live award space before transferring flexible card points.',
    };
  }

  // Default: What rewards do I currently have?
  return {
    question,
    headline: `You hold ${activeMemberships.length} active membership(s) worth an estimated ${formatInr(
      valuation.totalEstimatedLoyaltyValueInr
    )}.`,
    bullets: summaries
      .sort((a, b) => b.estimatedValueInr - a.estimatedValueInr)
      .slice(0, 6)
      .map(
        (s) =>
          `${s.membership.programmeName} (${s.membership.tierStatus}): ${formatPoints(
            s.currentBalance
          )} ${s.membership.currencyUnit} (~${formatInr(s.estimatedValueInr)} est.)`
      ),
    uncertaintyDisclaimer:
      'All figures are computed directly from verified opening balances and transactions stored in this vault.',
  };
}
