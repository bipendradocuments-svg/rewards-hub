import React, { useEffect, useMemo, useState } from 'react';
import { Paperclip, Trash2, X } from 'lucide-react';
import { CATEGORY_METADATA, PROGRAMME_CATALOG } from '../data/catalog';
import { useRewards } from '../context/RewardsContext';
import { saveMembership } from '../db/repository';
import {
  ExpiryRuleType,
  MembershipAttachment,
  MembershipCategory,
} from '../types/domain';
import { addMonthsIso, createId, todayIso } from '../utils/format';

export function MembershipModal() {
  const {
    db,
    familyMembers,
    membershipModalState,
    closeMembershipModal,
    showToast,
  } = useRewards();

  const editing = membershipModalState.editing;

  const [selectedCatalogId, setSelectedCatalogId] = useState<string>('custom');
  const [programmeName, setProgrammeName] = useState('');
  const [category, setCategory] = useState<MembershipCategory>('airlines');
  const [customCategoryLabel, setCustomCategoryLabel] = useState('');
  const [membershipNumber, setMembershipNumber] = useState('');
  const [familyMemberId, setFamilyMemberId] = useState('');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [tierStatus, setTierStatus] = useState('Member');
  const [currencyUnit, setCurrencyUnit] = useState('Points');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [initialBatchExpiryDate, setInitialBatchExpiryDate] = useState('');
  const [earningRules, setEarningRules] = useState('');
  const [joiningDate, setJoiningDate] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [statusExpiryDate, setStatusExpiryDate] = useState('');
  const [expiryRuleType, setExpiryRuleType] = useState<ExpiryRuleType>('inactivity_months');
  const [inactivityMonths, setInactivityMonths] = useState('24');
  const [officialWebsite, setOfficialWebsite] = useState('');
  const [estimatedInrPerUnit, setEstimatedInrPerUnit] = useState('0.50');
  const [isFamilyPooled, setIsFamilyPooled] = useState(false);
  const [poolGroupName, setPoolGroupName] = useState('');
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<MembershipAttachment[]>([]);

  useEffect(() => {
    if (!membershipModalState.open) return;

    const primaryMember = familyMembers.find((f) => f.isPrimary) || familyMembers[0];

    if (editing) {
      setSelectedCatalogId(editing.programmeId || 'custom');
      setProgrammeName(editing.programmeName);
      setCategory(editing.category);
      setCustomCategoryLabel(editing.customCategoryLabel || '');
      setMembershipNumber(editing.membershipNumber);
      setFamilyMemberId(editing.familyMemberId || primaryMember?.id || '');
      setAccountHolderName(editing.accountHolderName);
      setTierStatus(editing.tierStatus);
      setCurrencyUnit(editing.currencyUnit);
      setOpeningBalance(String(editing.openingBalance));
      setInitialBatchExpiryDate('');
      setEarningRules(editing.earningRules || '');
      setJoiningDate(editing.joiningDate || '');
      setRenewalDate(editing.renewalDate || '');
      setStatusExpiryDate(editing.statusExpiryDate || '');
      setExpiryRuleType(editing.expiryRuleType);
      setInactivityMonths(String(editing.inactivityMonths || 24));
      setOfficialWebsite(editing.officialWebsite || '');
      setEstimatedInrPerUnit(String(editing.estimatedInrPerUnit ?? 0.5));
      setIsFamilyPooled(editing.isFamilyPooled);
      setPoolGroupName(editing.poolGroupName || '');
      setNotes(editing.notes || '');
      setAttachments(editing.attachments || []);
    } else {
      const defaultCat = PROGRAMME_CATALOG[0];
      setSelectedCatalogId(defaultCat.id);
      setProgrammeName(defaultCat.name);
      setCategory(defaultCat.category);
      setCustomCategoryLabel('');
      setMembershipNumber('');
      setFamilyMemberId(primaryMember?.id || '');
      setAccountHolderName(primaryMember?.fullName || 'Primary Member');
      setTierStatus(defaultCat.tiers[0] || 'Member');
      setCurrencyUnit(defaultCat.currencyUnit);
      setOpeningBalance('0');
      setInitialBatchExpiryDate(
        defaultCat.defaultBatchValidityMonths
          ? addMonthsIso(todayIso(), defaultCat.defaultBatchValidityMonths)
          : ''
      );
      setEarningRules(defaultCat.defaultEarningRules);
      setJoiningDate(todayIso());
      setRenewalDate('');
      setStatusExpiryDate('');
      setExpiryRuleType(defaultCat.defaultExpiryRuleType);
      setInactivityMonths(String(defaultCat.defaultInactivityMonths || 24));
      setOfficialWebsite(defaultCat.officialWebsite);
      setEstimatedInrPerUnit(String(defaultCat.defaultInrPerUnit));
      setIsFamilyPooled(false);
      setPoolGroupName('');
      setNotes('');
      setAttachments([]);
    }
  }, [membershipModalState.open, editing, familyMembers]);

  const activeCatalogItem = useMemo(
    () => PROGRAMME_CATALOG.find((c) => c.id === selectedCatalogId),
    [selectedCatalogId]
  );

  if (!membershipModalState.open) return null;

  const handleCatalogSelect = (catalogId: string) => {
    setSelectedCatalogId(catalogId);
    if (catalogId === 'custom') {
      setProgrammeName('');
      setTierStatus('Member');
      setOfficialWebsite('');
      return;
    }
    const found = PROGRAMME_CATALOG.find((c) => c.id === catalogId);
    if (!found) return;
    setProgrammeName(found.name);
    setCategory(found.category);
    setCurrencyUnit(found.currencyUnit);
    setTierStatus(found.tiers[0] || 'Member');
    setEarningRules(found.defaultEarningRules);
    setExpiryRuleType(found.defaultExpiryRuleType);
    setInactivityMonths(String(found.defaultInactivityMonths || 24));
    setOfficialWebsite(found.officialWebsite);
    setEstimatedInrPerUnit(String(found.defaultInrPerUnit));
    if (found.defaultBatchValidityMonths) {
      setInitialBatchExpiryDate(addMonthsIso(todayIso(), found.defaultBatchValidityMonths));
    } else {
      setInitialBatchExpiryDate('');
    }
  };

  const handleFamilyMemberChange = (memberId: string) => {
    setFamilyMemberId(memberId);
    const member = familyMembers.find((f) => f.id === memberId);
    if (member && !editing) {
      setAccountHolderName(member.fullName);
    }
  };

  const handleAttachmentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      showToast('Attachment exceeds 1.5 MB local storage limit per card.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const next: MembershipAttachment = {
        id: createId('att'),
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        uploadedAt: new Date().toISOString(),
      };
      setAttachments((prev) => [...prev, next]);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programmeName.trim()) {
      showToast('Please enter a programme name.', 'warning');
      return;
    }

    await saveMembership(
      db,
      {
        id: editing?.id,
        programmeId: selectedCatalogId !== 'custom' ? selectedCatalogId : undefined,
        programmeName: programmeName.trim(),
        category,
        customCategoryLabel:
          category === 'custom' ? customCategoryLabel.trim() || 'Custom' : undefined,
        membershipNumber: membershipNumber.trim() || 'Not specified',
        accountHolderName: accountHolderName.trim() || 'Primary Member',
        familyMemberId: familyMemberId || familyMembers[0]?.id || 'fam_primary',
        tierStatus: tierStatus.trim() || 'Member',
        currencyUnit: currencyUnit.trim() || 'Points',
        openingBalance: Math.max(0, Math.round(Number(openingBalance) || 0)),
        earningRules: earningRules.trim(),
        joiningDate: joiningDate || undefined,
        renewalDate: renewalDate || undefined,
        statusExpiryDate: statusExpiryDate || undefined,
        expiryRuleType,
        inactivityMonths:
          expiryRuleType === 'inactivity_months'
            ? Math.max(1, Math.round(Number(inactivityMonths) || 24))
            : undefined,
        officialWebsite: officialWebsite.trim() || undefined,
        isFamilyPooled,
        poolGroupName: isFamilyPooled ? poolGroupName.trim() || 'Family Pool' : undefined,
        estimatedInrPerUnit: Math.max(0, Number(estimatedInrPerUnit) || 0),
        isArchived: editing?.isArchived ?? false,
        source: editing?.source ?? 'manual',
        notes: notes.trim() || undefined,
        attachments,
      },
      !editing && initialBatchExpiryDate ? initialBatchExpiryDate : undefined
    );

    showToast(editing ? `Updated ${programmeName}` : `Added ${programmeName} to vault`);
    closeMembershipModal();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="membership-modal-title"
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[92dvh] rounded-t-sheet sm:rounded-sheet shadow-elevated flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h2 id="membership-modal-title" className="text-lg font-bold text-navy">
              {editing ? 'Edit Membership' : 'Add Loyalty Membership'}
            </h2>
            <p className="text-xs text-ink-secondary">
              Select a supported airline, hotel, card, or create a custom programme.
            </p>
          </div>
          <button
            type="button"
            onClick={closeMembershipModal}
            className="p-2 rounded-xl text-ink-muted hover:bg-canvas-subtle hover:text-ink"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1">
          {!editing && (
            <div>
              <label htmlFor="mem-catalog-select" className="rh-label">
                Quick-Fill from Programme Directory
              </label>
              <select
                id="mem-catalog-select"
                value={selectedCatalogId}
                onChange={(e) => handleCatalogSelect(e.target.value)}
                className="rh-input"
              >
                <optgroup label="Airlines">
                  {PROGRAMME_CATALOG.filter((c) => c.category === 'airlines').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Hotels">
                  {PROGRAMME_CATALOG.filter((c) => c.category === 'hotels').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Credit Cards & Banking">
                  {PROGRAMME_CATALOG.filter((c) => c.category === 'cards').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Lounges, Insurance & Dining">
                  {PROGRAMME_CATALOG.filter(
                    (c) => !['airlines', 'hotels', 'cards'].includes(c.category)
                  ).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Custom">
                  <option value="custom">+ Custom Programme or Category</option>
                </optgroup>
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mem-programme-name" className="rh-label">
                Programme Name *
              </label>
              <input
                id="mem-programme-name"
                type="text"
                required
                value={programmeName}
                onChange={(e) => setProgrammeName(e.target.value)}
                placeholder="e.g. Qatar Airways Privilege Club"
                className="rh-input"
              />
            </div>

            <div>
              <label htmlFor="mem-category" className="rh-label">
                Category
              </label>
              <select
                id="mem-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as MembershipCategory)}
                className="rh-input"
              >
                {Object.entries(CATEGORY_METADATA).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {category === 'custom' && (
            <div>
              <label htmlFor="mem-custom-category" className="rh-label">
                Custom Category Name
              </label>
              <input
                id="mem-custom-category"
                type="text"
                value={customCategoryLabel}
                onChange={(e) => setCustomCategoryLabel(e.target.value)}
                placeholder="e.g. Cruise Loyalty, Spa Club, Co-Working"
                className="rh-input"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mem-number" className="rh-label">
                Membership / Account Number
              </label>
              <input
                id="mem-number"
                type="text"
                value={membershipNumber}
                onChange={(e) => setMembershipNumber(e.target.value)}
                placeholder="e.g. EK948201553 (Never enter CVV/PIN)"
                className="rh-input font-mono"
              />
            </div>

            <div>
              <label htmlFor="mem-tier" className="rh-label">
                Tier / Status
              </label>
              {activeCatalogItem && activeCatalogItem.tiers.length > 0 ? (
                <input
                  id="mem-tier"
                  list="tier-suggestions"
                  value={tierStatus}
                  onChange={(e) => setTierStatus(e.target.value)}
                  className="rh-input"
                />
              ) : (
                <input
                  id="mem-tier"
                  type="text"
                  value={tierStatus}
                  onChange={(e) => setTierStatus(e.target.value)}
                  placeholder="e.g. Gold / Platinum Elite"
                  className="rh-input"
                />
              )}
              {activeCatalogItem && (
                <datalist id="tier-suggestions">
                  {activeCatalogItem.tiers.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mem-family-member" className="rh-label">
                Family Profile
              </label>
              <select
                id="mem-family-member"
                value={familyMemberId}
                onChange={(e) => handleFamilyMemberChange(e.target.value)}
                className="rh-input"
              >
                {familyMembers.map((fm) => (
                  <option key={fm.id} value={fm.id}>
                    {fm.fullName} ({fm.relationship})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mem-holder-name" className="rh-label">
                Account Holder Name on Card
              </label>
              <input
                id="mem-holder-name"
                type="text"
                value={accountHolderName}
                onChange={(e) => setAccountHolderName(e.target.value)}
                className="rh-input"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-canvas border border-border space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="mem-opening-balance" className="rh-label">
                  {editing ? 'Opening Base Balance' : 'Current Points / Miles'}
                </label>
                <input
                  id="mem-opening-balance"
                  type="number"
                  min="0"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="rh-input tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="mem-currency-unit" className="rh-label">
                  Reward Unit Label
                </label>
                <input
                  id="mem-currency-unit"
                  type="text"
                  value={currencyUnit}
                  onChange={(e) => setCurrencyUnit(e.target.value)}
                  placeholder="Miles / Points / Avios"
                  className="rh-input"
                />
              </div>

              <div>
                <label htmlFor="mem-unit-valuation" className="rh-label">
                  Est. Value (₹ / Unit)
                </label>
                <input
                  id="mem-unit-valuation"
                  type="number"
                  step="0.01"
                  min="0"
                  value={estimatedInrPerUnit}
                  onChange={(e) => setEstimatedInrPerUnit(e.target.value)}
                  className="rh-input tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mem-expiry-type" className="rh-label">
                  Points Expiry Rule
                </label>
                <select
                  id="mem-expiry-type"
                  value={expiryRuleType}
                  onChange={(e) => setExpiryRuleType(e.target.value as ExpiryRuleType)}
                  className="rh-input"
                >
                  <option value="fixed_date">Fixed Batch Expiry Dates</option>
                  <option value="inactivity_months">Rolling Inactivity Expiry</option>
                  <option value="no_expiry">No Expiry (While Active)</option>
                </select>
              </div>

              {expiryRuleType === 'inactivity_months' && (
                <div>
                  <label htmlFor="mem-inactivity-months" className="rh-label">
                    Inactivity Window (Months)
                  </label>
                  <input
                    id="mem-inactivity-months"
                    type="number"
                    min="1"
                    max="120"
                    value={inactivityMonths}
                    onChange={(e) => setInactivityMonths(e.target.value)}
                    className="rh-input tabular-nums"
                  />
                </div>
              )}

              {!editing && expiryRuleType === 'fixed_date' && Number(openingBalance) > 0 && (
                <div>
                  <label htmlFor="mem-initial-batch-expiry" className="rh-label">
                    Opening Batch Expiry Date
                  </label>
                  <input
                    id="mem-initial-batch-expiry"
                    type="date"
                    value={initialBatchExpiryDate}
                    onChange={(e) => setInitialBatchExpiryDate(e.target.value)}
                    className="rh-input"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="mem-joining-date" className="rh-label">
                Joining Date
              </label>
              <input
                id="mem-joining-date"
                type="date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="rh-input"
              />
            </div>

            <div>
              <label htmlFor="mem-renewal-date" className="rh-label">
                Membership Renewal Date
              </label>
              <input
                id="mem-renewal-date"
                type="date"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="rh-input"
              />
            </div>

            <div>
              <label htmlFor="mem-status-expiry" className="rh-label">
                Tier Status Expiry
              </label>
              <input
                id="mem-status-expiry"
                type="date"
                value={statusExpiryDate}
                onChange={(e) => setStatusExpiryDate(e.target.value)}
                className="rh-input"
              />
            </div>
          </div>

          {/* Family Pooling Option */}
          <div className="p-3.5 rounded-xl bg-teal-tint/50 border border-teal/20 space-y-2">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                id="mem-family-pooled"
                type="checkbox"
                checked={isFamilyPooled}
                onChange={(e) => setIsFamilyPooled(e.target.checked)}
                className="w-4 h-4 rounded text-teal focus:ring-teal"
              />
              <span className="text-sm font-semibold text-navy">
                Officially Family-Pooled Account (kept separate from individual balances)
              </span>
            </label>
            {activeCatalogItem?.familyPoolDescription && (
              <p className="text-xs text-ink-secondary pl-6">
                {activeCatalogItem.familyPoolDescription}
              </p>
            )}
            {isFamilyPooled && (
              <div className="pl-6 pt-1">
                <input
                  id="mem-pool-name"
                  type="text"
                  value={poolGroupName}
                  onChange={(e) => setPoolGroupName(e.target.value)}
                  placeholder="e.g. Sharma BA Household Account"
                  className="rh-input"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mem-website" className="rh-label">
                Official Programme Website
              </label>
              <input
                id="mem-website"
                type="url"
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://..."
                className="rh-input"
              />
            </div>
            <div>
              <label htmlFor="mem-earning-rules" className="rh-label">
                Points Earning Rules
              </label>
              <input
                id="mem-earning-rules"
                type="text"
                value={earningRules}
                onChange={(e) => setEarningRules(e.target.value)}
                placeholder="e.g. 5 RP per ₹150 + 5X SmartBuy"
                className="rh-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mem-notes" className="rh-label">
              Notes & Attachments
            </label>
            <textarea
              id="mem-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Milestone targets, lounge access rules, customer care notes..."
              className="rh-input"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="rh-btn-secondary text-xs py-1.5 px-3 cursor-pointer">
                <Paperclip className="w-3.5 h-3.5" />
                <span>Attach Membership Card / Reference</span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleAttachmentUpload}
                  className="hidden"
                />
              </label>
              {attachments.map((att) => (
                <span
                  key={att.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-canvas-subtle text-xs font-medium text-ink"
                >
                  <span className="truncate max-w-[160px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    className="text-crimson hover:opacity-80"
                    aria-label={`Remove ${att.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-border flex items-center justify-end gap-2">
            <button type="button" onClick={closeMembershipModal} className="rh-btn-secondary">
              Cancel
            </button>
            <button id="mem-submit-save" type="submit" className="rh-btn-primary">
              {editing ? 'Save Changes' : 'Save Membership'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
