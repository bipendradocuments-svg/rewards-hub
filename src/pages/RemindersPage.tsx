import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellRing,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Mail,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { UrgencyBadge } from '../components/CategoryBadge';
import { useRewards } from '../context/RewardsContext';
import { upsertReminderOverride } from '../db/repository';
import { ReminderTargetType } from '../types/domain';
import { UnifiedExpiryItem } from '../utils/calculations';
import {
  addDaysIso,
  buildIcsCalendarContent,
  createId,
  formatDateHuman,
  formatDateTimeHuman,
  todayIso,
  triggerFileDownload,
} from '../utils/format';

const TARGET_LABELS: Record<ReminderTargetType, string> = {
  airline_miles: 'Airline Miles',
  hotel_points: 'Hotel Points',
  credit_card_rewards: 'Credit Card Rewards',
  loyalty_points: 'Loyalty Points',
  membership_status: 'Membership Status & Renewal',
  free_night_certificate: 'Free-Night Certificates',
  flight_voucher: 'Flight Vouchers',
  hotel_voucher: 'Hotel Vouchers',
  lounge_pass: 'Lounge Passes',
  other_benefit: 'Other Benefits',
};

const STANDARD_MILESTONES = [90, 60, 30, 14, 7, 0];

export function RemindersPage() {
  const {
    db,
    preferences,
    expiryAlerts,
    reminderHistory,
    showToast,
  } = useRewards();
  const navigate = useNavigate();

  const [viewTab, setViewTab] = useState<'active' | 'snoozed' | 'completed' | 'history'>('active');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [showScheduleConfig, setShowScheduleConfig] = useState(false);
  const [customMilestoneInput, setCustomMilestoneInput] = useState('');

  // Custom Reminder Drawer
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customProgramme, setCustomProgramme] = useState('');
  const [customTargetType, setCustomTargetType] = useState<ReminderTargetType>('other_benefit');
  const [customExpiryDate, setCustomExpiryDate] = useState(addDaysIso(todayIso(), 30));
  const [customNotes, setCustomNotes] = useState('');

  const filteredItems = useMemo(() => {
    return expiryAlerts.filter((item) => {
      if (viewTab === 'active' && item.status !== 'active') return false;
      if (viewTab === 'snoozed' && item.status !== 'snoozed') return false;
      if (viewTab === 'completed' && item.status !== 'completed') return false;
      if (typeFilter !== 'all' && item.targetType !== typeFilter) return false;
      return true;
    });
  }, [expiryAlerts, viewTab, typeFilter]);

  const toggleLeadDay = async (day: number) => {
    const current = preferences.defaultLeadDays || [90, 60, 30, 7, 0];
    const exists = current.includes(day);
    const next = exists
      ? current.filter((d) => d !== day)
      : [...current, day].sort((a, b) => b - a);

    if (next.length === 0) {
      showToast('Keep at least one reminder schedule milestone active.', 'warning');
      return;
    }

    await db.preferences.put({
      ...preferences,
      defaultLeadDays: next,
      updatedAt: new Date().toISOString(),
    });
    showToast('Updated reminder schedule milestones');
  };

  const addCustomLeadDay = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = Math.round(Number(customMilestoneInput));
    if (Number.isNaN(d) || d < 0 || d > 365) {
      showToast('Enter a valid lead time between 0 and 365 days.', 'warning');
      return;
    }
    if (!preferences.defaultLeadDays.includes(d)) {
      const next = [...preferences.defaultLeadDays, d].sort((a, b) => b - a);
      await db.preferences.put({
        ...preferences,
        defaultLeadDays: next,
        updatedAt: new Date().toISOString(),
      });
      showToast(`Added ${d}-day reminder alert milestone`);
    }
    setCustomMilestoneInput('');
  };

  const handleSnooze = async (item: UnifiedExpiryItem, days: number) => {
    const until = addDaysIso(todayIso(), days);
    await upsertReminderOverride(
      db,
      {
        id: item.id,
        isCustom: item.isCustom,
        targetType: item.targetType,
        targetId: item.targetId,
        title: item.title,
        programmeName: item.programmeName,
        expiryRuleKind: item.expiryRuleKind,
        expiryDate: item.expiryDate,
        amountLabel: item.amountLabel,
        leadDays: item.leadDays,
        status: 'snoozed',
        snoozedUntil: until,
        notes: item.notes,
        updatedAt: new Date().toISOString(),
      },
      {
        reminderId: item.id,
        title: item.title,
        programmeName: item.programmeName,
        action: 'snoozed',
        channel: 'in_app',
        detail: `Snoozed for ${days} days until ${formatDateHuman(until)}`,
      }
    );
    showToast(`Snoozed for ${days} days`);
  };

  const handleCompleteOrReopen = async (
    item: UnifiedExpiryItem,
    nextStatus: 'completed' | 'active'
  ) => {
    await upsertReminderOverride(
      db,
      {
        id: item.id,
        isCustom: item.isCustom,
        targetType: item.targetType,
        targetId: item.targetId,
        title: item.title,
        programmeName: item.programmeName,
        expiryRuleKind: item.expiryRuleKind,
        expiryDate: item.expiryDate,
        amountLabel: item.amountLabel,
        leadDays: item.leadDays,
        status: nextStatus,
        completedAt: nextStatus === 'completed' ? new Date().toISOString() : undefined,
        notes: item.notes,
        updatedAt: new Date().toISOString(),
      },
      {
        reminderId: item.id,
        title: item.title,
        programmeName: item.programmeName,
        action: nextStatus === 'completed' ? 'completed' : 'reopened',
        channel: 'in_app',
        detail:
          nextStatus === 'completed'
            ? 'Marked expiry item as resolved / completed'
            : 'Reopened reminder',
      }
    );
    showToast(nextStatus === 'completed' ? 'Marked as completed' : 'Reminder reopened');
  };

  const handleExportIcs = async (item: UnifiedExpiryItem) => {
    const ics = buildIcsCalendarContent({
      title: `${item.programmeName}: ${item.title}`,
      description: `${item.subtitle}. Expiry date: ${item.expiryDate}`,
      expiryDate: item.expiryDate,
      leadDaysBefore: 7,
    });
    triggerFileDownload(
      `rewards-hub-${item.programmeName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
      ics,
      'text/calendar;charset=utf-8'
    );
    await db.reminderHistory.put({
      id: createId('rhis'),
      reminderId: item.id,
      title: item.title,
      programmeName: item.programmeName,
      action: 'calendar_exported',
      channel: 'calendar_ics',
      detail: 'Exported .ics calendar alert (7 days prior)',
      timestamp: new Date().toISOString(),
    });
    showToast('Downloaded .ics calendar reminder');
  };

  const handleEnableBrowserPush = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Web Push API is not supported in this browser environment.', 'warning');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      await db.preferences.put({
        ...preferences,
        pushNotificationsEnabled: true,
        updatedAt: new Date().toISOString(),
      });
      const urgent = expiryAlerts.find((i) => i.status === 'active');
      new Notification('Rewards Hub Expiry Monitor Active', {
        body: urgent
          ? `Next deadline: ${urgent.programmeName} (${urgent.title}) on ${formatDateHuman(
              urgent.expiryDate
            )}`
          : 'Browser notifications enabled for upcoming rewards deadlines.',
      });
      showToast('Browser push notifications enabled');
    } else {
      showToast('Notification permission was not granted by browser.', 'warning');
    }
  };

  const handleEmailSummaryDigest = () => {
    const upcoming = expiryAlerts
      .filter((i) => i.status === 'active' && i.daysRemaining <= 90)
      .slice(0, 10);
    const bodyLines =
      upcoming.length > 0
        ? upcoming.map(
            (i) =>
              `- ${i.programmeName}: ${i.title} | Expires ${formatDateHuman(i.expiryDate)} (${
                i.daysRemaining
              }d)`
          )
        : ['No rewards expiring within the next 90 days.'];

    const subject = encodeURIComponent('Rewards Hub — Upcoming Points & Voucher Expiry Digest');
    const body = encodeURIComponent(
      `Rewards Hub Expiry Summary (${todayIso()}):\n\n${bodyLines.join('\n')}`
    );
    window.location.href = `mailto:${preferences.emailDigestAddress || ''}?subject=${subject}&body=${body}`;
  };

  const handleCreateCustomReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || !customProgramme.trim()) return;
    const id = `custom:${createId('rem')}`;
    await upsertReminderOverride(
      db,
      {
        id,
        isCustom: true,
        targetType: customTargetType,
        title: customTitle.trim(),
        programmeName: customProgramme.trim(),
        expiryRuleKind: 'fixed_date',
        expiryDate: customExpiryDate,
        leadDays: preferences.defaultLeadDays,
        status: 'active',
        notes: customNotes.trim() || undefined,
        updatedAt: new Date().toISOString(),
      },
      {
        reminderId: id,
        title: customTitle.trim(),
        programmeName: customProgramme.trim(),
        action: 'triggered',
        channel: 'in_app',
        detail: `Created custom reminder for ${formatDateHuman(customExpiryDate)}`,
      }
    );
    setCustomTitle('');
    setCustomProgramme('');
    setCustomNotes('');
    setShowAddCustom(false);
    showToast('Custom expiry reminder created');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy">
            Expiry & Reminders
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Proactive fixed-date and inactivity expiry tracking across all 10 reward types.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScheduleConfig((v) => !v)}
            className="rh-btn-secondary text-xs py-2 px-3"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Schedules</span>
          </button>
          <button
            id="reminders-add-custom-btn"
            type="button"
            onClick={() => setShowAddCustom((v) => !v)}
            className="rh-btn-primary text-xs py-2 px-3.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Custom Alert</span>
          </button>
        </div>
      </div>

      {/* Notification Channels & Configurable Schedule Panel */}
      {showScheduleConfig && (
        <section className="rh-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-navy">
                Configurable Alert Lead Times & Notification Channels
              </h2>
              <p className="text-xs text-ink-secondary">
                Choose how many days before expiry items should trigger alerts.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleEnableBrowserPush}
                className="rh-btn-secondary py-1.5 px-3 text-xs"
              >
                <BellRing className="w-3.5 h-3.5 text-teal" />
                <span>
                  {preferences.pushNotificationsEnabled
                    ? 'Test Browser Push'
                    : 'Enable Browser Push'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleEmailSummaryDigest}
                className="rh-btn-secondary py-1.5 px-3 text-xs"
              >
                <Mail className="w-3.5 h-3.5 text-navy" />
                <span>Send Email Digest</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {Array.from(new Set([...STANDARD_MILESTONES, ...preferences.defaultLeadDays]))
              .sort((a, b) => b - a)
              .map((day) => {
                const active = preferences.defaultLeadDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleLeadDay(day)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-navy text-white border-navy'
                        : 'bg-white text-ink-secondary border-border'
                    }`}
                  >
                    {day === 0 ? 'On Expiry Date' : `${day} days before`}
                  </button>
                );
              })}

            <form onSubmit={addCustomLeadDay} className="inline-flex items-center gap-1.5">
              <input
                type="number"
                min="1"
                max="365"
                value={customMilestoneInput}
                onChange={(e) => setCustomMilestoneInput(e.target.value)}
                placeholder="Custom days"
                className="rh-input py-1 px-2.5 w-28 text-xs"
              />
              <button type="submit" className="rh-btn-secondary py-1 px-2.5 text-xs">
                + Add
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Custom Reminder Form */}
      {showAddCustom && (
        <form onSubmit={handleCreateCustomReminder} className="rh-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-navy">Create Custom Expiry or Milestone Reminder</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Reminder title (e.g. Spend ₹1.5L for Fee Waiver)"
              className="rh-input"
            />
            <input
              type="text"
              required
              value={customProgramme}
              onChange={(e) => setCustomProgramme(e.target.value)}
              placeholder="Programme / Card Name"
              className="rh-input"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={customTargetType}
              onChange={(e) => setCustomTargetType(e.target.value as ReminderTargetType)}
              className="rh-input"
            >
              {Object.entries(TARGET_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={customExpiryDate}
              onChange={(e) => setCustomExpiryDate(e.target.value)}
              className="rh-input"
            />
            <input
              type="text"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder="Optional action note"
              className="rh-input"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCustom(false)}
              className="rh-btn-secondary text-xs py-1.5"
            >
              Cancel
            </button>
            <button type="submit" className="rh-btn-primary text-xs py-1.5">
              Save Reminder
            </button>
          </div>
        </form>
      )}

      {/* Status View Tabs & Target Category Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-canvas-subtle border border-border">
          {(
            [
              { id: 'active', label: 'Active' },
              { id: 'snoozed', label: 'Snoozed' },
              { id: 'completed', label: 'Completed' },
              { id: 'history', label: `History (${reminderHistory.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setViewTab(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                viewTab === t.id ? 'bg-white text-navy shadow-sm' : 'text-ink-secondary'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {viewTab !== 'history' && (
          <select
            aria-label="Filter by expiry target category"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rh-input w-auto text-xs py-2"
          >
            <option value="all">All 10 Reward Categories</option>
            {Object.entries(TARGET_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* History Log Tab */}
      {viewTab === 'history' ? (
        reminderHistory.length === 0 ? (
          <div className="rh-card p-6 text-xs text-ink-secondary text-center">
            No reminder actions logged yet. Snoozing, completing, or exporting reminders will appear
            here.
          </div>
        ) : (
          <div className="rh-card divide-y divide-border overflow-hidden">
            {reminderHistory.map((h) => (
              <div key={h.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-bold text-navy">
                    {h.programmeName} — {h.title}
                  </div>
                  <div className="text-ink-secondary mt-0.5">{h.detail}</div>
                </div>
                <div className="text-right text-ink-muted shrink-0">
                  <div className="uppercase font-semibold">{h.channel.replace('_', ' ')}</div>
                  <div>{formatDateTimeHuman(h.timestamp)}</div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredItems.length === 0 ? (
        <div className="rh-card p-8 text-center space-y-2">
          <div className="text-sm font-bold text-navy">No reminders in this view</div>
          <p className="text-xs text-ink-secondary">
            Points batches, inactivity rules, membership renewals, and vouchers automatically
            populate here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <div key={item.id} className="rh-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rh-badge bg-canvas-subtle text-ink-secondary">
                      {TARGET_LABELS[item.targetType]}
                    </span>
                    <span className="rh-badge bg-navy-tint text-navy">
                      {item.expiryRuleKind === 'inactivity' ? 'Inactivity Rule' : 'Fixed Date'}
                    </span>
                    {item.triggeredMilestoneDays !== undefined && (
                      <span className="rh-badge bg-amber-tint text-amber-dark">
                        ≤ {item.triggeredMilestoneDays}d alert window
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(item.navigationPath)}
                    className="text-left block group"
                  >
                    <div className="text-xs font-bold uppercase tracking-wider text-teal-dark">
                      {item.programmeName}
                    </div>
                    <div className="text-base font-bold text-navy group-hover:underline">
                      {item.title}
                    </div>
                  </button>
                  <div className="text-xs text-ink-secondary">
                    Deadline: <strong>{formatDateHuman(item.expiryDate)}</strong> • {item.subtitle}
                  </div>
                </div>

                <UrgencyBadge urgency={item.urgency} daysRemaining={item.daysRemaining} />
              </div>

              <div className="pt-2.5 border-t border-border flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-ink-muted">
                  Schedule:{' '}
                  {item.leadDays
                    .map((d) => (d === 0 ? '0d' : `${d}d`))
                    .join(', ')}
                  {item.snoozedUntil ? ` • Snoozed until ${formatDateHuman(item.snoozedUntil)}` : ''}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleExportIcs(item)}
                    className="rh-btn-ghost text-xs py-1 px-2.5"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>.ics</span>
                  </button>

                  {item.status !== 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSnooze(item, 7)}
                        className="rh-btn-ghost text-xs py-1 px-2.5"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Snooze 7d</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompleteOrReopen(item, 'completed')}
                        className="rh-btn-secondary text-xs py-1 px-3 text-teal-dark"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Completed</span>
                      </button>
                    </>
                  )}

                  {item.status === 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleCompleteOrReopen(item, 'active')}
                      className="rh-btn-secondary text-xs py-1 px-3"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
