import { useMemo, useState } from 'react';
import { Check, Edit3, Plus, Ticket, Trash2, Users } from 'lucide-react';
import { UrgencyBadge } from '../components/CategoryBadge';
import { VOUCHER_CATEGORY_LABELS } from '../components/VoucherModal';
import { useRewards } from '../context/RewardsContext';
import { consumeVoucherUse, recordAudit } from '../db/repository';
import { VoucherBenefit } from '../types/domain';
import { daysUntil, formatDateHuman, formatInr } from '../utils/format';

export function VouchersPage() {
  const { db, vouchers, openVoucherModal, showToast } = useRewards();
  const [filter, setFilter] = useState<'active' | 'shared' | 'used'>('active');

  const filtered = useMemo(() => {
    return [...vouchers]
      .filter((v) => {
        const expired = daysUntil(v.expiryDate) < 0;
        const active = v.status !== 'redeemed' && v.remainingUses > 0 && !expired;
        if (filter === 'active') return active;
        if (filter === 'shared') return v.isSharedFamily && active;
        return !active;
      })
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [vouchers, filter]);

  const handleDelete = async (v: VoucherBenefit) => {
    await db.vouchers.delete(v.id);
    await recordAudit(db, 'VOUCHER_DELETED', 'voucher', `Deleted ${v.name}`, v.id);
    showToast(`Removed ${v.name}`, 'info');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Vouchers & Membership Benefits
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Complimentary nights, flight & hotel vouchers, suite upgrades, lounge passes, and
            dining perks.
          </p>
        </div>

        <button
          id="vouchers-add-btn"
          type="button"
          onClick={() => openVoucherModal()}
          className="rh-btn-primary text-xs py-2.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Voucher / Benefit</span>
        </button>
      </div>

      <div className="inline-flex p-1 rounded-2xl bg-canvas-subtle border border-border">
        {[
          { id: 'active', label: 'Available & Active' },
          { id: 'shared', label: 'Shared Family Perks' },
          { id: 'used', label: 'Redeemed / Expired' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              filter === tab.id ? 'bg-white text-navy shadow-sm' : 'text-ink-secondary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rh-card p-8 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-teal-tint text-teal-dark flex items-center justify-center mx-auto">
            <Ticket className="w-5 h-5" />
          </div>
          <div className="text-sm font-bold text-navy">No vouchers or benefits in this view</div>
          <p className="text-xs text-ink-secondary max-w-md mx-auto">
            Record free-night awards, milestone gift cards, upgrade certificates, and lounge quotas
            so they never expire unused.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((v) => {
            const d = daysUntil(v.expiryDate);
            return (
              <div
                key={v.id}
                className="rh-card p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-teal-dark">
                      {v.issuingProgramme}
                    </span>
                    <UrgencyBadge
                      urgency={
                        d < 0 ? 'expired' : d <= 14 ? 'urgent' : d <= 45 ? 'soon' : 'scheduled'
                      }
                      daysRemaining={d}
                    />
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-navy">{v.name}</h2>
                    <div className="text-xs text-ink-muted mt-0.5">
                      {VOUCHER_CATEGORY_LABELS[v.category]}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {v.monetaryValueInr ? (
                      <span
                        className={`rh-badge tabular-nums ${
                          v.isGuaranteedCashValue
                            ? 'bg-teal-tint text-teal-dark'
                            : 'bg-navy-tint text-navy'
                        }`}
                      >
                        {formatInr(v.monetaryValueInr)}{' '}
                        {v.isGuaranteedCashValue ? '(Face Value)' : '(Est. Perk Value)'}
                      </span>
                    ) : null}
                    {v.isSharedFamily && (
                      <span className="rh-badge bg-canvas-subtle text-ink-secondary">
                        <Users className="w-3 h-3" />
                        Shared Family
                      </span>
                    )}
                    {v.code && (
                      <span className="px-2 py-0.5 rounded bg-canvas-subtle font-mono text-[11px] text-ink">
                        Code: {v.code}
                      </span>
                    )}
                  </div>

                  {v.conditions && (
                    <p className="text-xs text-ink-secondary leading-relaxed">{v.conditions}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-navy tabular-nums">
                      {v.remainingUses} of {v.totalUses} uses remaining
                    </div>
                    <div className="text-ink-muted">
                      Valid thru {formatDateHuman(v.expiryDate)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {v.remainingUses > 0 && d >= 0 && (
                      <button
                        type="button"
                        onClick={async () => {
                          await consumeVoucherUse(db, v.id);
                          showToast(`Recorded 1 redemption on ${v.name}`);
                        }}
                        className="rh-btn-teal py-1.5 px-3 text-xs"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Use 1</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openVoucherModal({ editing: v })}
                      className="p-2 rounded-xl text-ink-secondary hover:bg-canvas-subtle"
                      aria-label="Edit voucher"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(v)}
                      className="p-2 rounded-xl text-crimson hover:bg-crimson-tint"
                      aria-label="Delete voucher"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
