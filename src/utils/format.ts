export function createId(prefix = 'rh'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(isoDate: string): Date {
  const [y, m, d] = isoDate.split('T')[0].split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysIso(baseIso: string, days: number): string {
  const dt = parseIsoDateLocal(baseIso);
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsIso(baseIso: string, months: number): string {
  const dt = parseIsoDateLocal(baseIso);
  dt.setMonth(dt.getMonth() + months);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntil(targetIso: string, fromIso = todayIso()): number {
  const target = parseIsoDateLocal(targetIso);
  const base = parseIsoDateLocal(fromIso);
  const diffMs = target.getTime() - base.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function daysBetween(startIso: string, endIso: string): number {
  return Math.max(1, daysUntil(endIso, startIso));
}

export function formatDateHuman(isoDate?: string): string {
  if (!isoDate) return '—';
  const dt = parseIsoDateLocal(isoDate);
  if (Number.isNaN(dt.getTime())) return isoDate;
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeHuman(isoTimestamp?: string): string {
  if (!isoTimestamp) return '—';
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return isoTimestamp;
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeExpiry(days: number): string {
  if (days < 0) return `Expired ${Math.abs(days)}d ago`;
  if (days === 0) return 'Expires today';
  if (days === 1) return 'Expires tomorrow';
  if (days <= 90) return `In ${days} days`;
  const months = Math.round(days / 30.4);
  return `In ~${months} mo`;
}

export function formatPoints(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatSignedPoints(value: number): string {
  const absFormatted = formatPoints(Math.abs(value));
  if (value > 0) return `+${absFormatted}`;
  if (value < 0) return `-${absFormatted}`;
  return '0';
}

export function formatInr(amount: number, showDecimals = false): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(amount);
}

export function maskMembershipNumber(raw: string, shouldMask: boolean): string {
  if (!raw) return '—';
  if (!shouldMask || raw.length <= 4) return raw;
  const tail = raw.slice(-4);
  return `•••• ${tail}`;
}

export function buildIcsCalendarContent(params: {
  title: string;
  description: string;
  expiryDate: string;
  leadDaysBefore?: number;
}): string {
  const eventDateIso = params.leadDaysBefore
    ? addDaysIso(params.expiryDate, -params.leadDaysBefore)
    : params.expiryDate;
  const compactDate = eventDateIso.replace(/-/g, '');
  const nextDate = addDaysIso(eventDateIso, 1).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const cleanTitle = params.title.replace(/[\r\n,]/g, ' ');
  const cleanDesc = params.description.replace(/[\r\n]/g, '\\n');

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rewards Hub//Expiry Reminder//EN',
    'BEGIN:VEVENT',
    `UID:${createId('ics')}@rewardshub.local`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compactDate}`,
    `DTEND;VALUE=DATE:${nextDate}`,
    `SUMMARY:Rewards Hub: ${cleanTitle}`,
    `DESCRIPTION:${cleanDesc}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
