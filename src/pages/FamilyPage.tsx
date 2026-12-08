import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Ticket, Trash2, Users } from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import { recordAudit, saveFamilyMember } from '../db/repository';
import { FamilyMember } from '../types/domain';
import {
  daysUntil,
  formatDateHuman,
  formatInr,
  formatPoints,
  formatSignedPoints,
} from '../utils/format';

const AVATAR_COLORS = ['#0F1E36', '#0D9488', '#D97706', '#2563EB', '#4F46E5'];

export function FamilyPage() {
  const {
    db,
    familyMembers,
    membershipSummaries,
    transactions,
    vouchers,
    portfolioValuation,
    showToast,
  } = useRewards();

  const [showAddMember, setShowAddMember] = useState(false);
  const [fullName, setFullName] = useState('');
  const [relationship, setRelationship] = useState<FamilyMember['relationship']>('spouse');
  const [email, setEmail] = useState('');

  const individualSummaries = useMemo(
    () =>
      membershipSummaries.filter(
        (s) => !s.membership.isArchived && !s.membership.isFamilyPooled
      ),
    [membershipSummaries]
  );

  const pooledSummaries = useMemo(
    () =>
      membershipSummaries.filter(
        (s) => !s.membership.isArchived && s.membership.isFamilyPooled
      ),
    [membershipSummaries]
  );

  const sharedVouchers = useMemo(
    () =>
      vouchers.filter(
        (v) => v.isSharedFamily && v.status !== 'redeemed' && daysUntil(v.expiryDate) >= 0
      ),
    [vouchers]
  );

  const contributionHistory = useMemo(() => {
    const pooledIds = new Set(pooledSummaries.map((p) => p.membership.id));
    return transactions.filter(
      (tx) => pooledIds.has(tx.membershipId) || Boolean(tx.contributedByFamilyMemberId)
    );
  }, [transactions, pooledSummaries]);

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    await saveFamilyMember(db, {
      fullName: fullName.trim(),
      relationship,
      email: email.trim() || undefined,
      avatarColor: AVATAR_COLORS[familyMembers.length % AVATAR_COLORS.length],
      isPrimary: false,
    });
    setFullName('');
    setEmail('');
    setShowAddMember(false);
    showToast(`Added family profile for ${fullName}`);
  };

  const handleDeleteMember = async (member: FamilyMember) => {
    if (member.isPrimary) {
      showToast('Primary account holder profile cannot be removed.', 'warning');
      return;
    }
    await db.familyMembers.delete(member.id);
    await recordAudit(db, 'FAMILY_MEMBER_REMOVED', 'family', `Removed ${member.fullName}`, member.id);
    showToast(`Removed ${member.fullName}`, 'info');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Family Memberships & Pools
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Manage household profiles while keeping individual and officially pooled balances
            strictly separate.
          </p>
        </div>

        <button
          id="family-add-member-btn"
          type="button"
          onClick={() => setShowAddMember((v) => !v)}
          className="rh-btn-primary text-xs py-2.5"
        >
          <Plus className="w-4 h-4" />
          <span>Add Family Profile</span>
        </button>
      </div>

      {showAddMember && (
        <form onSubmit={handleAddMember} className="rh-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-navy">New Family Member Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name (e.g. Meera Sharma)"
              className="rh-input"
            />
            <select
              value={relationship}
              onChange={(e) =>
                setRelationship(e.target.value as FamilyMember['relationship'])
              }
              className="rh-input"
            >
              <option value="spouse">Spouse / Partner</option>
              <option value="child">Child</option>
              <option value="parent">Parent</option>
              <option value="sibling">Sibling</option>
              <option value="other">Other Household Member</option>
            </select>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (optional)"
              className="rh-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddMember(false)}
              className="rh-btn-secondary text-xs py-1.5"
            >
              Cancel
            </button>
            <button type="submit" className="rh-btn-primary text-xs py-1.5">
              Save Profile
            </button>
          </div>
        </form>
      )}

      {/* Separated Individual vs Family-Pooled Summary */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rh-card p-5 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Individual Memberships (Separate)
          </div>
          <div className="text-2xl font-bold text-navy tabular-nums">
            {formatInr(portfolioValuation.individualLoyaltyValueInr)}
          </div>
          <div className="text-xs text-ink-secondary">
            Across {individualSummaries.length} non-pooled individual account(s)
          </div>
        </div>

        <div className="rh-card p-5 space-y-1 border-teal/30">
          <div className="text-xs font-semibold uppercase tracking-wider text-teal-dark">
            Officially Pooled Family Balances
          </div>
          <div className="text-2xl font-bold text-teal-dark tabular-nums">
            {formatInr(portfolioValuation.familyPooledLoyaltyValueInr)}
          </div>
          <div className="text-xs text-ink-secondary">
            Across {pooledSummaries.length} household/family pool programme(s)
          </div>
        </div>
      </section>

      {/* Family Profiles Grid */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-navy">Household Profiles</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {familyMembers.map((fm) => {
            const ownAccounts = individualSummaries.filter(
              (s) => s.membership.familyMemberId === fm.id
            );
            const ownEstVal = ownAccounts.reduce((acc, s) => acc + s.estimatedValueInr, 0);

            return (
              <div key={fm.id} className="rh-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-full text-white font-bold text-sm flex items-center justify-center shrink-0"
                      style={{ backgroundColor: fm.avatarColor }}
                    >
                      {fm.fullName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-navy">{fm.fullName}</div>
                      <div className="text-xs text-ink-secondary capitalize">
                        {fm.relationship} {fm.isPrimary ? '• Primary Vault Owner' : ''}
                      </div>
                    </div>
                  </div>
                  {!fm.isPrimary && (
                    <button
                      type="button"
                      onClick={() => handleDeleteMember(fm)}
                      className="p-2 rounded-xl text-crimson hover:bg-crimson-tint"
                      aria-label={`Remove ${fm.fullName}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="pt-2 border-t border-border flex items-center justify-between text-xs">
                  <span className="text-ink-secondary">
                    {ownAccounts.length} individual membership(s)
                  </span>
                  <span className="font-bold text-navy tabular-nums">
                    ~{formatInr(ownEstVal)} individual est.
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Officially Pooled Programmes */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-teal-dark" />
          <h2 className="text-base font-bold text-navy">Officially Pooled Programmes</h2>
        </div>

        {pooledSummaries.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            No family-pooled memberships marked yet. Enable &ldquo;Officially Family-Pooled
            Account&rdquo; when adding programmes like Emirates My Family, British Airways Household
            Account, Qatar Family Programme, or Hilton Points Pooling.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pooledSummaries.map((s) => (
              <Link
                key={s.membership.id}
                to={`/memberships/${s.membership.id}`}
                className="rh-card-interactive p-4 space-y-1.5"
              >
                <div className="text-xs font-semibold text-teal-dark">
                  {s.membership.poolGroupName || 'Household Pool'}
                </div>
                <div className="text-sm font-bold text-navy">{s.membership.programmeName}</div>
                <div className="text-lg font-bold text-navy tabular-nums">
                  {formatPoints(s.currentBalance)}{' '}
                  <span className="text-xs font-normal text-ink-secondary">
                    {s.membership.currencyUnit}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Shared Vouchers */}
      {sharedVouchers.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-navy" />
            <h2 className="text-base font-bold text-navy">Shared Family Vouchers & Perks</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sharedVouchers.map((v) => (
              <Link
                key={v.id}
                to="/vouchers"
                className="rh-card-interactive p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-bold text-navy">{v.name}</div>
                  <div className="text-xs text-ink-secondary">
                    {v.issuingProgramme} • Expires {formatDateHuman(v.expiryDate)}
                  </div>
                </div>
                <span className="rh-badge bg-teal-tint text-teal-dark tabular-nums">
                  {v.remainingUses}/{v.totalUses} left
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Family Points Contribution History */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-navy">Points Contribution History</h2>
        {contributionHistory.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            Points transactions tagged with contributing family members appear here.
          </div>
        ) : (
          <div className="rh-card divide-y divide-border overflow-hidden">
            {contributionHistory.slice(0, 10).map((tx) => {
              const contributor = familyMembers.find(
                (f) => f.id === tx.contributedByFamilyMemberId
              );
              const mem = membershipSummaries.find(
                (s) => s.membership.id === tx.membershipId
              )?.membership;

              return (
                <div key={tx.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-navy">
                      {contributor?.fullName || mem?.accountHolderName || 'Member'} →{' '}
                      {mem?.programmeName || 'Programme'}
                    </div>
                    <div className="text-ink-secondary mt-0.5">
                      {tx.relatedActivity || tx.earningSource} • {formatDateHuman(tx.date)}
                    </div>
                  </div>
                  <div
                    className={`text-sm font-bold tabular-nums ${
                      tx.pointsDelta >= 0 ? 'text-teal-dark' : 'text-ink'
                    }`}
                  >
                    {formatSignedPoints(tx.pointsDelta)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
