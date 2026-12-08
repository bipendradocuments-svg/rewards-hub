import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { RewardsHubDatabase } from '../db/database';
import {
  addPointsTransactionWithBatches,
  ensureDemoDatabaseSeeded,
  ensurePersonalVaultInitialized,
  saveMembership,
} from '../db/repository';
import { answerRewardsQuestion } from '../utils/assistant';
import {
  calculateMembershipBalance,
  computeInactivityExpiryDate,
  computePortfolioValuation,
  deductFromBatchesFIFO,
  deriveUnifiedExpiryAlerts,
} from '../utils/calculations';
import { extractStructuredDraftFromText, SAMPLE_EMAIL_TEMPLATES } from '../utils/documentParser';

describe('Rewards Hub Core Domain & IndexedDB Logic', () => {
  it('calculates current balance automatically from opening balance and transaction history', () => {
    const membership = { id: 'm1', openingBalance: 25000 };
    const balance = calculateMembershipBalance(membership, [
      {
        id: 't1',
        membershipId: 'm1',
        date: '2026-10-01',
        type: 'earned',
        pointsDelta: 12000,
        sourceChannel: 'manual',
        createdAt: '2026-10-01T00:00:00Z',
      },
      {
        id: 't2',
        membershipId: 'm1',
        date: '2026-11-10',
        type: 'redeemed',
        pointsDelta: -8500,
        sourceChannel: 'manual',
        createdAt: '2026-11-10T00:00:00Z',
      },
    ]);
    expect(balance).toBe(28500);
  });

  it('deducts redeemed points across multiple expiry batches in FIFO order', () => {
    const batches = [
      {
        id: 'b_later',
        membershipId: 'm1',
        label: '2028 Batch',
        initialPoints: 20000,
        remainingPoints: 20000,
        earnedDate: '2025-05-01',
        expiryDate: '2028-05-31',
        status: 'active' as const,
        createdAt: '2025-05-01T00:00:00Z',
      },
      {
        id: 'b_sooner',
        membershipId: 'm1',
        label: '2027 Batch',
        initialPoints: 10000,
        remainingPoints: 10000,
        earnedDate: '2024-02-01',
        expiryDate: '2027-02-28',
        status: 'active' as const,
        createdAt: '2024-02-01T00:00:00Z',
      },
    ];

    const afterDeduction = deductFromBatchesFIFO(batches, 14000, '2026-12-08');
    const sooner = afterDeduction.find((b) => b.id === 'b_sooner')!;
    const later = afterDeduction.find((b) => b.id === 'b_later')!;

    expect(sooner.remainingPoints).toBe(0);
    expect(sooner.status).toBe('depleted');
    expect(later.remainingPoints).toBe(16000);
    expect(later.status).toBe('active');
  });

  it('computes rolling inactivity expiry dates accurately from latest qualifying transaction', () => {
    const expiry = computeInactivityExpiryDate(
      {
        id: 'm_bonvoy',
        expiryRuleType: 'inactivity_months',
        inactivityMonths: 24,
        joiningDate: '2023-01-15',
      },
      [
        {
          id: 't_old',
          membershipId: 'm_bonvoy',
          date: '2024-04-10',
          type: 'earned',
          pointsDelta: 4000,
          sourceChannel: 'manual',
          createdAt: '2024-04-10T00:00:00Z',
        },
        {
          id: 't_latest',
          membershipId: 'm_bonvoy',
          date: '2026-06-20',
          type: 'earned',
          pointsDelta: 9500,
          sourceChannel: 'manual',
          createdAt: '2026-06-20T00:00:00Z',
        },
      ]
    );
    expect(expiry).toBe('2028-06-20');
  });

  it('separates estimated point values from guaranteed cash vouchers and individual vs pooled accounts', () => {
    const valuation = computePortfolioValuation(
      [
        {
          id: 'm_indiv',
          programmeName: 'KrisFlyer',
          category: 'airlines',
          membershipNumber: '111',
          accountHolderName: 'Aarav',
          familyMemberId: 'f1',
          tierStatus: 'Gold',
          currencyUnit: 'Miles',
          openingBalance: 10000,
          earningRules: '',
          expiryRuleType: 'fixed_date',
          isFamilyPooled: false,
          estimatedInrPerUnit: 1.25,
          isArchived: false,
          source: 'manual',
          lastUpdatedAt: '2026-12-08T00:00:00Z',
          attachments: [],
        },
        {
          id: 'm_pool',
          programmeName: 'BA Household',
          category: 'airlines',
          membershipNumber: '222',
          accountHolderName: 'Sharma Pool',
          familyMemberId: 'f1',
          tierStatus: 'Silver',
          currencyUnit: 'Avios',
          openingBalance: 20000,
          earningRules: '',
          expiryRuleType: 'inactivity_months',
          inactivityMonths: 36,
          isFamilyPooled: true,
          estimatedInrPerUnit: 1.1,
          isArchived: false,
          source: 'manual',
          lastUpdatedAt: '2026-12-08T00:00:00Z',
          attachments: [],
        },
      ],
      [],
      [
        {
          id: 'v_cash',
          isSharedFamily: true,
          recordKind: 'voucher',
          category: 'gift_voucher',
          name: 'Taj Gift Card',
          issuingProgramme: 'HDFC',
          monetaryValueInr: 10000,
          isGuaranteedCashValue: true,
          expiryDate: '2027-06-01',
          status: 'available',
          totalUses: 1,
          remainingUses: 1,
          source: 'manual',
          lastUpdatedAt: '2026-12-08T00:00:00Z',
        },
        {
          id: 'v_est',
          isSharedFamily: false,
          recordKind: 'voucher',
          category: 'free_night',
          name: 'Free Night Award',
          issuingProgramme: 'Marriott',
          monetaryValueInr: 18000,
          isGuaranteedCashValue: false,
          expiryDate: '2027-03-01',
          status: 'available',
          totalUses: 1,
          remainingUses: 1,
          source: 'manual',
          lastUpdatedAt: '2026-12-08T00:00:00Z',
        },
      ],
      '2026-12-08'
    );

    expect(valuation.individualLoyaltyValueInr).toBe(12500);
    expect(valuation.familyPooledLoyaltyValueInr).toBe(22000);
    expect(valuation.totalEstimatedLoyaltyValueInr).toBe(34500);
    expect(valuation.totalGuaranteedVoucherValueInr).toBe(10000);
    expect(valuation.totalEstimatedBenefitValueInr).toBe(18000);
  });

  it('keeps Personal Vault completely empty of sample memberships while seeding Demo DB cleanly', async () => {
    const testPersonalDb = new RewardsHubDatabase('TestPersonalDB');
    const testDemoDb = new RewardsHubDatabase('TestDemoDB');

    await ensurePersonalVaultInitialized(testPersonalDb);
    await ensureDemoDatabaseSeeded(testDemoDb, true);

    expect(await testPersonalDb.memberships.count()).toBe(0);
    expect(await testDemoDb.memberships.count()).toBeGreaterThanOrEqual(6);

    // Verify transactional earn + transfer in personal DB
    const card = await saveMembership(testPersonalDb, {
      programmeName: 'HDFC Bank',
      category: 'cards',
      membershipNumber: 'HDFC-01',
      accountHolderName: 'User',
      familyMemberId: 'fam_primary',
      tierStatus: 'Infinia',
      currencyUnit: 'Points',
      openingBalance: 20000,
      earningRules: '',
      expiryRuleType: 'fixed_date',
      isFamilyPooled: false,
      estimatedInrPerUnit: 1.0,
      isArchived: false,
      source: 'manual',
      attachments: [],
    });

    const airline = await saveMembership(testPersonalDb, {
      programmeName: 'Singapore Airlines KrisFlyer',
      category: 'airlines',
      membershipNumber: 'KF-01',
      accountHolderName: 'User',
      familyMemberId: 'fam_primary',
      tierStatus: 'Gold',
      currencyUnit: 'Miles',
      openingBalance: 5000,
      earningRules: '',
      expiryRuleType: 'fixed_date',
      isFamilyPooled: false,
      estimatedInrPerUnit: 1.25,
      isArchived: false,
      source: 'manual',
      attachments: [],
    });

    await addPointsTransactionWithBatches(testPersonalDb, {
      transaction: {
        membershipId: card.id,
        date: '2026-12-08',
        type: 'transferred_out',
        pointsDelta: -10000,
        sourceChannel: 'manual',
        conversionRatio: '1:1',
      },
      partnerDestinationMembershipId: airline.id,
      partnerConvertedPoints: 10000,
      partnerBatchExpiryDate: '2029-12-31',
    });

    const allTxs = await testPersonalDb.transactions.toArray();
    expect(calculateMembershipBalance(card, allTxs)).toBe(10000);
    expect(calculateMembershipBalance(airline, allTxs)).toBe(15000);
    expect(await testPersonalDb.expiryBatches.count()).toBe(1);
  });

  it('extracts structured flight booking fields from email text for review & answers verified Q&A', async () => {
    const sampleEmail = SAMPLE_EMAIL_TEMPLATES[0];
    const draft = extractStructuredDraftFromText(
      sampleEmail.content,
      sampleEmail.fileName,
      sampleEmail.category
    );

    expect(draft.detectedKind).toBe('flight_booking');
    expect(draft.programmeName).toBe('Emirates Skywards');
    expect(draft.bookingReference).toBe('K8M4QZ');
    expect(draft.flightNumber).toBe('EK 501');
    expect(draft.departureAirport).toBe('BOM');
    expect(draft.arrivalAirport).toBe('DXB');
    expect(draft.passengerName).toBe('Aarav Sharma');
    expect(draft.pointsDelta).toBe(2450);

    const demoTestDb = new RewardsHubDatabase('TestAssistantDemoDB');
    await ensureDemoDatabaseSeeded(demoTestDb, true);
    const [memberships, transactions, batches, vouchers] = await Promise.all([
      demoTestDb.memberships.toArray(),
      demoTestDb.transactions.toArray(),
      demoTestDb.expiryBatches.toArray(),
      demoTestDb.vouchers.toArray(),
    ]);

    const expiryAlerts = deriveUnifiedExpiryAlerts({
      memberships,
      transactions,
      batches,
      vouchers,
      reminderOverrides: [],
      defaultLeadDays: [90, 60, 30, 7, 0],
    });

    const answer = answerRewardsQuestion({
      question: 'Which points are expiring next?',
      memberships,
      transactions,
      batches,
      vouchers,
      expiryAlerts,
    });

    expect(answer.headline).toContain('Singapore Airlines KrisFlyer');
  });
});
