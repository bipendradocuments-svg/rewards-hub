import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { demoDb, getDbForMode, personalDb, RewardsHubDatabase } from '../db/database';
import { ensureDemoDatabaseSeeded, ensurePersonalVaultInitialized } from '../db/repository';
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
import {
  ComputedMembershipSummary,
  computeMembershipSummaries,
  computePortfolioValuation,
  deriveUnifiedExpiryAlerts,
  PortfolioValuationSummary,
  UnifiedExpiryItem,
} from '../utils/calculations';

const MODE_STORAGE_KEY = 'rewards_hub_active_mode_v1';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning';
}

interface RewardsContextValue {
  mode: DataMode;
  setMode: (next: DataMode) => void;
  resetDemoVault: () => Promise<void>;
  db: RewardsHubDatabase;
  isReady: boolean;

  preferences: AppPreferences;
  familyMembers: FamilyMember[];
  memberships: MembershipAccount[];
  transactions: PointsTransaction[];
  expiryBatches: PointsExpiryBatch[];
  vouchers: VoucherBenefit[];
  travelRecords: TravelRecord[];
  reminderOverrides: ReminderOverride[];
  reminderHistory: ReminderHistoryEntry[];
  valuationSnapshots: ValuationSnapshot[];
  importedDocuments: ImportedDocumentLog[];
  auditLogs: AuditLogEntry[];

  membershipSummaries: ComputedMembershipSummary[];
  expiryAlerts: UnifiedExpiryItem[];
  attentionItems: UnifiedExpiryItem[];
  portfolioValuation: PortfolioValuationSummary;

  // Global Quick Modal Controls
  membershipModalState: { open: boolean; editing?: MembershipAccount };
  openMembershipModal: (editing?: MembershipAccount) => void;
  closeMembershipModal: () => void;

  transactionModalState: { open: boolean; defaultMembershipId?: string };
  openTransactionModal: (defaultMembershipId?: string) => void;
  closeTransactionModal: () => void;

  voucherModalState: { open: boolean; editing?: VoucherBenefit; defaultMembershipId?: string };
  openVoucherModal: (opts?: { editing?: VoucherBenefit; defaultMembershipId?: string }) => void;
  closeVoucherModal: () => void;

  toasts: ToastMessage[];
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_PREFS: AppPreferences = {
  id: 'prefs',
  ownerDisplayName: 'Primary Member',
  defaultLeadDays: [90, 60, 30, 7, 0],
  maskSensitiveNumbers: false,
  pushNotificationsEnabled: false,
  emailDigestEnabled: false,
  emailDigestAddress: '',
  updatedAt: new Date().toISOString(),
};

const RewardsContext = createContext<RewardsContextValue | null>(null);

export function RewardsProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<DataMode>(() => {
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem(MODE_STORAGE_KEY) : null;
    return stored === 'demo' ? 'demo' : 'personal';
  });
  const [isReady, setIsReady] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [membershipModalState, setMembershipModalState] = useState<{
    open: boolean;
    editing?: MembershipAccount;
  }>({ open: false });

  const [transactionModalState, setTransactionModalState] = useState<{
    open: boolean;
    defaultMembershipId?: string;
  }>({ open: false });

  const [voucherModalState, setVoucherModalState] = useState<{
    open: boolean;
    editing?: VoucherBenefit;
    defaultMembershipId?: string;
  }>({ open: false });

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setMode = useCallback(
    (next: DataMode) => {
      setModeState(next);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(MODE_STORAGE_KEY, next);
      }
      showToast(
        next === 'demo'
          ? 'Switched to Interactive Demo Mode (sample data only)'
          : 'Switched to Personal Vault (your private local records)',
        'info'
      );
    },
    [showToast]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      await Promise.all([
        ensurePersonalVaultInitialized(personalDb),
        ensureDemoDatabaseSeeded(demoDb, false),
      ]);
      if (mounted) setIsReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const resetDemoVault = useCallback(async () => {
    await ensureDemoDatabaseSeeded(demoDb, true);
    showToast('Demo Mode sample data restored to defaults', 'info');
  }, [showToast]);

  const db = useMemo(() => getDbForMode(mode), [mode]);

  const liveSnapshot = useLiveQuery(
    async () => {
      const [
        prefs,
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
        db.reminderHistory.orderBy('timestamp').reverse().toArray(),
        db.valuationSnapshots.orderBy('changedAt').reverse().toArray(),
        db.importedDocuments.orderBy('uploadedAt').reverse().toArray(),
        db.auditLogs.orderBy('timestamp').reverse().limit(100).toArray(),
      ]);

      return {
        preferences: prefs || DEFAULT_PREFS,
        familyMembers,
        memberships,
        transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
        expiryBatches,
        vouchers,
        travelRecords,
        reminderOverrides,
        reminderHistory,
        valuationSnapshots,
        importedDocuments,
        auditLogs,
      };
    },
    [db, isReady],
    {
      preferences: DEFAULT_PREFS,
      familyMembers: [],
      memberships: [],
      transactions: [],
      expiryBatches: [],
      vouchers: [],
      travelRecords: [],
      reminderOverrides: [],
      reminderHistory: [],
      valuationSnapshots: [],
      importedDocuments: [],
      auditLogs: [],
    }
  );

  const membershipSummaries = useMemo(
    () =>
      computeMembershipSummaries(
        liveSnapshot.memberships,
        liveSnapshot.transactions,
        liveSnapshot.expiryBatches
      ),
    [liveSnapshot.memberships, liveSnapshot.transactions, liveSnapshot.expiryBatches]
  );

  const expiryAlerts = useMemo(
    () =>
      deriveUnifiedExpiryAlerts({
        memberships: liveSnapshot.memberships,
        transactions: liveSnapshot.transactions,
        batches: liveSnapshot.expiryBatches,
        vouchers: liveSnapshot.vouchers,
        reminderOverrides: liveSnapshot.reminderOverrides,
        defaultLeadDays: liveSnapshot.preferences.defaultLeadDays || [90, 60, 30, 7, 0],
      }),
    [
      liveSnapshot.memberships,
      liveSnapshot.transactions,
      liveSnapshot.expiryBatches,
      liveSnapshot.vouchers,
      liveSnapshot.reminderOverrides,
      liveSnapshot.preferences.defaultLeadDays,
    ]
  );

  const attentionItems = useMemo(
    () =>
      expiryAlerts.filter(
        (item) =>
          item.status === 'active' &&
          !item.isSnoozedCurrently &&
          item.daysRemaining <= 90
      ),
    [expiryAlerts]
  );

  const portfolioValuation = useMemo(
    () =>
      computePortfolioValuation(
        liveSnapshot.memberships,
        liveSnapshot.transactions,
        liveSnapshot.vouchers
      ),
    [liveSnapshot.memberships, liveSnapshot.transactions, liveSnapshot.vouchers]
  );

  const value: RewardsContextValue = {
    mode,
    setMode,
    resetDemoVault,
    db,
    isReady,
    ...liveSnapshot,
    membershipSummaries,
    expiryAlerts,
    attentionItems,
    portfolioValuation,
    membershipModalState,
    openMembershipModal: (editing) => setMembershipModalState({ open: true, editing }),
    closeMembershipModal: () => setMembershipModalState({ open: false }),
    transactionModalState,
    openTransactionModal: (defaultMembershipId) =>
      setTransactionModalState({ open: true, defaultMembershipId }),
    closeTransactionModal: () => setTransactionModalState({ open: false }),
    voucherModalState,
    openVoucherModal: (opts) =>
      setVoucherModalState({
        open: true,
        editing: opts?.editing,
        defaultMembershipId: opts?.defaultMembershipId,
      }),
    closeVoucherModal: () => setVoucherModalState({ open: false }),
    toasts,
    showToast,
    dismissToast,
  };

  return <RewardsContext.Provider value={value}>{children}</RewardsContext.Provider>;
}

export function useRewards(): RewardsContextValue {
  const ctx = useContext(RewardsContext);
  if (!ctx) {
    throw new Error('useRewards must be used inside RewardsProvider');
  }
  return ctx;
}
