import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import { findCatalogProgramme } from '../data/catalog';
import { useRewards } from '../context/RewardsContext';
import { addPointsTransactionWithBatches } from '../db/repository';
import { TransactionType } from '../types/domain';
import { addMonthsIso, todayIso } from '../utils/format';

export function TransactionModal() {
  const {
    db,
    memberships,
    familyMembers,
    transactionModalState,
    closeTransactionModal,
    showToast,
  } = useRewards();

  const activeMemberships = useMemo(
    () => memberships.filter((m) => !m.isArchived),
    [memberships]
  );

  const [membershipId, setMembershipId] = useState('');
  const [type, setType] = useState<TransactionType>('earned');
  const [pointsAmount, setPointsAmount] = useState('');
  const [adjustmentSign, setAdjustmentSign] = useState<'plus' | 'minus'>('plus');
  const [date, setDate] = useState(todayIso());
  const [relatedActivity, setRelatedActivity] = useState('');
  const [earningSource, setEarningSource] = useState('Flight Activity');
  const [contributedByFamilyMemberId, setContributedByFamilyMemberId] = useState('');
  const [trackBatchExpiry, setTrackBatchExpiry] = useState(false);
  const [batchExpiryDate, setBatchExpiryDate] = useState('');
  const [batchLabel, setBatchLabel] = useState('');
  const [partnerDestinationId, setPartnerDestinationId] = useState('');
  const [partnerConvertedPoints, setPartnerConvertedPoints] = useState('');
  const [conversionRatio, setConversionRatio] = useState('1:1');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!transactionModalState.open) return;
    const initialMemId =
      transactionModalState.defaultMembershipId || activeMemberships[0]?.id || '';
    setMembershipId(initialMemId);
    setType('earned');
    setPointsAmount('');
    setAdjustmentSign('plus');
    setDate(todayIso());
    setRelatedActivity('');
    setEarningSource('Flight / Stay / Spend');
    setNotes('');
    setBatchLabel('');
    setPartnerDestinationId('');
    setPartnerConvertedPoints('');
    setConversionRatio('1:1');

    const selectedMem = activeMemberships.find((m) => m.id === initialMemId);
    setContributedByFamilyMemberId(
      selectedMem?.familyMemberId || familyMembers[0]?.id || ''
    );

    if (selectedMem?.expiryRuleType === 'fixed_date') {
      const cat = findCatalogProgramme(selectedMem.programmeId || selectedMem.programmeName);
      setTrackBatchExpiry(true);
      setBatchExpiryDate(
        addMonthsIso(todayIso(), cat?.defaultBatchValidityMonths || 36)
      );
    } else {
      setTrackBatchExpiry(false);
      setBatchExpiryDate('');
    }
  }, [transactionModalState.open, transactionModalState.defaultMembershipId, activeMemberships, familyMembers]);

  const selectedMembership = useMemo(
    () => activeMemberships.find((m) => m.id === membershipId),
    [activeMemberships, membershipId]
  );

  if (!transactionModalState.open) return null;

  const handleMembershipChange = (nextId: string) => {
    setMembershipId(nextId);
    const mem = activeMemberships.find((m) => m.id === nextId);
    if (mem) {
      setContributedByFamilyMemberId(mem.familyMemberId);
      if (mem.expiryRuleType === 'fixed_date') {
        const cat = findCatalogProgramme(mem.programmeId || mem.programmeName);
        setTrackBatchExpiry(true);
        setBatchExpiryDate(addMonthsIso(date || todayIso(), cat?.defaultBatchValidityMonths || 36));
      } else {
        setTrackBatchExpiry(false);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!membershipId) {
      showToast('Please add a membership first.', 'warning');
      return;
    }
    const rawAmt = Math.abs(Math.round(Number(pointsAmount) || 0));
    if (rawAmt <= 0) {
      showToast('Enter a positive points/miles amount.', 'warning');
      return;
    }

    let signedDelta = rawAmt;
    if (type === 'redeemed' || type === 'transferred_out') {
      signedDelta = -rawAmt;
    } else if (type === 'adjustment') {
      signedDelta = adjustmentSign === 'minus' ? -rawAmt : rawAmt;
    }

    await addPointsTransactionWithBatches(db, {
      transaction: {
        membershipId,
        contributedByFamilyMemberId: contributedByFamilyMemberId || undefined,
        date,
        type,
        pointsDelta: signedDelta,
        relatedActivity: relatedActivity.trim() || undefined,
        earningSource: earningSource.trim() || undefined,
        sourceChannel: 'manual',
        linkedTransferMembershipId:
          type === 'transferred_out' && partnerDestinationId
            ? partnerDestinationId
            : undefined,
        conversionRatio: type === 'transferred_out' ? conversionRatio : undefined,
        notes: notes.trim() || undefined,
      },
      batchExpiryDate:
        signedDelta > 0 && trackBatchExpiry && batchExpiryDate ? batchExpiryDate : undefined,
      batchLabel: batchLabel.trim() || relatedActivity.trim() || undefined,
      partnerDestinationMembershipId:
        type === 'transferred_out' && partnerDestinationId ? partnerDestinationId : undefined,
      partnerConvertedPoints:
        type === 'transferred_out' && partnerDestinationId
          ? Math.max(0, Math.round(Number(partnerConvertedPoints) || rawAmt))
          : undefined,
    });

    showToast('Points transaction recorded & balance recalculated');
    closeTransactionModal();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="bg-white w-full sm:max-w-lg max-h-[92dvh] rounded-t-sheet sm:rounded-sheet shadow-elevated flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 id="tx-modal-title" className="text-lg font-bold text-navy">
              Record Points / Miles Activity
            </h2>
            <p className="text-xs text-ink-secondary">
              Balances & FIFO expiry batches update automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={closeTransactionModal}
            className="p-2 rounded-xl text-ink-muted hover:bg-canvas-subtle"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          <div>
            <label htmlFor="tx-membership" className="rh-label">
              Programme Account
            </label>
            <select
              id="tx-membership"
              value={membershipId}
              onChange={(e) => handleMembershipChange(e.target.value)}
              className="rh-input"
            >
              {activeMemberships.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.programmeName} — {m.accountHolderName} ({m.currencyUnit})
                </option>
              ))}
            </select>
          </div>

          {/* Transaction Type Segmented Controls */}
          <div>
            <span className="rh-label">Transaction Type</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                { id: 'earned', label: '+ Earned' },
                { id: 'redeemed', label: '− Redeemed' },
                { id: 'transferred_out', label: '⇄ Transfer' },
                { id: 'adjustment', label: '± Adjust' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setType(opt.id as TransactionType)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-all ${
                    type === opt.id
                      ? 'bg-navy text-white border-navy'
                      : 'bg-white text-ink-secondary border-border hover:bg-canvas-subtle'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-points-amount" className="rh-label">
                Amount ({selectedMembership?.currencyUnit || 'Points'}) *
              </label>
              <div className="flex gap-2">
                {type === 'adjustment' && (
                  <select
                    aria-label="Adjustment sign"
                    value={adjustmentSign}
                    onChange={(e) => setAdjustmentSign(e.target.value as 'plus' | 'minus')}
                    className="rh-input w-20 font-bold"
                  >
                    <option value="plus">+</option>
                    <option value="minus">−</option>
                  </select>
                )}
                <input
                  id="tx-points-amount"
                  type="number"
                  min="1"
                  required
                  value={pointsAmount}
                  onChange={(e) => {
                    setPointsAmount(e.target.value);
                    if (!partnerConvertedPoints) {
                      setPartnerConvertedPoints(e.target.value);
                    }
                  }}
                  placeholder="e.g. 12500"
                  className="rh-input tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tx-date" className="rh-label">
                Transaction Date
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="rh-input"
              />
            </div>
          </div>

          {/* Partner Transfer Destination */}
          {type === 'transferred_out' && (
            <div className="p-3.5 rounded-xl bg-navy-tint/60 border border-navy/15 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-navy">
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span>Credit Destination Loyalty Account (Optional)</span>
              </div>
              <select
                id="tx-partner-dest"
                value={partnerDestinationId}
                onChange={(e) => setPartnerDestinationId(e.target.value)}
                className="rh-input"
              >
                <option value="">External partner (do not credit another vault account)</option>
                {activeMemberships
                  .filter((m) => m.id !== membershipId)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.programmeName} ({m.currencyUnit})
                    </option>
                  ))}
              </select>
              {partnerDestinationId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="tx-converted-pts" className="rh-label">
                      Partner Points Credited
                    </label>
                    <input
                      id="tx-converted-pts"
                      type="number"
                      min="1"
                      value={partnerConvertedPoints}
                      onChange={(e) => setPartnerConvertedPoints(e.target.value)}
                      className="rh-input tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="tx-conversion-ratio" className="rh-label">
                      Conversion Ratio
                    </label>
                    <input
                      id="tx-conversion-ratio"
                      type="text"
                      value={conversionRatio}
                      onChange={(e) => setConversionRatio(e.target.value)}
                      placeholder="e.g. 1:1 or 2:1"
                      className="rh-input"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Individual Points Batch Expiry Support */}
          {(type === 'earned' || (type === 'adjustment' && adjustmentSign === 'plus')) && (
            <div className="p-3.5 rounded-xl bg-canvas border border-border space-y-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  id="tx-track-batch"
                  type="checkbox"
                  checked={trackBatchExpiry}
                  onChange={(e) => setTrackBatchExpiry(e.target.checked)}
                  className="w-4 h-4 rounded text-navy"
                />
                <span className="text-xs font-semibold text-navy">
                  Track separate expiry date for this points batch
                </span>
              </label>
              {trackBatchExpiry && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label htmlFor="tx-batch-expiry" className="rh-label">
                      Batch Expiry Date
                    </label>
                    <input
                      id="tx-batch-expiry"
                      type="date"
                      required={trackBatchExpiry}
                      value={batchExpiryDate}
                      onChange={(e) => setBatchExpiryDate(e.target.value)}
                      className="rh-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="tx-batch-label" className="rh-label">
                      Batch Label
                    </label>
                    <input
                      id="tx-batch-label"
                      type="text"
                      value={batchLabel}
                      onChange={(e) => setBatchLabel(e.target.value)}
                      placeholder="e.g. Q4 Bonus Miles"
                      className="rh-input"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {(type === 'redeemed' || type === 'transferred_out') && (
            <p className="text-xs text-ink-secondary bg-canvas-subtle px-3 py-2 rounded-xl">
              Note: Redeemed points automatically deduct from your earliest-expiring active batch
              (FIFO) first.
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="tx-related" className="rh-label">
                Related Flight, Stay or Purchase
              </label>
              <input
                id="tx-related"
                type="text"
                value={relatedActivity}
                onChange={(e) => setRelatedActivity(e.target.value)}
                placeholder="e.g. Flight EK 501 BOM-DXB"
                className="rh-input"
              />
            </div>

            <div>
              <label htmlFor="tx-source-type" className="rh-label">
                Earning / Redemption Source
              </label>
              <select
                id="tx-source-type"
                value={earningSource}
                onChange={(e) => setEarningSource(e.target.value)}
                className="rh-input"
              >
                <option value="Flight / Stay / Spend">Flight / Stay / Spend</option>
                <option value="Card Spend">Credit Card Spend</option>
                <option value="Partner Transfer">Partner Transfer</option>
                <option value="Promotional Bonus">Promotional Bonus</option>
                <option value="Family Pool Contribution">Family Pool Contribution</option>
                <option value="Award Redemption">Award Redemption</option>
                <option value="Manual Reconciliation">Manual Reconciliation</option>
              </select>
            </div>
          </div>

          {familyMembers.length > 1 && (
            <div>
              <label htmlFor="tx-contributor" className="rh-label">
                Contributed / Used By Family Member
              </label>
              <select
                id="tx-contributor"
                value={contributedByFamilyMemberId}
                onChange={(e) => setContributedByFamilyMemberId(e.target.value)}
                className="rh-input"
              >
                {familyMembers.map((fm) => (
                  <option key={fm.id} value={fm.id}>
                    {fm.fullName} ({fm.relationship})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="tx-notes" className="rh-label">
              Notes
            </label>
            <input
              id="tx-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional reference or fare class note"
              className="rh-input"
            />
          </div>

          <div className="pt-2 border-t border-border flex justify-end gap-2">
            <button type="button" onClick={closeTransactionModal} className="rh-btn-secondary">
              Cancel
            </button>
            <button id="tx-submit-save" type="submit" className="rh-btn-primary">
              Record Transaction
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
