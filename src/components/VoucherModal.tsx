import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import { saveVoucherOrBenefit } from '../db/repository';
import { VoucherBenefitCategory } from '../types/domain';
import { addMonthsIso, todayIso } from '../utils/format';

export const VOUCHER_CATEGORY_LABELS: Record<VoucherBenefitCategory, string> = {
  free_night: 'Complimentary Hotel Night Certificate',
  flight_voucher: 'Flight Voucher / Travel Credit',
  hotel_voucher: 'Hotel Stay / Dining Credit Voucher',
  lounge_pass: 'Airport Lounge Visit Pass',
  room_upgrade: 'Room / Suite Upgrade Award',
  flight_upgrade: 'Cabin / Flight Upgrade Certificate',
  priority_boarding: 'Priority Boarding / Fast-Track Benefit',
  complimentary_baggage: 'Complimentary Extra Baggage Benefit',
  dining_discount: 'Dining Discount / Coupon',
  gift_voucher: 'Gift Card / Cash E-Voucher',
  other: 'Other Membership Benefit',
};

export function VoucherModal() {
  const {
    db,
    memberships,
    familyMembers,
    voucherModalState,
    closeVoucherModal,
    showToast,
  } = useRewards();

  const editing = voucherModalState.editing;

  const [recordKind, setRecordKind] = useState<'voucher' | 'benefit'>('voucher');
  const [category, setCategory] = useState<VoucherBenefitCategory>('free_night');
  const [name, setName] = useState('');
  const [membershipId, setMembershipId] = useState('');
  const [issuingProgramme, setIssuingProgramme] = useState('');
  const [code, setCode] = useState('');
  const [monetaryValueInr, setMonetaryValueInr] = useState('');
  const [isGuaranteedCashValue, setIsGuaranteedCashValue] = useState(false);
  const [issueDate, setIssueDate] = useState(todayIso());
  const [expiryDate, setExpiryDate] = useState(addMonthsIso(todayIso(), 6));
  const [totalUses, setTotalUses] = useState('1');
  const [remainingUses, setRemainingUses] = useState('1');
  const [isSharedFamily, setIsSharedFamily] = useState(false);
  const [conditions, setConditions] = useState('');

  useEffect(() => {
    if (!voucherModalState.open) return;

    if (editing) {
      setRecordKind(editing.recordKind);
      setCategory(editing.category);
      setName(editing.name);
      setMembershipId(editing.membershipId || '');
      setIssuingProgramme(editing.issuingProgramme);
      setCode(editing.code || '');
      setMonetaryValueInr(editing.monetaryValueInr ? String(editing.monetaryValueInr) : '');
      setIsGuaranteedCashValue(editing.isGuaranteedCashValue);
      setIssueDate(editing.issueDate || todayIso());
      setExpiryDate(editing.expiryDate);
      setTotalUses(String(editing.totalUses));
      setRemainingUses(String(editing.remainingUses));
      setIsSharedFamily(editing.isSharedFamily);
      setConditions(editing.conditions || '');
    } else {
      const defaultMem = memberships.find(
        (m) => m.id === voucherModalState.defaultMembershipId
      ) || memberships[0];
      setRecordKind('voucher');
      setCategory('free_night');
      setName('');
      setMembershipId(defaultMem?.id || '');
      setIssuingProgramme(defaultMem?.programmeName || '');
      setCode('');
      setMonetaryValueInr('');
      setIsGuaranteedCashValue(false);
      setIssueDate(todayIso());
      setExpiryDate(addMonthsIso(todayIso(), 6));
      setTotalUses('1');
      setRemainingUses('1');
      setIsSharedFamily(false);
      setConditions('');
    }
  }, [voucherModalState.open, editing, voucherModalState.defaultMembershipId, memberships]);

  if (!voucherModalState.open) return null;

  const handleMembershipSelect = (memId: string) => {
    setMembershipId(memId);
    const found = memberships.find((m) => m.id === memId);
    if (found) setIssuingProgramme(found.programmeName);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !issuingProgramme.trim()) {
      showToast('Please provide a voucher/benefit name and issuing programme.', 'warning');
      return;
    }

    const total = Math.max(1, Math.round(Number(totalUses) || 1));
    const rem = Math.min(total, Math.max(0, Math.round(Number(remainingUses) ?? total)));

    await saveVoucherOrBenefit(db, {
      id: editing?.id,
      membershipId: membershipId || undefined,
      familyMemberId: familyMembers[0]?.id,
      isSharedFamily,
      recordKind,
      category,
      name: name.trim(),
      issuingProgramme: issuingProgramme.trim(),
      code: code.trim() || undefined,
      monetaryValueInr: monetaryValueInr ? Math.max(0, Number(monetaryValueInr)) : undefined,
      isGuaranteedCashValue,
      issueDate: issueDate || undefined,
      expiryDate,
      conditions: conditions.trim() || undefined,
      status: rem === 0 ? 'redeemed' : rem < total ? 'partially_used' : 'available',
      totalUses: total,
      remainingUses: rem,
      source: editing?.source || 'manual',
    });

    showToast(editing ? `Updated ${name}` : `Added ${name}`);
    closeVoucherModal();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voucher-modal-title"
    >
      <div className="bg-white w-full sm:max-w-lg max-h-[92dvh] rounded-t-sheet sm:rounded-sheet shadow-elevated flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 id="voucher-modal-title" className="text-lg font-bold text-navy">
              {editing ? 'Edit Voucher / Benefit' : 'Add Voucher or Benefit'}
            </h2>
            <p className="text-xs text-ink-secondary">
              Track certificates, upgrades, lounge visits, and expiry reminders.
            </p>
          </div>
          <button
            type="button"
            onClick={closeVoucherModal}
            className="p-2 rounded-xl text-ink-muted hover:bg-canvas-subtle"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['voucher', 'benefit'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setRecordKind(kind)}
                className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all ${
                  recordKind === kind
                    ? 'bg-navy text-white border-navy'
                    : 'bg-white border-border text-ink-secondary'
                }`}
              >
                {kind === 'voucher' ? 'Certificate / E-Voucher' : 'Recurring Tier Benefit'}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="vch-category" className="rh-label">
              Benefit Type
            </label>
            <select
              id="vch-category"
              value={category}
              onChange={(e) => {
                const nextCat = e.target.value as VoucherBenefitCategory;
                setCategory(nextCat);
                if (nextCat === 'gift_voucher') setIsGuaranteedCashValue(true);
              }}
              className="rh-input"
            >
              {Object.entries(VOUCHER_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="vch-name" className="rh-label">
              Voucher / Benefit Name *
            </label>
            <input
              id="vch-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Marriott Annual Free Night (Up to 40k pts)"
              className="rh-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="vch-linked-mem" className="rh-label">
                Linked Membership (Optional)
              </label>
              <select
                id="vch-linked-mem"
                value={membershipId}
                onChange={(e) => handleMembershipSelect(e.target.value)}
                className="rh-input"
              >
                <option value="">Standalone / Unlinked</option>
                {memberships.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.programmeName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="vch-issuer" className="rh-label">
                Issuing Programme *
              </label>
              <input
                id="vch-issuer"
                type="text"
                required
                value={issuingProgramme}
                onChange={(e) => setIssuingProgramme(e.target.value)}
                placeholder="e.g. Marriott Bonvoy"
                className="rh-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="vch-issue-date" className="rh-label">
                Issue Date
              </label>
              <input
                id="vch-issue-date"
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="rh-input"
              />
            </div>

            <div>
              <label htmlFor="vch-expiry-date" className="rh-label">
                Expiry Date *
              </label>
              <input
                id="vch-expiry-date"
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="rh-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="vch-total-uses" className="rh-label">
                Total Uses
              </label>
              <input
                id="vch-total-uses"
                type="number"
                min="1"
                value={totalUses}
                onChange={(e) => {
                  setTotalUses(e.target.value);
                  if (!editing) setRemainingUses(e.target.value);
                }}
                className="rh-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="vch-rem-uses" className="rh-label">
                Remaining
              </label>
              <input
                id="vch-rem-uses"
                type="number"
                min="0"
                value={remainingUses}
                onChange={(e) => setRemainingUses(e.target.value)}
                className="rh-input tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="vch-value" className="rh-label">
                Value (₹ INR)
              </label>
              <input
                id="vch-value"
                type="number"
                min="0"
                value={monetaryValueInr}
                onChange={(e) => setMonetaryValueInr(e.target.value)}
                placeholder="10000"
                className="rh-input tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-2 p-3 rounded-xl bg-canvas border border-border">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="vch-guaranteed"
                type="checkbox"
                checked={isGuaranteedCashValue}
                onChange={(e) => setIsGuaranteedCashValue(e.target.checked)}
                className="w-4 h-4 rounded text-teal"
              />
              <span className="text-xs font-semibold text-ink">
                Guaranteed face/cash value (leave unchecked if value is an estimated perk valuation)
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="vch-shared-family"
                type="checkbox"
                checked={isSharedFamily}
                onChange={(e) => setIsSharedFamily(e.target.checked)}
                className="w-4 h-4 rounded text-navy"
              />
              <span className="text-xs font-semibold text-ink">
                Transferable / Shared across Family Profiles
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="vch-code" className="rh-label">
                Voucher / Certificate Code
              </label>
              <input
                id="vch-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Optional reference code"
                className="rh-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="vch-conditions" className="rh-label">
                Redemption Conditions
              </label>
              <input
                id="vch-conditions"
                type="text"
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
                placeholder="e.g. Up to 40k pts, must stay by expiry"
                className="rh-input"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-border flex justify-end gap-2">
            <button type="button" onClick={closeVoucherModal} className="rh-btn-secondary">
              Cancel
            </button>
            <button id="vch-submit-save" type="submit" className="rh-btn-primary">
              {editing ? 'Save Changes' : 'Save Voucher'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
