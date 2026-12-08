import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, History, Info, Save } from 'lucide-react';
import { PROGRAMME_CATALOG } from '../data/catalog';
import { useRewards } from '../context/RewardsContext';
import { updateMembershipValuation } from '../db/repository';
import { formatDateTimeHuman, formatInr, formatPoints } from '../utils/format';

export function ValuationPage() {
  const {
    db,
    memberships,
    portfolioValuation,
    valuationSnapshots,
    showToast,
  } = useRewards();

  const [draftRates, setDraftRates] = useState<Record<string, string>>({});
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});

  // Conversion Calculator Simulator
  const [simSourceAmount, setSimSourceAmount] = useState('25000');
  const [simRatioFrom, setSimRatioFrom] = useState('2');
  const [simRatioTo, setSimRatioTo] = useState('1');
  const [simDestRateInr, setSimDestRateInr] = useState('1.25');

  const simInputPts = Math.max(0, Number(simSourceAmount) || 0);
  const ratioFrom = Math.max(0.01, Number(simRatioFrom) || 1);
  const ratioTo = Math.max(0.01, Number(simRatioTo) || 1);
  const convertedUnits = Math.floor((simInputPts / ratioFrom) * ratioTo);
  const estimatedRedemptionInr = convertedUnits * Math.max(0, Number(simDestRateInr) || 0);

  const handleSaveRate = async (membershipId: string, currentVal: number) => {
    const raw = draftRates[membershipId];
    if (raw === undefined) return;
    const parsed = Math.max(0, Number(raw));
    if (Number.isNaN(parsed) || parsed === currentVal) return;

    await updateMembershipValuation(
      db,
      membershipId,
      parsed,
      draftNotes[membershipId]?.trim() || undefined
    );
    showToast('Updated programme point valuation & saved snapshot');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy">
          Rewards Valuation Calculator
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Configure custom per-currency redemption rates and compare transfer ratios.
        </p>
      </div>

      {/* Clear Distinction Banner */}
      <div className="rounded-card bg-navy-tint/60 border border-navy/15 p-4 flex items-start gap-3 text-xs text-navy">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-teal-dark" />
        <div className="leading-relaxed">
          <strong>Valuation Transparency:</strong> Loyalty currencies do not share equal monetary
          value. Estimated point valuations below reflect expected travel redemption value and are
          kept strictly separate from guaranteed face-value cash vouchers.
        </div>
      </div>

      {/* Top Portfolio Valuation Breakdown Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rh-card p-5 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Est. Loyalty Points Value
          </div>
          <div className="text-2xl font-bold text-navy tabular-nums">
            {formatInr(portfolioValuation.totalEstimatedLoyaltyValueInr)}
          </div>
          <div className="text-[11px] text-ink-secondary">
            Estimated redemption value (non-guaranteed)
          </div>
        </div>

        <div className="rh-card p-5 space-y-1 border-teal/30">
          <div className="text-xs font-semibold uppercase tracking-wider text-teal-dark">
            Guaranteed Cash Vouchers
          </div>
          <div className="text-2xl font-bold text-teal-dark tabular-nums">
            {formatInr(portfolioValuation.totalGuaranteedVoucherValueInr)}
          </div>
          <div className="text-[11px] text-ink-secondary">
            Fixed face-value gift cards & e-vouchers
          </div>
        </div>

        <div className="rh-card p-5 space-y-1">
          <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Est. Certificate & Perk Value
          </div>
          <div className="text-2xl font-bold text-ink tabular-nums">
            {formatInr(portfolioValuation.totalEstimatedBenefitValueInr)}
          </div>
          <div className="text-[11px] text-ink-secondary">
            Free-night awards, upgrades & lounge passes
          </div>
        </div>
      </section>

      {/* Value by Programme & Editable Unit Rate Table */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-navy">
          Value by Programme & Per-Unit Configuration
        </h2>

        {portfolioValuation.byProgramme.length === 0 ? (
          <div className="rh-card p-6 text-xs text-ink-secondary">
            Add memberships to configure per-point monetary valuations.
          </div>
        ) : (
          <div className="space-y-3">
            {portfolioValuation.byProgramme.map((row) => {
              const currentDraft =
                draftRates[row.membershipId] ?? String(row.unitValueInr);
              const isDirty = Number(currentDraft) !== row.unitValueInr;
              const mem = memberships.find((m) => m.id === row.membershipId);
              const catalogMatch = PROGRAMME_CATALOG.find(
                (c) =>
                  c.id === mem?.programmeId ||
                  c.name.toLowerCase() === row.programmeName.toLowerCase()
              );

              return (
                <div key={row.membershipId} className="rh-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link
                        to={`/memberships/${row.membershipId}`}
                        className="text-sm font-bold text-navy hover:underline"
                      >
                        {row.programmeName}
                      </Link>
                      <div className="text-xs text-ink-secondary tabular-nums">
                        {formatPoints(row.balance)} {row.currencyUnit} •{' '}
                        {row.sharePercent.toFixed(1)}% of loyalty portfolio
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-base font-bold text-navy tabular-nums">
                        {formatInr(row.estimatedValueInr)}
                      </div>
                      <div className="text-[11px] text-ink-muted">estimated value</div>
                    </div>
                  </div>

                  {/* Proportional Share Bar */}
                  <div className="h-1.5 rounded-full bg-canvas-subtle overflow-hidden">
                    <div
                      className="h-full bg-navy rounded-full"
                      style={{ width: `${Math.min(100, Math.max(2, row.sharePercent))}%` }}
                    />
                  </div>

                  {/* Rate Editor + Known Conversion Ratios */}
                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        htmlFor={`rate-${row.membershipId}`}
                        className="text-xs font-semibold text-ink-secondary"
                      >
                        ₹ per unit:
                      </label>
                      <input
                        id={`rate-${row.membershipId}`}
                        type="number"
                        step="0.01"
                        min="0"
                        value={currentDraft}
                        onChange={(e) =>
                          setDraftRates((prev) => ({
                            ...prev,
                            [row.membershipId]: e.target.value,
                          }))
                        }
                        className="rh-input w-24 py-1 px-2.5 text-xs tabular-nums"
                      />
                      <input
                        type="text"
                        value={draftNotes[row.membershipId] || ''}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({
                            ...prev,
                            [row.membershipId]: e.target.value,
                          }))
                        }
                        placeholder="Reason for change (optional)"
                        className="rh-input w-48 py-1 px-2.5 text-xs"
                      />
                      {isDirty && (
                        <button
                          type="button"
                          onClick={() => handleSaveRate(row.membershipId, row.unitValueInr)}
                          className="rh-btn-teal py-1 px-3 text-xs"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save</span>
                        </button>
                      )}
                    </div>

                    {catalogMatch?.conversionPartners &&
                      catalogMatch.conversionPartners.length > 0 && (
                        <div className="text-[11px] text-ink-muted">
                          Partners:{' '}
                          {catalogMatch.conversionPartners
                            .map((p) => `${p.partnerName} (${p.ratio})`)
                            .join(' • ')}
                        </div>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Interactive Points Conversion Simulator */}
      <section className="rh-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-teal-dark" />
          <h2 className="text-base font-bold text-navy">
            Points Transfer & Redemption Simulator
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="sim-source-pts" className="rh-label">
              Source Points
            </label>
            <input
              id="sim-source-pts"
              type="number"
              min="0"
              value={simSourceAmount}
              onChange={(e) => setSimSourceAmount(e.target.value)}
              className="rh-input tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="sim-ratio-from" className="rh-label">
              Transfer Ratio (From : To)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="sim-ratio-from"
                type="number"
                min="0.1"
                step="0.1"
                value={simRatioFrom}
                onChange={(e) => setSimRatioFrom(e.target.value)}
                className="rh-input tabular-nums text-center"
              />
              <span className="font-bold text-ink-muted">:</span>
              <input
                aria-label="Transfer ratio to"
                type="number"
                min="0.1"
                step="0.1"
                value={simRatioTo}
                onChange={(e) => setSimRatioTo(e.target.value)}
                className="rh-input tabular-nums text-center"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sim-dest-rate" className="rh-label">
              Partner Value (₹ / Mile)
            </label>
            <input
              id="sim-dest-rate"
              type="number"
              min="0"
              step="0.05"
              value={simDestRateInr}
              onChange={(e) => setSimDestRateInr(e.target.value)}
              className="rh-input tabular-nums"
            />
          </div>
          <div className="rounded-xl bg-canvas p-3 border border-border flex flex-col justify-center">
            <div className="text-[11px] font-semibold text-ink-muted">Converted Yield</div>
            <div className="text-sm font-bold text-navy tabular-nums">
              {formatPoints(convertedUnits)} partner units
            </div>
            <div className="text-xs font-semibold text-teal-dark tabular-nums">
              ~{formatInr(estimatedRedemptionInr)} est.
            </div>
          </div>
        </div>
      </section>

      {/* Historical Valuation Changes */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-navy" />
          <h2 className="text-base font-bold text-navy">Historical Valuation Changes</h2>
        </div>

        {valuationSnapshots.length === 0 ? (
          <div className="rh-card p-5 text-xs text-ink-secondary">
            No valuation changes recorded yet. Adjusting any programme’s ₹/unit rate logs a
            historical snapshot here.
          </div>
        ) : (
          <div className="rh-card divide-y divide-border overflow-hidden">
            {valuationSnapshots.map((snap) => (
              <div key={snap.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-navy">{snap.programmeName}</div>
                  {snap.note && <div className="text-ink-secondary mt-0.5">{snap.note}</div>}
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="font-semibold text-ink">
                    ₹{snap.previousInrPerUnit.toFixed(2)} →{' '}
                    <span className="text-teal-dark font-bold">
                      ₹{snap.newInrPerUnit.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-ink-muted">{formatDateTimeHuman(snap.changedAt)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
