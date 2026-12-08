import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  FolderSync,
  Plane,
  Plus,
  Search,
} from 'lucide-react';
import { useRewards } from '../context/RewardsContext';
import { saveTravelRecord } from '../db/repository';
import {
  daysBetween,
  formatDateHuman,
  formatPoints,
  formatSignedPoints,
  todayIso,
} from '../utils/format';

export function ActivityPage() {
  const {
    db,
    memberships,
    familyMembers,
    transactions,
    travelRecords,
    openTransactionModal,
    showToast,
  } = useRewards();

  const [tab, setTab] = useState<'ledger' | 'travel'>('ledger');
  const [txTypeFilter, setTxTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Travel Entry Form State
  const [showTravelForm, setShowTravelForm] = useState(false);
  const [travelKind, setTravelKind] = useState<'flight' | 'hotel'>('flight');
  const [airline, setAirline] = useState('');
  const [flightNumber, setFlightNumber] = useState('');
  const [departureAirport, setDepartureAirport] = useState('');
  const [arrivalAirport, setArrivalAirport] = useState('');
  const [travelDate, setTravelDate] = useState(todayIso());
  const [hotelName, setHotelName] = useState('');
  const [checkInDate, setCheckInDate] = useState(todayIso());
  const [checkOutDate, setCheckOutDate] = useState(todayIso());
  const [bookingReference, setBookingReference] = useState('');
  const [passengerName, setPassengerName] = useState(familyMembers[0]?.fullName || 'Primary Member');
  const [linkedMembershipId, setLinkedMembershipId] = useState('');
  const [pointsEarned, setPointsEarned] = useState('0');
  const [autoCreditPoints, setAutoCreditPoints] = useState(true);

  const membershipMap = useMemo(
    () => new Map(memberships.map((m) => [m.id, m])),
    [memberships]
  );

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txTypeFilter !== 'all') {
        if (
          txTypeFilter === 'transferred' &&
          tx.type !== 'transferred_in' &&
          tx.type !== 'transferred_out'
        ) {
          return false;
        } else if (txTypeFilter !== 'transferred' && tx.type !== txTypeFilter) {
          return false;
        }
      }
      if (q) {
        const mem = membershipMap.get(tx.membershipId);
        const hay = `${mem?.programmeName || ''} ${tx.relatedActivity || ''} ${
          tx.earningSource || ''
        } ${tx.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, txTypeFilter, searchQuery, membershipMap]);

  const sortedTravel = useMemo(
    () =>
      [...travelRecords].sort((a, b) => {
        const dateA = a.travelDate || a.checkInDate || '';
        const dateB = b.travelDate || b.checkInDate || '';
        return dateB.localeCompare(dateA);
      }),
    [travelRecords]
  );

  const handleSaveTravel = async (e: React.FormEvent) => {
    e.preventDefault();
    const linkedMem = memberships.find((m) => m.id === linkedMembershipId);
    const earned = Math.max(0, Math.round(Number(pointsEarned) || 0));

    if (travelKind === 'flight') {
      if (!airline.trim() || !flightNumber.trim()) {
        showToast('Enter airline and flight number.', 'warning');
        return;
      }
      await saveTravelRecord(
        db,
        {
          kind: 'flight',
          membershipId: linkedMembershipId || undefined,
          familyMemberId: linkedMem?.familyMemberId || familyMembers[0]?.id,
          passengerName: passengerName.trim() || 'Primary Member',
          loyaltyProgrammeUsed: linkedMem?.programmeName,
          bookingReference: bookingReference.trim().toUpperCase() || undefined,
          airline: airline.trim(),
          flightNumber: flightNumber.trim().toUpperCase(),
          departureAirport: departureAirport.trim().toUpperCase() || 'DEP',
          arrivalAirport: arrivalAirport.trim().toUpperCase() || 'ARR',
          travelDate,
          pointsEarned: earned,
          pointsRedeemed: 0,
          source: 'manual',
        },
        autoCreditPoints && Boolean(linkedMembershipId) && earned > 0
      );
    } else {
      if (!hotelName.trim()) {
        showToast('Enter hotel name.', 'warning');
        return;
      }
      const nights = daysBetween(checkInDate, checkOutDate);
      await saveTravelRecord(
        db,
        {
          kind: 'hotel',
          membershipId: linkedMembershipId || undefined,
          familyMemberId: linkedMem?.familyMemberId || familyMembers[0]?.id,
          passengerName: passengerName.trim() || 'Primary Member',
          loyaltyProgrammeUsed: linkedMem?.programmeName,
          bookingReference: bookingReference.trim().toUpperCase() || undefined,
          hotelName: hotelName.trim(),
          checkInDate,
          checkOutDate,
          nightsStayed: nights,
          pointsEarned: earned,
          pointsRedeemed: 0,
          source: 'manual',
        },
        autoCreditPoints && Boolean(linkedMembershipId) && earned > 0
      );
    }

    setShowTravelForm(false);
    setAirline('');
    setFlightNumber('');
    setHotelName('');
    setBookingReference('');
    setPointsEarned('0');
    showToast('Travel booking saved');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">Activity & Travel</h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Complete points transaction ledger, flights, and hotel stays.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/sync" className="rh-btn-secondary text-xs py-2 px-3">
            <FolderSync className="w-3.5 h-3.5 text-teal" />
            <span>Import Booking</span>
          </Link>
          {tab === 'ledger' ? (
            <button
              id="activity-log-points-btn"
              type="button"
              onClick={() => openTransactionModal()}
              className="rh-btn-primary text-xs py-2 px-3.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Points</span>
            </button>
          ) : (
            <button
              id="activity-add-travel-btn"
              type="button"
              onClick={() => setShowTravelForm((v) => !v)}
              className="rh-btn-primary text-xs py-2 px-3.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Flight / Stay</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Segmented Switcher */}
      <div className="inline-flex p-1 rounded-2xl bg-canvas-subtle border border-border">
        <button
          id="tab-points-ledger"
          type="button"
          onClick={() => setTab('ledger')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'ledger' ? 'bg-white text-navy shadow-sm' : 'text-ink-secondary'
          }`}
        >
          Points & Miles Ledger ({transactions.length})
        </button>
        <button
          id="tab-travel-history"
          type="button"
          onClick={() => setTab('travel')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
            tab === 'travel' ? 'bg-white text-navy shadow-sm' : 'text-ink-secondary'
          }`}
        >
          Travel History ({travelRecords.length})
        </button>
      </div>

      {tab === 'ledger' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search programme, flight, hotel, or earning source..."
                className="rh-input pl-10"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all', label: 'All' },
                { id: 'earned', label: 'Earned' },
                { id: 'redeemed', label: 'Redeemed' },
                { id: 'transferred', label: 'Transfers' },
                { id: 'adjustment', label: 'Adjustments' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTxTypeFilter(f.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 ${
                    txTypeFilter === f.id
                      ? 'bg-navy text-white'
                      : 'bg-white border border-border text-ink-secondary'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="rh-card p-8 text-center space-y-2">
              <div className="text-sm font-bold text-navy">No points transactions found</div>
              <p className="text-xs text-ink-secondary">
                Record earned miles, redemptions, card transfers, or balance adjustments to build
                your verified ledger.
              </p>
            </div>
          ) : (
            <div className="rh-card divide-y divide-border overflow-hidden">
              {filteredTransactions.map((tx) => {
                const mem = membershipMap.get(tx.membershipId);
                return (
                  <Link
                    key={tx.id}
                    to={mem ? `/memberships/${mem.id}` : '/memberships'}
                    className="p-4 flex items-center justify-between gap-4 hover:bg-canvas/60 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-xs font-bold uppercase tracking-wider text-teal-dark">
                        {mem?.programmeName || 'Loyalty Account'}
                      </div>
                      <div className="text-sm font-semibold text-ink truncate">
                        {tx.relatedActivity || tx.earningSource || 'Points Entry'}
                      </div>
                      <div className="text-xs text-ink-secondary">
                        {formatDateHuman(tx.date)} •{' '}
                        <span className="capitalize">{tx.type.replace('_', ' ')}</span> • Source:{' '}
                        <span className="capitalize">{tx.sourceChannel.replace('_', ' ')}</span>
                        {tx.conversionRatio ? ` • Ratio ${tx.conversionRatio}` : ''}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`text-base font-bold tabular-nums ${
                          tx.pointsDelta >= 0 ? 'text-teal-dark' : 'text-ink'
                        }`}
                      >
                        {formatSignedPoints(tx.pointsDelta)}
                      </div>
                      <div className="text-[11px] text-ink-muted">
                        {mem?.currencyUnit || 'Points'}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {showTravelForm && (
            <form onSubmit={handleSaveTravel} className="rh-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-navy">Record Flight or Hotel Stay</h2>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTravelKind('flight')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      travelKind === 'flight'
                        ? 'bg-navy text-white'
                        : 'bg-canvas-subtle text-ink-secondary'
                    }`}
                  >
                    Flight
                  </button>
                  <button
                    type="button"
                    onClick={() => setTravelKind('hotel')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                      travelKind === 'hotel'
                        ? 'bg-navy text-white'
                        : 'bg-canvas-subtle text-ink-secondary'
                    }`}
                  >
                    Hotel Stay
                  </button>
                </div>
              </div>

              {travelKind === 'flight' ? (
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    value={airline}
                    onChange={(e) => setAirline(e.target.value)}
                    placeholder="Airline (e.g. Emirates)"
                    className="rh-input"
                  />
                  <input
                    type="text"
                    required
                    value={flightNumber}
                    onChange={(e) => setFlightNumber(e.target.value)}
                    placeholder="Flight # (e.g. EK 501)"
                    className="rh-input font-mono"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      value={departureAirport}
                      onChange={(e) => setDepartureAirport(e.target.value)}
                      placeholder="From (BOM)"
                      className="rh-input font-mono uppercase"
                    />
                    <input
                      type="text"
                      maxLength={4}
                      value={arrivalAirport}
                      onChange={(e) => setArrivalAirport(e.target.value)}
                      placeholder="To (DXB)"
                      className="rh-input font-mono uppercase"
                    />
                  </div>
                  <input
                    type="date"
                    required
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="rh-input"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={hotelName}
                    onChange={(e) => setHotelName(e.target.value)}
                    placeholder="Hotel Name (e.g. JW Marriott Goa)"
                    className="rh-input"
                  />
                  <input
                    type="date"
                    required
                    value={checkInDate}
                    onChange={(e) => setCheckInDate(e.target.value)}
                    className="rh-input"
                    aria-label="Check-in date"
                  />
                  <input
                    type="date"
                    required
                    value={checkOutDate}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    className="rh-input"
                    aria-label="Check-out date"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={bookingReference}
                  onChange={(e) => setBookingReference(e.target.value)}
                  placeholder="Booking Ref / PNR"
                  className="rh-input font-mono uppercase"
                />
                <input
                  type="text"
                  value={passengerName}
                  onChange={(e) => setPassengerName(e.target.value)}
                  placeholder="Passenger / Guest"
                  className="rh-input"
                />
                <select
                  value={linkedMembershipId}
                  onChange={(e) => setLinkedMembershipId(e.target.value)}
                  className="rh-input"
                >
                  <option value="">Link Loyalty Account (Optional)</option>
                  {memberships.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.programmeName}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  value={pointsEarned}
                  onChange={(e) => setPointsEarned(e.target.value)}
                  placeholder="Points Earned"
                  className="rh-input tabular-nums"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoCreditPoints}
                    onChange={(e) => setAutoCreditPoints(e.target.checked)}
                    className="w-4 h-4 rounded text-navy"
                  />
                  <span>Also log earned points transaction to linked loyalty membership</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowTravelForm(false)}
                    className="rh-btn-secondary text-xs py-1.5"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="rh-btn-primary text-xs py-1.5">
                    Save Travel Record
                  </button>
                </div>
              </div>
            </form>
          )}

          {sortedTravel.length === 0 ? (
            <div className="rh-card p-8 text-center space-y-2">
              <div className="text-sm font-bold text-navy">No flights or hotel stays recorded</div>
              <p className="text-xs text-ink-secondary">
                Add bookings manually or import flight & hotel confirmation emails in Sync Centre.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedTravel.map((trv) => (
                <div
                  key={trv.id}
                  className="rh-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        trv.kind === 'flight'
                          ? 'bg-navy-tint text-navy'
                          : 'bg-teal-tint text-teal-dark'
                      }`}
                    >
                      {trv.kind === 'flight' ? (
                        <Plane className="w-5 h-5" />
                      ) : (
                        <Building2 className="w-5 h-5" />
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-navy">
                          {trv.kind === 'flight'
                            ? `${trv.airline} • ${trv.flightNumber} (${trv.departureAirport} → ${trv.arrivalAirport})`
                            : `${trv.hotelName} (${trv.nightsStayed || 1} night${
                                (trv.nightsStayed || 1) > 1 ? 's' : ''
                              })`}
                        </span>
                        {trv.bookingReference && (
                          <span className="px-2 py-0.5 rounded-md bg-canvas-subtle font-mono text-[11px] font-semibold text-ink-secondary">
                            PNR: {trv.bookingReference}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-ink-secondary">
                        {trv.kind === 'flight'
                          ? formatDateHuman(trv.travelDate)
                          : `${formatDateHuman(trv.checkInDate)} – ${formatDateHuman(
                              trv.checkOutDate
                            )}`}{' '}
                        • Traveller: {trv.passengerName}
                        {trv.loyaltyProgrammeUsed ? ` • ${trv.loyaltyProgrammeUsed}` : ''}
                      </div>
                      <div className="text-[11px] text-ink-muted capitalize">
                        Source: {trv.source.replace('_', ' ')}
                      </div>
                    </div>
                  </div>

                  {trv.pointsEarned > 0 && (
                    <div className="sm:text-right pl-13 sm:pl-0">
                      <div className="text-sm font-bold text-teal-dark tabular-nums">
                        +{formatPoints(trv.pointsEarned)}
                      </div>
                      <div className="text-[11px] text-ink-muted">points earned</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
