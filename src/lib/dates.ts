// Dates are stored as local "YYYY-MM-DD" strings so they never shift with time zones.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

export function toISO(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(): string {
  return toISO(new Date());
}

export function addDays(iso: string, days: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function addMonths(iso: string, months: number): string {
  const d = fromISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toISO(d);
}

/** Whole days from today until `iso` (negative if it's in the past). */
export function daysUntil(iso: string): number {
  const ms = fromISO(iso).getTime() - fromISO(todayISO()).getTime();
  return Math.round(ms / 86_400_000);
}

/** "Oct 6, 2026" */
export function formatDate(iso: string): string {
  const d = fromISO(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** "Jan 2029" */
export function formatMonthYear(iso: string): string {
  const d = fromISO(iso);
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "3 months ago", "today", "in 24 days" — plain words for the Home screen. */
export function relativeWords(iso: string): string {
  const days = daysUntil(iso);
  if (days === 0) return 'today';
  const abs = Math.abs(days);
  let amount: string;
  if (abs < 45) amount = `${abs} ${abs === 1 ? 'day' : 'days'}`;
  else if (abs < 365) {
    const months = Math.round(abs / 30.4);
    amount = `${months} ${months === 1 ? 'month' : 'months'}`;
  } else {
    const years = Math.round(abs / 365);
    amount = `${years} ${years === 1 ? 'year' : 'years'}`;
  }
  return days > 0 ? `in ${amount}` : `${amount} ago`;
}

/**
 * Reads the date formats people actually type: "Oct 6, 2026", "October 6 2026",
 * "10/6/2026", "2026-10-06". Returns an ISO date or null.
 */
export function parseUserDate(input: string): string | null {
  const s = input.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ');
  if (!s) return null;

  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return build(+m[1], +m[2], +m[3]);

  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) return build(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);

  m = s.match(/^([a-z]+)\.? (\d{1,2}) (\d{4})$/);
  if (m) {
    const month = MONTHS_LONG.findIndex((name) => name.startsWith(m![1].slice(0, 3)));
    if (month >= 0) return build(+m[3], month + 1, +m[2]);
  }
  return null;
}

function build(y: number, m: number, d: number): string | null {
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  return toISO(date);
}
