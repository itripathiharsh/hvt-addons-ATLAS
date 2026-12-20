/**
 * All Deskly times are Asia/Kolkata (IST, UTC+05:30, no daylight saving).
 * Desk days are plain "YYYY-MM-DD" strings (a DATE in Postgres);
 * room slots are ISO instants (timestamptz).
 */
export const TZ = "Asia/Kolkata";
export const IST_OFFSET_MIN = 330;
const IST_OFFSET_MS = IST_OFFSET_MIN * 60_000;

/** The IST calendar day ("YYYY-MM-DD") that an instant falls on. */
export function istDay(at: Date | string | number = new Date()): string {
  const t = new Date(at).getTime() + IST_OFFSET_MS;
  return new Date(t).toISOString().slice(0, 10);
}

/** "HH:MM" in IST for an instant. */
export function istTime(at: Date | string | number): string {
  const t = new Date(at).getTime() + IST_OFFSET_MS;
  return new Date(t).toISOString().slice(11, 16);
}

/** Minutes since IST midnight for an instant. */
export function istMinutes(at: Date | string | number): number {
  const [h, m] = istTime(at).split(":").map(Number);
  return h * 60 + m;
}

/** The instant for an IST wall-clock time on an IST day. */
export function istInstant(day: string, time = "00:00"): Date {
  const [h, m] = time.split(":").map(Number);
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, m) - IST_OFFSET_MS);
}

/** Last millisecond of an IST day. */
export function endOfIstDay(day: string): Date {
  return new Date(istInstant(addDays(day, 1)).getTime() - 1);
}

export function addDays(day: string, n: number): string {
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for an IST day. */
export function weekday(day: string): number {
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
}

/** Monday of the IST week containing the day. */
export function weekStart(day: string): string {
  const wd = weekday(day);
  return addDays(day, wd === 0 ? -6 : 1 - wd);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((istInstant(b).getTime() - istInstant(a).getTime()) / 86_400_000);
}

export const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtDay(day: string, withWeekday = true): string {
  const [, mo, d] = day.split("-").map(Number);
  return `${withWeekday ? WEEKDAY_SHORT[weekday(day)] + " " : ""}${d} ${MONTHS[mo - 1]}`;
}

/** "3:30 pm" style, IST. */
export function fmtTime(at: Date | string | number): string {
  const [h, m] = istTime(at).split(":").map(Number);
  const suffix = h >= 12 ? "pm" : "am";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function isWeekend(day: string): boolean {
  const wd = weekday(day);
  return wd === 0 || wd === 6;
}
