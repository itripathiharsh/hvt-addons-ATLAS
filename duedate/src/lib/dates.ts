/**
 * Civil-date helpers. Every statutory deadline is an IST calendar date stored as
 * a plain 'YYYY-MM-DD' string (Postgres DATE). We never round-trip dates through
 * UTC timestamps — `toISOString()` shifts the day for IST and is banned here.
 */

export type ISODate = string; // 'YYYY-MM-DD'

export const IST_TZ = 'Asia/Kolkata';

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  // m is 1..12
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export function makeDate(y: number, m: number, d: number): ISODate {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
}

/** Make a date, clamping the day to the month's last day (31 Feb → 28/29 Feb). */
export function makeDateClamped(y: number, m: number, d: number): ISODate {
  return makeDate(y, m, Math.min(d, daysInMonth(y, m)));
}

export function parseDate(s: ISODate): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!match) throw new Error(`Invalid date: ${s}`);
  const y = +match[1], m = +match[2], d = +match[3];
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) throw new Error(`Invalid date: ${s}`);
  return { y, m, d };
}

export function isValidDate(s: unknown): s is ISODate {
  if (typeof s !== 'string') return false;
  try { parseDate(s); return true; } catch { return false; }
}

/** Day number since 1970-01-01, using pure arithmetic on UTC fields (no TZ involved). */
function toDayNumber(s: ISODate): number {
  const { y, m, d } = parseDate(s);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function fromDayNumber(n: number): ISODate {
  const dt = new Date(n * 86_400_000);
  return makeDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addDays(s: ISODate, days: number): ISODate {
  return fromDayNumber(toDayNumber(s) + days);
}

/** b − a in whole days. */
export function diffDays(a: ISODate, b: ISODate): number {
  return toDayNumber(b) - toDayNumber(a);
}

export function compareDates(a: ISODate, b: ISODate): number {
  return a < b ? -1 : a > b ? 1 : 0; // lexical order == chronological for YYYY-MM-DD
}

export function addMonths(y: number, m: number, delta: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + delta;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}

/** Today's date in India, whatever the server's own time zone is. */
export function todayIST(now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** An IST wall-clock timestamp with explicit offset, e.g. 2026-12-16T21:47:05+05:30. */
export function nowTimestampIST(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  const ms = String(now.getMilliseconds()).padStart(3, '0');
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}:${get('second')}.${ms}+05:30`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const monthShort = (m: number) => MONTHS[m - 1];
export const monthLong = (m: number) => MONTHS_LONG[m - 1];

/** '2026-12-15' → '15 Dec 2026' */
export function formatDate(s: ISODate | null | undefined, opts: { year?: boolean } = {}): string {
  if (!s) return '—';
  const { y, m, d } = parseDate(s);
  return opts.year === false ? `${d} ${MONTHS[m - 1]}` : `${d} ${MONTHS[m - 1]} ${y}`;
}

/** 0 = Sunday … 6 = Saturday */
export function weekday(s: ISODate): number {
  return (toDayNumber(s) + 4) % 7; // 1970-01-01 was a Thursday
}

export const weekdayShort = (s: ISODate) => WEEKDAYS[weekday(s)];

/** Format an IST timestamp string from nowTimestampIST() for display. */
export function formatTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—';
  const date = ts.slice(0, 10);
  const time = ts.slice(11, 16);
  return `${formatDate(date)}, ${time}`;
}

/** Indian financial year (April–March) that contains a date. Returns the start year. */
export function fyStartYear(s: ISODate): number {
  const { y, m } = parseDate(s);
  return m >= 4 ? y : y - 1;
}

export const fyLabel = (startYear: number) => `FY${startYear}-${pad((startYear + 1) % 100)}`;
export const fyStart = (startYear: number): ISODate => makeDate(startYear, 4, 1);
export const fyEnd = (startYear: number): ISODate => makeDate(startYear + 1, 3, 31);

export function relativeDays(due: ISODate, today: ISODate): string {
  const n = diffDays(today, due);
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n > 1) return `In ${n} days`;
  if (n === -1) return '1 day overdue';
  return `${-n} days overdue`;
}
