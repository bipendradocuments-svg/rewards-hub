import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight,
  Copy,
  Plus,
  Search,
  Ticket,
  TrendingUp,
  Users,
} from 'lucide-react';
import { CATEGORY_METADATA } from '../data/catalog';
import { CategoryIcon, CategoryPill } from '../components/CategoryBadge';
import { useRewards } from '../context/RewardsContext';
import {
  daysUntil,
  formatDateHuman,
  formatInr,
  formatPoints,
  maskMembershipNumber,
} from '../utils/format';

type GroupFilter = 'all' | 'airlines' | 'hotels' | 'cards' | 'other' | 'archived';

export function MembershipsPage() {
  const {
    membershipSummaries,
    familyMembers,
    preferences,
    openMembershipModal,
    showToast,
  } = useRewards();

  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [familyScope, setFamilyScope] = useState<string>('all'); // 'all' | 'individual' | 'pooled' | familyMemberId
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return membershipSummaries.filter((item) => {
      const m = item.membership;
      if (groupFilter === 'archived') {
        if (!m.isArchived) return false;
      } else {
        if (m.isArchived) return false;
        if (groupFilter !== 'all') {
          const catGroup = CATEGORY_METADATA[m.category]?.group || 'other';
          if (catGroup !== groupFilter) return false;
        }
      }

      if (familyScope === 'individual' && m.isFamilyPooled) return false;
      if (familyScope === 'pooled' && !m.isFamilyPooled) return false;
      if (
        familyScope !== 'all' &&
        familyScope !== 'individual' &&
        familyScope !== 'pooled' &&
        m.familyMemberId !== familyScope
      ) {
        return false;
      }

      if (q) {
        const hay = `${m.programmeName} ${m.tierStatus} ${m.accountHolderName} ${m.membershipNumber} ${
          m.customCategoryLabel || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [membershipSummaries, groupFilter, familyScope, searchQuery]);

  const copyNumber = async (e: React.MouseEvent, num: string, name: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(num);
      showToast(`Copied ${name} membership number`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">Memberships</h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Airlines, hotels, credit cards, lounge passes, and custom loyalty accounts.
          </p>
        </div>
        <button
          id="memberships-add-btn"
          type="button"
          onClick={() => openMembershipModal()}
          className="rh-btn-primary text-xs py-2.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Membership</span>
        </button>
      </div>

      {/* Sub-navigation bar to Vouchers, Valuation, and Family Pools */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <Link to="/vouchers" className="rh-btn-secondary py-1.5 px-3 text-xs shrink-0">
          <Ticket className="w-3.5 h-3.5 text-teal" />
          <span>Vouchers & Benefits</span>
        </Link>
        <Link to="/valuation" className="rh-btn-secondary py-1.5 px-3 text-xs shrink-0">
          <TrendingUp className="w-3.5 h-3.5 text-navy" />
          <span>Points Valuation</span>
        </Link>
        <Link to="/family" className="rh-btn-secondary py-1.5 px-3 text-xs shrink-0">
          <Users className="w-3.5 h-3.5 text-ink-secondary" />
          <span>Family Profiles & Pools</span>
        </Link>
      </div>

      {/* Search & Family Scope Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="memberships-search-input"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search programme, tier, holder, or number..."
            className="rh-input pl-10"
          />
        </div>
        <div>
          <select
            id="memberships-family-filter"
            aria-label="Filter by family member or pooling"
            value={familyScope}
            onChange={(e) => setFamilyScope(e.target.value)}
            className="rh-input"
          >
            <option value="all">All Holders & Pools</option>
            <option value="individual">Individual Accounts Only</option>
            <option value="pooled">Family-Pooled Accounts Only</option>
            {familyMembers.map((fm) => (
              <option key={fm.id} value={fm.id}>
                {fm.fullName} ({fm.relationship})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'all', label: 'All Active' },
            { id: 'airlines', label: 'Airlines' },
            { id: 'hotels', label: 'Hotels' },
            { id: 'cards', label: 'Cards & Banking' },
            { id: 'other', label: 'Lounges & Other' },
            { id: 'archived', label: 'Archived' },
          ] as { id: GroupFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setGroupFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 transition-colors ${
              groupFilter === tab.id
                ? 'bg-navy text-white'
                : 'bg-white border border-border text-ink-secondary hover:bg-canvas-subtle'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Membership Cards */}
      {filtered.length === 0 ? (
        <div className="rh-card p-8 text-center space-y-3">
          <div className="text-base font-bold text-navy">No matching memberships</div>
          <p className="text-xs text-ink-secondary max-w-md mx-auto">
            Add an airline, hotel, credit card, or custom loyalty membership to start tracking
            balances, points expiry batches, and renewal reminders.
          </p>
          <button
            type="button"
            onClick={() => openMembershipModal()}
            className="rh-btn-primary text-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Membership</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((summary) => {
            const { membership: m, currentBalance, estimatedValueInr, expiringWithin90dPoints, nextExpiryDate } = summary;
            const expiryDays = nextExpiryDate ? daysUntil(nextExpiryDate) : undefined;

            return (
              <Link
                key={m.id}
                to={`/memberships/${m.id}`}
                className="rh-card-interactive p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-navy text-teal-light flex items-center justify-center shrink-0">
                        <CategoryIcon category={m.category} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-navy truncate">
                          {m.programmeName}
                        </h2>
                        <div className="text-xs text-ink-secondary truncate">
                          {m.accountHolderName} •{' '}
                          <span className="font-semibold text-navy">{m.tierStatus}</span>
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-ink-muted shrink-0 mt-1" />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <CategoryPill category={m.category} customLabel={m.customCategoryLabel} />
                    {m.isFamilyPooled && (
                      <span className="rh-badge bg-teal-tint text-teal-dark">
                        Family Pool
                      </span>
                    )}
                    {expiringWithin90dPoints > 0 && (
                      <span className="rh-badge bg-amber-tint text-amber-dark tabular-nums">
                        {formatPoints(expiringWithin90dPoints)} expiring soon
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex items-end justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      Balance
                    </div>
                    <div className="text-2xl font-bold text-navy tabular-nums leading-tight">
                      {formatPoints(currentBalance)}
                      <span className="text-xs font-medium text-ink-secondary ml-1.5">
                        {m.currencyUnit}
                      </span>
                    </div>
                    {estimatedValueInr > 0 && (
                      <div className="text-xs text-ink-secondary tabular-nums mt-0.5">
                        ~{formatInr(estimatedValueInr)} est. value
                      </div>
                    )}
                  </div>

                  <div className="text-right space-y-1">
                    <button
                      type="button"
                      onClick={(e) => copyNumber(e, m.membershipNumber, m.programmeName)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-canvas-subtle hover:bg-border text-[11px] font-mono text-ink-secondary"
                      title="Copy membership number"
                    >
                      <span>
                        {maskMembershipNumber(
                          m.membershipNumber,
                          preferences.maskSensitiveNumbers
                        )}
                      </span>
                      <Copy className="w-3 h-3" />
                    </button>
                    {nextExpiryDate && expiryDays !== undefined && (
                      <div
                        className={`text-[11px] font-medium ${
                          expiryDays <= 30 ? 'text-crimson font-semibold' : 'text-ink-muted'
                        }`}
                      >
                        Next deadline: {formatDateHuman(nextExpiryDate)}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
