import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Database,
  Download,
  FolderSync,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  Users,
} from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import {
  exportVaultBackupJson,
  importVaultBackupJson,
  recordAudit,
  wipeEntirePersonalVault,
} from '../db/repository';
import {
  formatDateTimeHuman,
  todayIso,
  triggerFileDownload,
} from '../utils/format';

export function SettingsPage() {
  const {
    mode,
    setMode,
    resetDemoVault,
    db,
    preferences,
    membershipSummaries,
    auditLogs,
    showToast,
  } = useRewards();

  const [displayName, setDisplayName] = useState(preferences.ownerDisplayName);
  const [digestEmail, setDigestEmail] = useState(preferences.emailDigestAddress);
  const [confirmWipe, setConfirmWipe] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.preferences.put({
      ...preferences,
      ownerDisplayName: displayName.trim() || 'Primary Member',
      emailDigestAddress: digestEmail.trim(),
      updatedAt: new Date().toISOString(),
    });
    await recordAudit(db, 'PREFERENCES_UPDATED', 'system', 'Updated profile & notification settings');
    showToast('Saved profile preferences');
  };

  const handleExportJson = async () => {
    const json = await exportVaultBackupJson(db);
    triggerFileDownload(
      `rewards-hub-${mode}-backup-${todayIso()}.json`,
      json,
      'application/json;charset=utf-8'
    );
    await recordAudit(db, 'DATA_EXPORTED_JSON', 'system', `Exported ${mode} vault JSON backup`);
    showToast('Downloaded full JSON backup');
  };

  const handleExportCsv = async () => {
    const header = [
      'Programme',
      'Category',
      'Account Holder',
      'Tier',
      'Balance',
      'Currency',
      'Estimated Value (INR)',
      'Renewal Date',
      'Next Expiry Date',
      'Family Pooled',
    ].join(',');

    const rows = membershipSummaries.map((s) => {
      const m = s.membership;
      const cols = [
        m.programmeName,
        m.category,
        m.accountHolderName,
        m.tierStatus,
        String(s.currentBalance),
        m.currencyUnit,
        String(Math.round(s.estimatedValueInr)),
        m.renewalDate || '',
        s.nextExpiryDate || '',
        m.isFamilyPooled ? 'Yes' : 'No',
      ];
      return cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(',');
    });

    triggerFileDownload(
      `rewards-hub-memberships-${todayIso()}.csv`,
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8'
    );
    showToast('Downloaded CSV summary');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importVaultBackupJson(db, text);
      showToast('Restored vault backup successfully');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Invalid backup file format.',
        'warning'
      );
    }
  };

  const handleWipePersonal = async () => {
    await wipeEntirePersonalVault(db);
    setConfirmWipe(false);
    showToast('All data in active vault has been permanently deleted.', 'info');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Profile, Privacy & Settings
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Dataset mode, household hubs, data export, deletion controls, and security audit trail.
        </p>
      </div>

      {/* Quick Management Links (Especially convenient on mobile) */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Link to="/family" className="rh-card-interactive p-4 space-y-1">
          <Users className="w-4 h-4 text-navy" />
          <div className="text-xs font-bold text-navy">Family Profiles</div>
          <div className="text-[11px] text-ink-muted">Individual & pools</div>
        </Link>
        <Link to="/valuation" className="rh-card-interactive p-4 space-y-1">
          <TrendingUp className="w-4 h-4 text-teal-dark" />
          <div className="text-xs font-bold text-navy">Point Valuation</div>
          <div className="text-[11px] text-ink-muted">₹/pt rates & ratios</div>
        </Link>
        <Link to="/sync" className="rh-card-interactive p-4 space-y-1">
          <FolderSync className="w-4 h-4 text-amber-dark" />
          <div className="text-xs font-bold text-navy">Sync & Import</div>
          <div className="text-[11px] text-ink-muted">Email & PDF review</div>
        </Link>
        <Link to="/assistant" className="rh-card-interactive p-4 space-y-1">
          <Sparkles className="w-4 h-4 text-navy" />
          <div className="text-xs font-bold text-navy">Rewards Q&A</div>
          <div className="text-[11px] text-ink-muted">Verified assistant</div>
        </Link>
      </section>

      {/* Dataset Switcher: Personal Vault vs Interactive Demo Mode */}
      <section className="rh-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-navy">
              Active Storage Mode: {mode === 'personal' ? 'Personal Vault' : 'Interactive Demo Mode'}
            </h2>
            <p className="text-xs text-ink-secondary">
              Demo sample records live in a completely isolated IndexedDB database and never mix
              with your real Personal Vault.
            </p>
          </div>
          {mode === 'demo' && (
            <button
              type="button"
              onClick={resetDemoVault}
              className="rh-btn-secondary text-xs py-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Dataset</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            id="settings-switch-personal"
            type="button"
            onClick={() => setMode('personal')}
            className={`p-4 rounded-xl border text-left transition-all ${
              mode === 'personal'
                ? 'border-navy bg-navy-tint/40 ring-1 ring-navy'
                : 'border-border bg-white hover:bg-canvas-subtle'
            }`}
          >
            <div className="text-sm font-bold text-navy">Personal Vault (Real Data)</div>
            <div className="text-xs text-ink-secondary mt-1">
              Clean, private local storage for your actual loyalty accounts, points batches, and
              vouchers.
            </div>
          </button>

          <button
            id="settings-switch-demo"
            type="button"
            onClick={() => setMode('demo')}
            className={`p-4 rounded-xl border text-left transition-all ${
              mode === 'demo'
                ? 'border-amber bg-amber-tint/40 ring-1 ring-amber'
                : 'border-border bg-white hover:bg-canvas-subtle'
            }`}
          >
            <div className="text-sm font-bold text-amber-dark">Interactive Demo Mode</div>
            <div className="text-xs text-ink-secondary mt-1">
              Pre-populated airline, hotel, credit card, family pool, and expiring points batches to
              test every feature safely.
            </div>
          </button>
        </div>
      </section>

      {/* Profile & Privacy Preferences */}
      <form onSubmit={handleSaveProfile} className="rh-card p-5 space-y-4">
        <h2 className="text-base font-bold text-navy">Profile & Privacy Controls</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pref-owner-name" className="rh-label">
              Primary Account Holder Name
            </label>
            <input
              id="pref-owner-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="rh-input"
            />
          </div>
          <div>
            <label htmlFor="pref-digest-email" className="rh-label">
              Email Address for Expiry Digests
            </label>
            <input
              id="pref-digest-email"
              type="email"
              value={digestEmail}
              onChange={(e) => setDigestEmail(e.target.value)}
              placeholder="you@example.com"
              className="rh-input"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={preferences.maskSensitiveNumbers}
            onChange={async (e) => {
              await db.preferences.put({
                ...preferences,
                maskSensitiveNumbers: e.target.checked,
                updatedAt: new Date().toISOString(),
              });
            }}
            className="w-4 h-4 rounded text-navy"
          />
          <span className="text-xs font-semibold text-ink">
            Mask membership & card account numbers on screen (•••• 1234)
          </span>
        </label>

        <div className="flex justify-end">
          <button type="submit" className="rh-btn-primary text-xs py-2">
            Save Preferences
          </button>
        </div>
      </form>

      {/* Data Portability & Vault Deletion */}
      <section className="rh-card p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-navy">Data Export, Backup & Deletion</h2>
          <p className="text-xs text-ink-secondary">
            You own 100% of your data. Export full JSON backups for cross-device transfer or delete
            your local vault at any time.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            id="settings-export-json"
            type="button"
            onClick={handleExportJson}
            className="rh-btn-secondary text-xs"
          >
            <Download className="w-4 h-4 text-navy" />
            <span>Export Full JSON Backup</span>
          </button>

          <button
            id="settings-export-csv"
            type="button"
            onClick={handleExportCsv}
            className="rh-btn-secondary text-xs"
          >
            <Download className="w-4 h-4 text-teal-dark" />
            <span>Export Memberships CSV</span>
          </button>

          <label className="rh-btn-secondary text-xs cursor-pointer">
            <Upload className="w-4 h-4 text-navy" />
            <span>Restore JSON Backup</span>
            <input
              type="file"
              accept="application/json,.json"
              onChange={handleImportJson}
              className="hidden"
            />
          </label>

          <button
            type="button"
            onClick={() => setConfirmWipe(true)}
            className="rh-btn-secondary text-xs text-crimson hover:bg-crimson-tint"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete All Vault Data</span>
          </button>
        </div>

        {confirmWipe && (
          <div className="rounded-xl bg-crimson-tint border border-crimson/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-semibold text-crimson">
              Permanently erase all records in the active {mode} vault? Export a JSON backup first
              if you wish to keep a copy.
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmWipe(false)}
                className="rh-btn-secondary py-1 px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleWipePersonal}
                className="rounded-xl bg-crimson text-white px-3 py-1.5 text-xs font-semibold"
              >
                Erase Vault
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Cloud Architecture & Supabase Schema Reference */}
      <section className="rh-card p-5 flex items-start gap-3 text-xs">
        <Database className="w-5 h-5 text-teal-dark shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-navy">
            Cloud Sync Ready — Supabase PostgreSQL + RLS Schema Included
          </h2>
          <p className="text-ink-secondary leading-relaxed">
            This repository includes <code>supabase/schema.sql</code> defining all 18 relational
            tables (Users, Family Members, Programmes, Accounts, Balances, Transactions, Expiry
            Batches, Vouchers, Benefits, Travel, Reminders, Notifications, OAuth Vault Integrations,
            Sync History, Documents, and Audit Logs) with strict PostgreSQL Row-Level Security
            policies for Phase 2 cloud deployment.
          </p>
        </div>
      </section>

      {/* Security Audit Log */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-navy" />
          <h2 className="text-base font-bold text-navy">
            Security & Change Audit Log ({auditLogs.length})
          </h2>
        </div>

        {auditLogs.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            Important account changes, balance updates, and data exports are recorded here.
          </div>
        ) : (
          <div className="rh-card divide-y divide-border max-h-72 overflow-y-auto">
            {auditLogs.slice(0, 30).map((entry) => (
              <div
                key={entry.id}
                className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-mono text-[11px] font-bold text-navy mr-2">
                    {entry.action}
                  </span>
                  <span className="text-ink-secondary">{entry.summary}</span>
                </div>
                <span className="text-ink-muted shrink-0 tabular-nums">
                  {formatDateTimeHuman(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
