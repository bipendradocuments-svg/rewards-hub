import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Calendar,
  Copy,
  Edit3,
  ExternalLink,
  Layers,
  Paperclip,
  Plus,
  Ticket,
  Trash2,
} from 'lucide-react';
import { CategoryPill, UrgencyBadge } from '../components/CategoryBadge';
import { useRewards } from '../context/RewardsContext';
import {
  addStandaloneBatch,
  consumeVoucherUse,
  deleteMembershipCascade,
  recordAudit,
} from '../db/repository';
import { computeInactivityExpiryDate } from '../utils/calculations';
import {
  addMonthsIso,
  daysUntil,
  formatDateHuman,
  formatDateTimeHuman,
  formatInr,
  formatPoints,
  formatSignedPoints,
  maskMembershipNumber,
  todayIso,
} from '../utils/format';

export function MembershipDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    db,
    preferences,
    membershipSummaries,
    transactions,
    expiryBatches,
    vouchers,
    openMembershipModal,
    openTransactionModal,
    openVoucherModal,
    showToast,
  } = useRewards();

  const [showAddBatch, setShowAddBatch] = useState(false);
  const [batchLabel, setBatchLabel] = useState('');
  const [batchPoints, setBatchPoints] = useState('');
  const [batchEarnedDate, setBatchEarnedDate] = useState(todayIso());
  const [batchExpiryDate, setBatchExpiryDate] = useState(addMonthsIso(todayIso(), 12));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const summary = useMemo(
    () => membershipSummaries.find((s) => s.membership.id === id),
    [membershipSummaries, id]
  );

  const accountTransactions = useMemo(
    () => transactions.filter((tx) => tx.membershipId === id),
    [transactions, id]
  );

  const accountBatches = useMemo(
    () =>
      expiryBatches
        .filter((b) => b.membershipId === id)
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)),
    [expiryBatches, id]
  );

  const accountVouchers = useMemo(
    () => vouchers.filter((v) => v.membershipId === id),
    [vouchers, id]
  );

  if (!summary) {
    return (
      <div className="rh-card p-8 text-center space-y-3">
        <h1 className="text-lg font-bold text-navy">Membership not found</h1>
        <Link to="/memberships" className="rh-btn-secondary text-xs">
          Back to Memberships
        </Link>
      </div>
    );
  }

  const { membership: m, currentBalance, estimatedValueInr, lastActivityDate } = summary;
  const inactivityDeadline = computeInactivityExpiryDate(m, accountTransactions);

  const handleToggleArchive = async () => {
    const nextArchived = !m.isArchived;
    await db.memberships.update(m.id, {
      isArchived: nextArchived,
      lastUpdatedAt: new Date().toISOString(),
    });
    await recordAudit(
      db,
      nextArchived ? 'MEMBERSHIP_ARCHIVED' : 'MEMBERSHIP_RESTORED',
      'membership',
      `${nextArchived ? 'Archived' : 'Restored'} ${m.programmeName}`,
      m.id
    );
    showToast(nextArchived ? 'Membership archived' : 'Membership restored');
  };

  const handleDelete = async () => {
    await deleteMembershipCascade(db, m.id);
    showToast(`Deleted ${m.programmeName}`, 'info');
    navigate('/memberships');
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const pts = Math.max(1, Math.round(Number(batchPoints) || 0));
    await addStandaloneBatch(db, {
      membershipId: m.id,
      label: batchLabel.trim() || 'Dated Points Batch',
      initialPoints: pts,
      remainingPoints: pts,
      earnedDate: batchEarnedDate,
      expiryDate: batchExpiryDate,
    });
    setBatchLabel('');
    setBatchPoints('');
    setShowAddBatch(false);
    showToast('Added separate points expiry batch');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          to="/memberships"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-navy"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>All Memberships</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => openMembershipModal(m)}
            className="rh-btn-secondary py-1.5 px-3 text-xs"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
          <button
            type="button"
            onClick={handleToggleArchive}
            className="rh-btn-secondary py-1.5 px-3 text-xs"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{m.isArchived ? 'Restore' : 'Archive'}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="rh-btn-secondary py-1.5 px-3 text-xs text-crimson hover:bg-crimson-tint"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div className="rounded-card bg-crimson-tint border border-crimson/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-crimson font-semibold">
            Permanently delete {m.programmeName} and all its points transactions & expiry batches?
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="rh-btn-secondary py-1 px-3 text-xs"
            >
              Cancel
            </button>
            <button
              id="confirm-delete-membership"
              type="button"
              onClick={handleDelete}
              className="rounded-xl bg-crimson text-white px-3 py-1.5 text-xs font-semibold"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      )}

      {/* Primary Membership Card */}
      <section className="rh-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <CategoryPill category={m.category} customLabel={m.customCategoryLabel} />
              <span className="rh-badge bg-navy text-white">{m.tierStatus}</span>
              {m.isFamilyPooled && (
                <span className="rh-badge bg-teal-tint text-teal-dark">
                  {m.poolGroupName || 'Family Pooled'}
                </span>
              )}
              {m.isArchived && (
                <span className="rh-badge bg-amber-tint text-amber-dark">Archived</span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-navy">{m.programmeName}</h1>
            <div className="text-xs text-ink-secondary flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Holder: {m.accountHolderName}</span>
              <span className="inline-flex items-center gap-1.5 font-mono">
                ID: {maskMembershipNumber(m.membershipNumber, preferences.maskSensitiveNumbers)}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(m.membershipNumber);
                    showToast('Copied membership number');
                  }}
                  className="text-teal-dark hover:underline"
                  aria-label="Copy membership number"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </span>
              {m.officialWebsite && (
                <a
                  href={m.officialWebsite}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-teal-dark font-semibold hover:underline"
                >
                  <span>Official Site</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          <div className="sm:text-right bg-canvas rounded-2xl px-4 py-3 border border-border">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Current Calculated Balance
            </div>
            <div className="text-3xl font-bold text-navy tabular-nums mt-0.5">
              {formatPoints(currentBalance)}
            </div>
            <div className="text-xs text-ink-secondary">{m.currencyUnit}</div>
            {estimatedValueInr > 0 && (
              <div className="text-xs font-semibold text-teal-dark tabular-nums mt-1">
                ~{formatInr(estimatedValueInr)} est. (@ ₹{m.estimatedInrPerUnit}/unit)
              </div>
            )}
          </div>
        </div>

        {/* Key Metadata Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-border text-xs">
          <div>
            <div className="text-ink-muted">Opening Balance</div>
            <div className="font-semibold text-ink tabular-nums mt-0.5">
              {formatPoints(m.openingBalance)} {m.currencyUnit}
            </div>
          </div>
          <div>
            <div className="text-ink-muted">Joining / Renewal</div>
            <div className="font-semibold text-ink mt-0.5">
              {m.joiningDate ? formatDateHuman(m.joiningDate) : '—'} /{' '}
              {m.renewalDate ? formatDateHuman(m.renewalDate) : '—'}
            </div>
          </div>
          <div>
            <div className="text-ink-muted">Expiry Rule</div>
            <div className="font-semibold text-ink mt-0.5">
              {m.expiryRuleType === 'fixed_date'
                ? 'Per-Batch Fixed Dates'
                : m.expiryRuleType === 'inactivity_months'
                ? `${m.inactivityMonths}m Rolling Inactivity`
                : 'No Expiry While Active'}
            </div>
          </div>
          <div>
            <div className="text-ink-muted">Source & Last Updated</div>
            <div className="font-semibold text-ink mt-0.5 capitalize">
              {m.source.replace('_', ' ')} • {formatDateTimeHuman(m.lastUpdatedAt)}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            id="detail-log-points-btn"
            type="button"
            onClick={() => openTransactionModal(m.id)}
            className="rh-btn-primary text-xs py-2"
          >
            <Plus className="w-4 h-4" />
            <span>Earn / Redeem / Transfer Points</span>
          </button>
          <button
            type="button"
            onClick={() => openVoucherModal({ defaultMembershipId: m.id })}
            className="rh-btn-secondary text-xs py-2"
          >
            <Ticket className="w-4 h-4 text-teal" />
            <span>Add Voucher / Benefit</span>
          </button>
        </div>
      </section>

      {/* Individual Points Expiry Batches & Inactivity Tracker */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-navy" />
            <h2 className="text-base font-bold text-navy">
              Points Expiry Batches & Deadlines
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowAddBatch((v) => !v)}
            className="text-xs font-semibold text-teal-dark hover:underline"
          >
            {showAddBatch ? 'Cancel' : '+ Add Expiry Batch'}
          </button>
        </div>

        {m.expiryRuleType === 'inactivity_months' && inactivityDeadline && (
          <div className="rh-card p-4 bg-teal-tint/40 border-teal/25 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-teal-dark">
                Rolling Inactivity Rule ({m.inactivityMonths} Months)
              </div>
              <div className="text-sm font-semibold text-navy mt-0.5">
                Balance remains active until {formatDateHuman(inactivityDeadline)}
              </div>
              <div className="text-xs text-ink-secondary">
                Last qualifying activity: {formatDateHuman(lastActivityDate)}. Any new earn or
                redemption extends this deadline automatically.
              </div>
            </div>
            <UrgencyBadge
              urgency={
                daysUntil(inactivityDeadline) <= 30
                  ? 'urgent'
                  : daysUntil(inactivityDeadline) <= 90
                  ? 'soon'
                  : 'scheduled'
              }
              daysRemaining={daysUntil(inactivityDeadline)}
            />
          </div>
        )}

        {showAddBatch && (
          <form onSubmit={handleCreateBatch} className="rh-card p-4 space-y-3">
            <div className="text-xs font-bold text-navy">
              Track Separate Points Batch Expiry Date
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={batchLabel}
                onChange={(e) => setBatchLabel(e.target.value)}
                placeholder="Batch label (e.g. 2024 Flights)"
                className="rh-input"
              />
              <input
                type="number"
                min="1"
                required
                value={batchPoints}
                onChange={(e) => setBatchPoints(e.target.value)}
                placeholder={`Points (${m.currencyUnit})`}
                className="rh-input tabular-nums"
              />
              <input
                type="date"
                required
                value={batchEarnedDate}
                onChange={(e) => setBatchEarnedDate(e.target.value)}
                className="rh-input"
                aria-label="Earned date"
              />
              <input
                type="date"
                required
                value={batchExpiryDate}
                onChange={(e) => setBatchExpiryDate(e.target.value)}
                className="rh-input"
                aria-label="Expiry date"
              />
            </div>
            <div className="flex justify-end">
              <button type="submit" className="rh-btn-primary text-xs py-2">
                Save Expiry Batch
              </button>
            </div>
          </form>
        )}

        {accountBatches.length === 0 ? (
          <div className="rh-card p-4 text-xs text-ink-secondary">
            No individual dated points batches recorded for this membership. Add batches above if
            chunks of points expire on separate dates (e.g., KrisFlyer, Emirates Skywards, HDFC
            Infinia).
          </div>
        ) : (
          <div className="space-y-2.5">
            {accountBatches.map((batch) => {
              const d = daysUntil(batch.expiryDate);
              const pct =
                batch.initialPoints > 0
                  ? Math.round((batch.remainingPoints / batch.initialPoints) * 100)
                  : 0;
              return (
                <div key={batch.id} className="rh-card p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-ink">{batch.label}</div>
                      <div className="text-xs text-ink-secondary">
                        Earned {formatDateHuman(batch.earnedDate)} • Expires{' '}
                        <strong>{formatDateHuman(batch.expiryDate)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-navy tabular-nums">
                        {formatPoints(batch.remainingPoints)} / {formatPoints(batch.initialPoints)}
                      </span>
                      {batch.remainingPoints === 0 ? (
                        <span className="rh-badge bg-canvas-subtle text-ink-muted">Depleted</span>
                      ) : (
                        <UrgencyBadge
                          urgency={d < 0 ? 'expired' : d <= 14 ? 'urgent' : d <= 45 ? 'soon' : 'scheduled'}
                          daysRemaining={d}
                        />
                      )}
                    </div>
                  </div>
                  <div className="h-1.5 rounded-full bg-canvas-subtle overflow-hidden">
                    <div
                      className="h-full bg-teal rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Linked Vouchers & Benefits */}
      {accountVouchers.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-navy">Linked Vouchers & Tier Benefits</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {accountVouchers.map((v) => (
              <div key={v.id} className="rh-card p-4 space-y-2 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-teal-dark capitalize">
                      {v.recordKind}
                    </span>
                    <span className="text-xs text-ink-muted">
                      Expires {formatDateHuman(v.expiryDate)}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-navy mt-1">{v.name}</div>
                  {v.conditions && (
                    <p className="text-xs text-ink-secondary mt-1">{v.conditions}</p>
                  )}
                </div>
                <div className="pt-2 border-t border-border flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink tabular-nums">
                    {v.remainingUses} / {v.totalUses} remaining
                  </span>
                  {v.remainingUses > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        await consumeVoucherUse(db, v.id);
                        showToast(`Marked 1 use on ${v.name}`);
                      }}
                      className="text-xs font-semibold text-navy hover:underline"
                    >
                      Mark 1 Used
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Rules, Notes & Attachments */}
      {(m.earningRules || m.conversionNotes || m.notes || m.attachments.length > 0) && (
        <section className="rh-card p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-navy">Programme Rules, Notes & Attachments</h2>
          {m.earningRules && (
            <div>
              <span className="font-semibold text-ink">Earning Rules: </span>
              <span className="text-ink-secondary">{m.earningRules}</span>
            </div>
          )}
          {m.conversionNotes && (
            <div>
              <span className="font-semibold text-ink">Transfer Partners: </span>
              <span className="text-ink-secondary">{m.conversionNotes}</span>
            </div>
          )}
          {m.notes && (
            <div>
              <span className="font-semibold text-ink">Notes: </span>
              <span className="text-ink-secondary">{m.notes}</span>
            </div>
          )}
          {m.attachments.length > 0 && (
            <div className="pt-2 flex flex-wrap gap-2">
              {m.attachments.map((att) => (
                <a
                  key={att.id}
                  href={att.dataUrl || '#'}
                  download={att.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-canvas border border-border font-semibold text-navy hover:bg-canvas-subtle"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>{att.name}</span>
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Transaction History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-navy">
            Transaction History ({accountTransactions.length})
          </h2>
          <button
            type="button"
            onClick={() => openTransactionModal(m.id)}
            className="text-xs font-semibold text-teal-dark hover:underline"
          >
            + Add Entry
          </button>
        </div>

        {accountTransactions.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            No transactions recorded for {m.programmeName} yet. Current balance equals opening
            balance ({formatPoints(m.openingBalance)} {m.currencyUnit}).
          </div>
        ) : (
          <div className="rh-card divide-y divide-border overflow-hidden">
            {accountTransactions.map((tx) => (
              <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-sm font-semibold text-ink">
                    {tx.relatedActivity || tx.earningSource || 'Points Adjustment'}
                  </div>
                  <div className="text-xs text-ink-secondary flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {formatDateHuman(tx.date)}
                    </span>
                    <span>•</span>
                    <span className="capitalize">{tx.type.replace('_', ' ')}</span>
                    <span>•</span>
                    <span className="capitalize">Source: {tx.sourceChannel.replace('_', ' ')}</span>
                  </div>
                  {tx.notes && <div className="text-xs text-ink-muted">{tx.notes}</div>}
                </div>
                <div
                  className={`text-base font-bold tabular-nums shrink-0 ${
                    tx.pointsDelta >= 0 ? 'text-teal-dark' : 'text-ink'
                  }`}
                >
                  {formatSignedPoints(tx.pointsDelta)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
