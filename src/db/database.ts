import Dexie, { Table } from 'dexie';
import {
  AppPreferences,
  AuditLogEntry,
  DataMode,
  FamilyMember,
  ImportedDocumentLog,
  MembershipAccount,
  PointsExpiryBatch,
  PointsTransaction,
  ReminderHistoryEntry,
  ReminderOverride,
  TravelRecord,
  ValuationSnapshot,
  VoucherBenefit,
} from '../types/domain';

export class RewardsHubDatabase extends Dexie {
  familyMembers!: Table<FamilyMember, string>;
  memberships!: Table<MembershipAccount, string>;
  transactions!: Table<PointsTransaction, string>;
  expiryBatches!: Table<PointsExpiryBatch, string>;
  vouchers!: Table<VoucherBenefit, string>;
  travelRecords!: Table<TravelRecord, string>;
  reminderOverrides!: Table<ReminderOverride, string>;
  reminderHistory!: Table<ReminderHistoryEntry, string>;
  valuationSnapshots!: Table<ValuationSnapshot, string>;
  importedDocuments!: Table<ImportedDocumentLog, string>;
  auditLogs!: Table<AuditLogEntry, string>;
  preferences!: Table<AppPreferences, string>;

  constructor(dbName: string) {
    super(dbName);
    this.version(1).stores({
      familyMembers: 'id, relationship, isPrimary',
      memberships: 'id, category, familyMemberId, isFamilyPooled, isArchived, programmeName',
      transactions: 'id, membershipId, date, type, contributedByFamilyMemberId',
      expiryBatches: 'id, membershipId, expiryDate, status',
      vouchers: 'id, membershipId, familyMemberId, category, expiryDate, status',
      travelRecords: 'id, kind, membershipId, familyMemberId, travelDate, checkInDate',
      reminderOverrides: 'id, targetType, status, expiryDate, isCustom',
      reminderHistory: 'id, reminderId, timestamp',
      valuationSnapshots: 'id, membershipId, changedAt',
      importedDocuments: 'id, reviewStatus, uploadedAt',
      auditLogs: 'id, entityType, timestamp',
      preferences: 'id',
    });
  }
}

export const personalDb = new RewardsHubDatabase('RewardsHubPersonalVault_v1');
export const demoDb = new RewardsHubDatabase('RewardsHubDemoSandbox_v1');

export function getDbForMode(mode: DataMode): RewardsHubDatabase {
  return mode === 'demo' ? demoDb : personalDb;
}
