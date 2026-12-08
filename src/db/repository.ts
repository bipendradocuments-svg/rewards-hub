import { RewardsHubDatabase } from './database';
import { buildDemoSeedPayload, SeedPayload } from '../data/demoSeed';
import {
  AuditLogEntry,
  FamilyMember,
  MembershipAccount,
  PointsExpiryBatch,
  PointsTransaction,
  ReminderHistoryEntry,
  ReminderOverride,
  TravelRecord,
  VoucherBenefit,
} from '../types/domain';
import { deductFromBatchesFIFO } from '../utils/calculations';
import { createId, todayIso } from '../utils/format';

export async function ensurePersonalVaultInitialized(db: RewardsHubDatabase): Promise<void> {
  const existingPrefs = await db.preferences.get('prefs');
  if (!existingPrefs) {
    const now = new Date().toISOString();
    await db.preferences.put({
      id: 'prefs',
      ownerDisplayName: 'Primary Member',
      defaultLeadDays: [90, 60, 30, 7, 0],
      maskSensitiveNumbers: false,
      pushNotificationsEnabled: false,
      emailDigestEnabled: false,
      emailDigestAddress: '',
      updatedAt: now,
    });
  }

  const memberCount = await db.familyMembers.count();
  if (memberCount === 0) {
    await db.familyMembers.put({
      id: 'fam_primary',
      fullName: 'Primary Member',
      relationship: 'self',
      avatarColor: '#0F1E36',
      isPrimary: true,
      createdAt: new Date().toISOString(),
    });
  }
}

export async function ensureDemoDatabaseSeeded(db: RewardsHubDatabase, forceReset = false): Promise<void> {
  const existingCount = await db.memberships.count();
  if (existingCount > 0 && !forceReset) return;

  const seed = buildDemoSeedPayload(todayIso());
  await db.transaction(
    'rw',
    [
      db.preferences,
      db.familyMembers,
      db.memberships,
      db.transactions,
      db.expiryBatches,
      db.vouchers,
      db.travelRecords,
      db.reminderOverrides,
      db.reminderHistory,
      db.valuationSnapshots,
      db.importedDocuments,
      db.auditLogs,
    ],
    async () => {
      await Promise.all([
        db.preferences.clear(),
        db.familyMembers.clear(),
        db.memberships.clear(),
        db.transactions.clear(),
        db.expiryBatches.clear(),
        db.vouchers.clear(),
        db.travelRecords.clear(),
        db.reminderOverrides.clear(),
        db.reminderHistory.clear(),
        db.valuationSnapshots.clear(),
        db.importedDocuments.clear(),
        db.auditLogs.clear(),
      ]);

      await db.preferences.put(seed.preferences);
      await db.familyMembers.bulkPut(seed.familyMembers);
      await db.memberships.bulkPut(seed.memberships);
      await db.transactions.bulkPut(seed.transactions);
      await db.expiryBatches.bulkPut(seed.expiryBatches);
      await db.vouchers.bulkPut(seed.vouchers);
      await db.travelRecords.bulkPut(seed.travelRecords);
      await db.valuationSnapshots.bulkPut(seed.valuationSnapshots);
      await db.importedDocuments.bulkPut(seed.importedDocuments);
      await db.auditLogs.bulkPut(seed.auditLogs);
    }
  );
}

export async function recordAudit(
  db: RewardsHubDatabase,
  action: string,
  entityType: AuditLogEntry['entityType'],
  summary: string,
  entityId?: string
): Promise<void> {
  await db.auditLogs.put({
    id: createId('aud'),
    action,
    entityType,
    entityId,
    summary,
    timestamp: new Date().toISOString(),
  });
}

export async function saveMembership(
  db: RewardsHubDatabase,
  account: Omit<MembershipAccount, 'id' | 'lastUpdatedAt'> & { id?: string },
  initialBatchExpiryDate?: string
): Promise<MembershipAccount> {
  const isNew = !account.id;
  const now = new Date().toISOString();
  const saved: MembershipAccount = {
    ...account,
    id: account.id || createId('mem'),
    lastUpdatedAt: now,
  };

  await db.transaction('rw', [db.memberships, db.expiryBatches, db.auditLogs], async () => {
    await db.memberships.put(saved);

    if (isNew && saved.openingBalance > 0 && initialBatchExpiryDate) {
      await db.expiryBatches.put({
        id: createId('batch'),
        membershipId: saved.id,
        label: 'Opening Balance Batch',
        initialPoints: saved.openingBalance,
        remainingPoints: saved.openingBalance,
        earnedDate: saved.joiningDate || todayIso(),
        expiryDate: initialBatchExpiryDate,
        status: 'active',
        createdAt: now,
      });
    }

    await recordAudit(
      db,
      isNew ? 'MEMBERSHIP_CREATED' : 'MEMBERSHIP_UPDATED',
      'membership',
      `${isNew ? 'Added' : 'Updated'} ${saved.programmeName} (${saved.tierStatus}) for ${saved.accountHolderName}`,
      saved.id
    );
  });

  return saved;
}

export async function deleteMembershipCascade(
  db: RewardsHubDatabase,
  membershipId: string
): Promise<void> {
  const existing = await db.memberships.get(membershipId);
  if (!existing) return;

  await db.transaction(
    'rw',
    [db.memberships, db.transactions, db.expiryBatches, db.vouchers, db.auditLogs],
    async () => {
      await db.transactions.where('membershipId').equals(membershipId).delete();
      await db.expiryBatches.where('membershipId').equals(membershipId).delete();
      await db.memberships.delete(membershipId);
      await recordAudit(
        db,
        'MEMBERSHIP_DELETED',
        'membership',
        `Deleted membership ${existing.programmeName} (${existing.accountHolderName}) and associated points ledger`,
        membershipId
      );
    }
  );
}

export async function addPointsTransactionWithBatches(
  db: RewardsHubDatabase,
  params: {
    transaction: Omit<PointsTransaction, 'id' | 'createdAt'>;
    batchExpiryDate?: string;
    batchLabel?: string;
    partnerDestinationMembershipId?: string;
    partnerConvertedPoints?: number;
    partnerBatchExpiryDate?: string;
  }
): Promise<PointsTransaction> {
  const now = new Date().toISOString();
  const txId = createId('tx');
  const tx: PointsTransaction = {
    ...params.transaction,
    id: txId,
    createdAt: now,
  };

  await db.transaction(
    'rw',
    [db.memberships, db.transactions, db.expiryBatches, db.auditLogs],
    async () => {
      await db.transactions.put(tx);
      const membership = await db.memberships.get(tx.membershipId);
      if (membership) {
        await db.memberships.update(membership.id, { lastUpdatedAt: now });
      }

      if (tx.pointsDelta > 0 && params.batchExpiryDate) {
        await db.expiryBatches.put({
          id: createId('batch'),
          membershipId: tx.membershipId,
          sourceTransactionId: tx.id,
          label: params.batchLabel || tx.relatedActivity || 'Earned Points Batch',
          initialPoints: tx.pointsDelta,
          remainingPoints: tx.pointsDelta,
          earnedDate: tx.date,
          expiryDate: params.batchExpiryDate,
          status: 'active',
          notes: tx.notes,
          createdAt: now,
        });
      } else if (tx.pointsDelta < 0) {
        // Deduct from earliest active expiry batches via FIFO
        const currentBatches = await db.expiryBatches
          .where('membershipId')
          .equals(tx.membershipId)
          .toArray();
        if (currentBatches.length > 0) {
          const updatedBatches = deductFromBatchesFIFO(currentBatches, Math.abs(tx.pointsDelta));
          await db.expiryBatches.bulkPut(updatedBatches);
        }
      }

      // If transferring out to another membership in the user's vault, credit the destination atomically!
      if (
        tx.type === 'transferred_out' &&
        params.partnerDestinationMembershipId &&
        params.partnerConvertedPoints &&
        params.partnerConvertedPoints > 0
      ) {
        const destMembership = await db.memberships.get(params.partnerDestinationMembershipId);
        const destTxId = createId('tx');
        await db.transactions.put({
          id: destTxId,
          membershipId: params.partnerDestinationMembershipId,
          contributedByFamilyMemberId: tx.contributedByFamilyMemberId,
          date: tx.date,
          type: 'transferred_in',
          pointsDelta: params.partnerConvertedPoints,
          relatedActivity: `Transfer from ${membership?.programmeName || 'Partner Card'}`,
          earningSource: 'Partner Transfer',
          sourceChannel: tx.sourceChannel,
          linkedTransferMembershipId: tx.membershipId,
          conversionRatio: tx.conversionRatio,
          notes: tx.notes,
          createdAt: now,
        });

        if (params.partnerBatchExpiryDate) {
          await db.expiryBatches.put({
            id: createId('batch'),
            membershipId: params.partnerDestinationMembershipId,
            sourceTransactionId: destTxId,
            label: `Transfer from ${membership?.programmeName || 'Partner'}`,
            initialPoints: params.partnerConvertedPoints,
            remainingPoints: params.partnerConvertedPoints,
            earnedDate: tx.date,
            expiryDate: params.partnerBatchExpiryDate,
            status: 'active',
            createdAt: now,
          });
        }

        if (destMembership) {
          await db.memberships.update(destMembership.id, { lastUpdatedAt: now });
        }
      }

      await recordAudit(
        db,
        'POINTS_TRANSACTION_LOGGED',
        'transaction',
        `${membership?.programmeName || 'Account'}: ${tx.type} (${tx.pointsDelta > 0 ? '+' : ''}${tx.pointsDelta})`,
        tx.id
      );
    }
  );

  return tx;
}

export async function addStandaloneBatch(
  db: RewardsHubDatabase,
  batch: Omit<PointsExpiryBatch, 'id' | 'createdAt' | 'status'>
): Promise<void> {
  const now = new Date().toISOString();
  const id = createId('batch');
  await db.expiryBatches.put({
    ...batch,
    id,
    status: batch.remainingPoints === 0 ? 'depleted' : 'active',
    createdAt: now,
  });
  await recordAudit(
    db,
    'EXPIRY_BATCH_ADDED',
    'batch',
    `Added points expiry batch "${batch.label}" (${batch.remainingPoints} pts expiring ${batch.expiryDate})`,
    id
  );
}

export async function saveVoucherOrBenefit(
  db: RewardsHubDatabase,
  voucher: Omit<VoucherBenefit, 'id' | 'lastUpdatedAt'> & { id?: string }
): Promise<VoucherBenefit> {
  const now = new Date().toISOString();
  const isNew = !voucher.id;
  const saved: VoucherBenefit = {
    ...voucher,
    id: voucher.id || createId('vch'),
    lastUpdatedAt: now,
  };
  await db.vouchers.put(saved);
  await recordAudit(
    db,
    isNew ? 'VOUCHER_CREATED' : 'VOUCHER_UPDATED',
    'voucher',
    `${isNew ? 'Added' : 'Updated'} ${saved.recordKind} "${saved.name}" (${saved.issuingProgramme})`,
    saved.id
  );
  return saved;
}

export async function consumeVoucherUse(
  db: RewardsHubDatabase,
  voucherId: string
): Promise<void> {
  const v = await db.vouchers.get(voucherId);
  if (!v || v.remainingUses <= 0) return;
  const nextRemaining = v.remainingUses - 1;
  const nextStatus: VoucherBenefit['status'] =
    nextRemaining === 0 ? 'redeemed' : 'partially_used';

  await db.vouchers.update(voucherId, {
    remainingUses: nextRemaining,
    status: nextStatus,
    lastUpdatedAt: new Date().toISOString(),
  });
  await recordAudit(
    db,
    'VOUCHER_USED',
    'voucher',
    `Recorded redemption on "${v.name}" (${nextRemaining}/${v.totalUses} remaining)`,
    voucherId
  );
}

export async function saveTravelRecord(
  db: RewardsHubDatabase,
  record: Omit<TravelRecord, 'id' | 'createdAt'> & { id?: string },
  alsoCreditPointsToMembership = false
): Promise<TravelRecord> {
  const now = new Date().toISOString();
  const saved: TravelRecord = {
    ...record,
    id: record.id || createId('trv'),
    createdAt: now,
  };

  await db.transaction('rw', [db.travelRecords, db.transactions, db.memberships, db.expiryBatches, db.auditLogs], async () => {
    await db.travelRecords.put(saved);

    if (alsoCreditPointsToMembership && saved.membershipId && saved.pointsEarned > 0) {
      const activityDesc =
        saved.kind === 'flight'
          ? `Flight ${saved.flightNumber || ''} ${saved.departureAirport || ''} → ${saved.arrivalAirport || ''}`.trim()
          : `Stay at ${saved.hotelName || 'Hotel'} (${saved.nightsStayed || 1}n)`;
      await db.transactions.put({
        id: createId('tx'),
        membershipId: saved.membershipId,
        contributedByFamilyMemberId: saved.familyMemberId,
        date: saved.travelDate || saved.checkInDate || todayIso(),
        type: 'earned',
        pointsDelta: saved.pointsEarned,
        relatedActivity: activityDesc,
        earningSource: saved.kind === 'flight' ? 'Flight Activity' : 'Hotel Stay',
        sourceChannel: saved.source,
        createdAt: now,
      });
    }

    await recordAudit(
      db,
      'TRAVEL_LOGGED',
      'travel',
      `Recorded ${saved.kind === 'flight' ? `${saved.airline} ${saved.flightNumber}` : saved.hotelName}`,
      saved.id
    );
  });

  return saved;
}

export async function upsertReminderOverride(
  db: RewardsHubDatabase,
  override: ReminderOverride,
  historyLog?: Omit<ReminderHistoryEntry, 'id' | 'timestamp'>
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.reminderOverrides, db.reminderHistory, db.auditLogs], async () => {
    await db.reminderOverrides.put({ ...override, updatedAt: now });
    if (historyLog) {
      await db.reminderHistory.put({
        ...historyLog,
        id: createId('rhis'),
        timestamp: now,
      });
    }
  });
}

export async function updateMembershipValuation(
  db: RewardsHubDatabase,
  membershipId: string,
  newInrPerUnit: number,
  note?: string
): Promise<void> {
  const m = await db.memberships.get(membershipId);
  if (!m) return;
  const now = new Date().toISOString();
  await db.transaction('rw', [db.memberships, db.valuationSnapshots, db.auditLogs], async () => {
    await db.valuationSnapshots.put({
      id: createId('val'),
      membershipId,
      programmeName: m.programmeName,
      previousInrPerUnit: m.estimatedInrPerUnit,
      newInrPerUnit,
      changedAt: now,
      note,
    });
    await db.memberships.update(membershipId, {
      estimatedInrPerUnit: newInrPerUnit,
      lastUpdatedAt: now,
    });
    await recordAudit(
      db,
      'VALUATION_UPDATED',
      'valuation',
      `Updated ${m.programmeName} valuation from ₹${m.estimatedInrPerUnit} to ₹${newInrPerUnit} per unit`,
      membershipId
    );
  });
}

export async function saveFamilyMember(
  db: RewardsHubDatabase,
  member: Omit<FamilyMember, 'id' | 'createdAt'> & { id?: string }
): Promise<FamilyMember> {
  const saved: FamilyMember = {
    ...member,
    id: member.id || createId('fam'),
    createdAt: new Date().toISOString(),
  };
  await db.familyMembers.put(saved);
  await recordAudit(
    db,
    'FAMILY_MEMBER_SAVED',
    'family',
    `Saved family profile for ${saved.fullName} (${saved.relationship})`,
    saved.id
  );
  return saved;
}

export async function exportVaultBackupJson(db: RewardsHubDatabase): Promise<string> {
  const [
    preferences,
    familyMembers,
    memberships,
    transactions,
    expiryBatches,
    vouchers,
    travelRecords,
    reminderOverrides,
    reminderHistory,
    valuationSnapshots,
    importedDocuments,
    auditLogs,
  ] = await Promise.all([
    db.preferences.get('prefs'),
    db.familyMembers.toArray(),
    db.memberships.toArray(),
    db.transactions.toArray(),
    db.expiryBatches.toArray(),
    db.vouchers.toArray(),
    db.travelRecords.toArray(),
    db.reminderOverrides.toArray(),
    db.reminderHistory.toArray(),
    db.valuationSnapshots.toArray(),
    db.importedDocuments.toArray(),
    db.auditLogs.toArray(),
  ]);

  return JSON.stringify(
    {
      schemaVersion: 1,
      app: 'Rewards Hub',
      exportedAt: new Date().toISOString(),
      data: {
        preferences,
        familyMembers,
        memberships,
        transactions,
        expiryBatches,
        vouchers,
        travelRecords,
        reminderOverrides,
        reminderHistory,
        valuationSnapshots,
        importedDocuments,
        auditLogs,
      },
    },
    null,
    2
  );
}

export async function importVaultBackupJson(
  db: RewardsHubDatabase,
  rawJson: string
): Promise<void> {
  const parsed = JSON.parse(rawJson);
  const payload: Partial<SeedPayload> & {
    reminderOverrides?: ReminderOverride[];
    reminderHistory?: ReminderHistoryEntry[];
  } = parsed.data || parsed;

  if (!Array.isArray(payload.memberships)) {
    throw new Error('Invalid Rewards Hub backup JSON: missing memberships array.');
  }

  const importedMembershipsCount = payload.memberships.length;

  await db.transaction(
    'rw',
    [
      db.preferences,
      db.familyMembers,
      db.memberships,
      db.transactions,
      db.expiryBatches,
      db.vouchers,
      db.travelRecords,
      db.reminderOverrides,
      db.reminderHistory,
      db.valuationSnapshots,
      db.importedDocuments,
      db.auditLogs,
    ],
    async () => {
      await Promise.all([
        db.familyMembers.clear(),
        db.memberships.clear(),
        db.transactions.clear(),
        db.expiryBatches.clear(),
        db.vouchers.clear(),
        db.travelRecords.clear(),
        db.reminderOverrides.clear(),
        db.reminderHistory.clear(),
        db.valuationSnapshots.clear(),
        db.importedDocuments.clear(),
      ]);

      if (payload.preferences) await db.preferences.put(payload.preferences);
      if (payload.familyMembers?.length) await db.familyMembers.bulkPut(payload.familyMembers);
      if (payload.memberships?.length) await db.memberships.bulkPut(payload.memberships);
      if (payload.transactions?.length) await db.transactions.bulkPut(payload.transactions);
      if (payload.expiryBatches?.length) await db.expiryBatches.bulkPut(payload.expiryBatches);
      if (payload.vouchers?.length) await db.vouchers.bulkPut(payload.vouchers);
      if (payload.travelRecords?.length) await db.travelRecords.bulkPut(payload.travelRecords);
      if (payload.reminderOverrides?.length) await db.reminderOverrides.bulkPut(payload.reminderOverrides);
      if (payload.reminderHistory?.length) await db.reminderHistory.bulkPut(payload.reminderHistory);
      if (payload.valuationSnapshots?.length) await db.valuationSnapshots.bulkPut(payload.valuationSnapshots);
      if (payload.importedDocuments?.length) await db.importedDocuments.bulkPut(payload.importedDocuments);

      await recordAudit(
        db,
        'BACKUP_IMPORTED',
        'system',
        `Imported vault backup containing ${importedMembershipsCount} membership(s).`
      );
    }
  );
}

export async function wipeEntirePersonalVault(db: RewardsHubDatabase): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.preferences,
      db.familyMembers,
      db.memberships,
      db.transactions,
      db.expiryBatches,
      db.vouchers,
      db.travelRecords,
      db.reminderOverrides,
      db.reminderHistory,
      db.valuationSnapshots,
      db.importedDocuments,
      db.auditLogs,
    ],
    async () => {
      await Promise.all([
        db.preferences.clear(),
        db.familyMembers.clear(),
        db.memberships.clear(),
        db.transactions.clear(),
        db.expiryBatches.clear(),
        db.vouchers.clear(),
        db.travelRecords.clear(),
        db.reminderOverrides.clear(),
        db.reminderHistory.clear(),
        db.valuationSnapshots.clear(),
        db.importedDocuments.clear(),
        db.auditLogs.clear(),
      ]);
    }
  );
  await ensurePersonalVaultInitialized(db);
}
