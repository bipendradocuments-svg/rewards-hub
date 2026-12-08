import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ChevronRight,
  Coins,
  FolderSync,
  Plus,
  Sparkles,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';
import { CategoryIcon, UrgencyBadge } from '../components/CategoryBadge';
import { useRewards } from '../context/RewardsContext';
import {
  daysUntil,
  formatDateHuman,
  formatInr,
  formatPoints,
  formatSignedPoints,
} from '../utils/format';

export function HomePage() {
  const {
    mode,
    setMode,
    memberships,
    membershipSummaries,
    transactions,
    vouchers,
    attentionItems,
    portfolioValuation,
    openMembershipModal,
    openTransactionModal,
    openVoucherModal,
  } = useRewards();
  const navigate = useNavigate();

  const activeSummaries = membershipSummaries.filter((s) => !s.membership.isArchived);

  const totalPointsAndMiles = activeSummaries.reduce(
    (sum, item) => sum + item.currentBalance,
    0
  );

  const pointsExpiringSoon = activeSummaries.reduce(
    (sum, item) => sum + item.expiringWithin90dPoints,
    0
  );

  const availableVouchers = vouchers.filter(
    (v) => v.status !== 'redeemed' && v.remainingUses > 0 && daysUntil(v.expiryDate) >= 0
  );

  const upcomingRenewals = activeSummaries
    .filter((s) => s.membership.renewalDate && daysUntil(s.membership.renewalDate) >= 0)
    .sort((a, b) =>
      (a.membership.renewalDate || '').localeCompare(b.membership.renewalDate || '')
    );

  const membershipLookup = new Map(memberships.map((m) => [m.id, m]));

  // Clean, honest onboarding when Personal Vault has no records yet
  if (mode === 'personal' && memberships.length === 0 && vouchers.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-navy">Rewards Hub</h1>
            <p className="text-sm text-ink-secondary mt-0.5">
              Your private loyalty, miles, hotel & credit card command centre.
            </p>
          </div>
        </div>

        <section className="rh-card p-6 sm:p-8 bg-white space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-navy text-teal-light flex items-center justify-center">
            <Coins className="w-6 h-6" />
          </div>
          <div className="space-y-2 max-w-xl">
            <h2 className="text-xl font-bold text-navy">
              Start your Personal Rewards Vault
            </h2>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Your personal vault starts completely empty with zero fake records. All data is stored
              locally on your device in IndexedDB—track airlines, hotels, credit card points,
              multi-batch expiry dates, vouchers, and family pools in one place.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              id="empty-add-first-membership"
              type="button"
              onClick={() => openMembershipModal()}
              className="rh-btn-primary"
            >
              <Plus className="w-4 h-4" />
              <span>Add Your First Membership</span>
            </button>

            <Link id="empty-import-statement" to="/sync" className="rh-btn-secondary">
              <FolderSync className="w-4 h-4 text-teal" />
              <span>Import Email / Statement</span>
            </Link>

            <button
              id="empty-explore-demo"
              type="button"
              onClick={() => setMode('demo')}
              className="rh-btn-teal"
            >
              <Sparkles className="w-4 h-4" />
              <span>Explore Interactive Demo Mode</span>
            </button>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rh-card p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-teal-dark">
              Granular Expiry Batches
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Track individual points batches with distinct expiry dates alongside 12/24/36-month
              inactivity rules.
            </p>
          </div>
          <div className="rh-card p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-navy">
              Honest Sync & Review
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Parse booking emails and statements locally with mandatory human confirmation—never
              stores banking passwords or OTPs.
            </p>
          </div>
          <div className="rh-card p-4 space-y-1.5">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-dark">
              Valuation & Family Pools
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">
              Separate individual vs family-pooled balances and distinguish estimated point value
              from guaranteed cash vouchers.
            </p>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Heading & Quick Add */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">Overview</h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Centralised loyalty balances, upcoming expiries, and active perks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="home-log-points-btn"
            type="button"
            onClick={() => openTransactionModal()}
            className="rh-btn-secondary py-2 px-3 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log Points</span>
          </button>
          <button
            id="home-add-membership-btn"
            type="button"
            onClick={() => openMembershipModal()}
            className="rh-btn-primary py-2 px-3.5 text-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Membership</span>
          </button>
        </div>
      </div>

      {/* Hero Summary Card in Deep Navy */}
      <section className="rounded-card bg-navy text-white p-5 sm:p-6 shadow-elevated space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-white/70">
              Total Accumulated Points & Miles
            </div>
            <div className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums mt-1">
              {formatPoints(totalPointsAndMiles)}
              <span className="text-sm font-medium text-teal-light ml-2">units</span>
            </div>
            <p className="text-xs text-white/75 mt-1">
              Across {activeSummaries.length} active loyalty programme
              {activeSummaries.length === 1 ? '' : 's'}
            </p>
          </div>

          <Link
            to="/valuation"
            className="rounded-xl bg-navy-light/90 border border-white/10 px-4 py-3 hover:border-teal-light/50 transition-colors group"
          >
            <div className="flex items-center justify-between gap-3 text-[11px] font-semibold uppercase tracking-wider text-teal-light">
              <span>Est. Rewards Value</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {formatInr(portfolioValuation.totalEstimatedLoyaltyValueInr)}
            </div>
            <div className="text-[11px] text-white/70 mt-0.5">
              + {formatInr(portfolioValuation.totalGuaranteedVoucherValueInr)} face-value vouchers
            </div>
          </Link>
        </div>

        {/* 4 Key Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-white/10">
          <Link
            to="/memberships"
            className="rounded-xl bg-white/5 hover:bg-white/10 px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] text-white/70 font-medium">Active Programmes</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{activeSummaries.length}</div>
          </Link>

          <Link
            to="/reminders"
            className="rounded-xl bg-white/5 hover:bg-white/10 px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] text-amber-tint font-medium">Expiring (90d)</div>
            <div className="text-lg font-bold tabular-nums text-amber-tint mt-0.5">
              {formatPoints(pointsExpiringSoon)}
            </div>
          </Link>

          <Link
            to="/vouchers"
            className="rounded-xl bg-white/5 hover:bg-white/10 px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] text-teal-light font-medium">Available Vouchers</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">
              {availableVouchers.length}
            </div>
          </Link>

          <Link
            to="/reminders"
            className="rounded-xl bg-white/5 hover:bg-white/10 px-3.5 py-2.5 transition-colors"
          >
            <div className="text-[11px] text-white/70 font-medium">Needs Attention</div>
            <div className="text-lg font-bold tabular-nums mt-0.5">{attentionItems.length}</div>
          </Link>
        </div>
      </section>

      {/* Quick Hub Navigation Pills (Mobile-friendly access to Vouchers, Valuation, Family, Sync) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <Link
          to="/vouchers"
          className="rh-card-interactive px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold text-navy"
        >
          <div className="w-8 h-8 rounded-xl bg-teal-tint text-teal-dark flex items-center justify-center shrink-0">
            <Ticket className="w-4 h-4" />
          </div>
          <div>
            <div>Vouchers & Perks</div>
            <div className="text-[11px] font-normal text-ink-muted">
              {availableVouchers.length} active
            </div>
          </div>
        </Link>

        <Link
          to="/valuation"
          className="rh-card-interactive px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold text-navy"
        >
          <div className="w-8 h-8 rounded-xl bg-navy-tint text-navy flex items-center justify-center shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div>Valuation</div>
            <div className="text-[11px] font-normal text-ink-muted">Calculator & ratios</div>
          </div>
        </Link>

        <Link
          to="/family"
          className="rh-card-interactive px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold text-navy"
        >
          <div className="w-8 h-8 rounded-xl bg-canvas-subtle text-ink flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div>
            <div>Family Pools</div>
            <div className="text-[11px] font-normal text-ink-muted">Individual vs pooled</div>
          </div>
        </Link>

        <Link
          to="/sync"
          className="rh-card-interactive px-3.5 py-3 flex items-center gap-2.5 text-xs font-semibold text-navy"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-tint text-amber-dark flex items-center justify-center shrink-0">
            <FolderSync className="w-4 h-4" />
          </div>
          <div>
            <div>Sync & Import</div>
            <div className="text-[11px] font-normal text-ink-muted">Email & PDF parser</div>
          </div>
        </Link>
      </div>

      {/* NEEDS YOUR ATTENTION */}
      <section aria-labelledby="needs-attention-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber" />
            <h2 id="needs-attention-heading" className="text-base font-bold text-navy">
              Needs Your Attention
            </h2>
          </div>
          <Link to="/reminders" className="text-xs font-semibold text-teal-dark hover:underline">
            Manage all ({attentionItems.length})
          </Link>
        </div>

        {attentionItems.length === 0 ? (
          <div className="rh-card p-5 text-sm text-ink-secondary">
            Nothing is expiring within the next 90 days. Your loyalty balances and vouchers are in
            good standing.
          </div>
        ) : (
          <div className="space-y-2.5">
            {attentionItems.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.navigationPath)}
                className="rh-card-interactive w-full text-left p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      {item.programmeName}
                    </span>
                    <UrgencyBadge urgency={item.urgency} daysRemaining={item.daysRemaining} />
                  </div>
                  <div className="text-sm font-semibold text-ink truncate">{item.title}</div>
                  <div className="text-xs text-ink-secondary truncate">
                    {formatDateHuman(item.expiryDate)} • {item.subtitle}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Two-Column Grid on Tablet/Desktop: Available Vouchers + Upcoming Renewals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Available Vouchers & Benefits */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy">Available Vouchers & Benefits</h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => openVoucherModal()}
                className="text-xs font-semibold text-navy hover:underline"
              >
                + Add
              </button>
              <Link to="/vouchers" className="text-xs font-semibold text-teal-dark hover:underline">
                View all
              </Link>
            </div>
          </div>

          {availableVouchers.length === 0 ? (
            <div className="rh-card p-5 text-xs text-ink-secondary">
              No active vouchers tracked yet. Add free-night certificates, lounge passes, or gift
              vouchers to monitor their deadlines.
            </div>
          ) : (
            <div className="space-y-2.5">
              {availableVouchers.slice(0, 3).map((v) => {
                const days = daysUntil(v.expiryDate);
                return (
                  <Link
                    key={v.id}
                    to="/vouchers"
                    className="rh-card-interactive block p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-teal-dark">
                        {v.issuingProgramme}
                      </span>
                      <UrgencyBadge
                        urgency={days <= 14 ? 'urgent' : days <= 45 ? 'soon' : 'scheduled'}
                        daysRemaining={days}
                      />
                    </div>
                    <div className="text-sm font-semibold text-ink">{v.name}</div>
                    <div className="flex items-center justify-between text-xs text-ink-secondary pt-0.5">
                      <span>
                        {v.remainingUses} of {v.totalUses} use(s) available
                      </span>
                      {v.monetaryValueInr ? (
                        <span className="font-semibold text-navy tabular-nums">
                          {formatInr(v.monetaryValueInr)}{' '}
                          <span className="font-normal text-ink-muted">
                            ({v.isGuaranteedCashValue ? 'Face' : 'Est.'})
                          </span>
                        </span>
                      ) : null}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Upcoming Membership Renewals */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-navy">Upcoming Membership Renewals</h2>
            <Link to="/memberships" className="text-xs font-semibold text-teal-dark hover:underline">
              All memberships
            </Link>
          </div>

          {upcomingRenewals.length === 0 ? (
            <div className="rh-card p-5 text-xs text-ink-secondary">
              No upcoming annual card or tier renewal dates scheduled. Edit any membership to add
              its renewal deadline.
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingRenewals.slice(0, 3).map((s) => {
                const d = daysUntil(s.membership.renewalDate!);
                return (
                  <Link
                    key={s.membership.id}
                    to={`/memberships/${s.membership.id}`}
                    className="rh-card-interactive p-4 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-canvas-subtle flex items-center justify-center text-navy shrink-0">
                        <CategoryIcon category={s.membership.category} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-ink truncate">
                          {s.membership.programmeName}
                        </div>
                        <div className="text-xs text-ink-secondary flex items-center gap-1.5">
                          <CalendarClock className="w-3.5 h-3.5" />
                          <span>
                            {s.membership.tierStatus} • {formatDateHuman(s.membership.renewalDate)}
                          </span>
                        </div>
                      </div>
                    </div>
                    <UrgencyBadge
                      urgency={d <= 14 ? 'urgent' : d <= 45 ? 'soon' : 'scheduled'}
                      daysRemaining={d}
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Recent Reward Activity */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-navy">Recent Reward Activity</h2>
          <Link to="/activity" className="text-xs font-semibold text-teal-dark hover:underline">
            Full ledger
          </Link>
        </div>

        {transactions.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            No points transactions logged yet. Use &ldquo;Log Points&rdquo; to record earned,
            redeemed, or transferred miles.
          </div>
        ) : (
          <div className="rh-card divide-y divide-border overflow-hidden">
            {transactions.slice(0, 5).map((tx) => {
              const mem = membershipLookup.get(tx.membershipId);
              return (
                <Link
                  key={tx.id}
                  to={mem ? `/memberships/${mem.id}` : '/activity'}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-canvas/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink truncate">
                      {tx.relatedActivity || mem?.programmeName || 'Points Transaction'}
                    </div>
                    <div className="text-xs text-ink-secondary mt-0.5">
                      {mem?.programmeName || 'Programme'} • {formatDateHuman(tx.date)} •{' '}
                      <span className="capitalize">{tx.type.replace('_', ' ')}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-bold tabular-nums ${
                        tx.pointsDelta >= 0 ? 'text-teal-dark' : 'text-ink'
                      }`}
                    >
                      {formatSignedPoints(tx.pointsDelta)}
                    </div>
                    <div className="text-[11px] text-ink-muted">{mem?.currencyUnit || 'pts'}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
