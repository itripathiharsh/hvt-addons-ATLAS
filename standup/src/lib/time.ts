// Time helpers. Everything is computed in an IANA timezone with Intl, no libraries.

export const DEFAULT_TZ = "Asia/Kolkata";

export interface LocalParts {
  day: string; // YYYY-MM-DD
  minutes: number; // minutes since local midnight
  weekday: number; // ISO 1 = Mon … 7 = Sun
  hhmm: string;
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
      hourCycle: "h23",
    });
    fmtCache.set(tz, f);
  }
  return f;
}

const WD: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export function localParts(now: Date, tz: string = DEFAULT_TZ): LocalParts {
  const parts = Object.fromEntries(fmt(tz).formatToParts(now).map((p) => [p.type, p.value]));
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: hour * 60 + minute,
    weekday: WD[parts.weekday as string] ?? 1,
    hhmm: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

export function parseHHMM(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** ISO weekday for a YYYY-MM-DD date. */
export function weekdayOf(day: string): number {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Converts a local wall-clock time in tz on a given day to a UTC Date. */
export function zonedToUtc(day: string, hhmm: string, tz: string): Date {
  const guess = new Date(`${day}T${hhmm}:00Z`);
  // Offset = local - utc at the guessed instant; correct once (and again for DST edges).
  for (let i = 0; i < 2; i++) {
    const p = localParts(guess, tz);
    const localAsUtc = Date.parse(`${p.day}T${p.hhmm}:00Z`);
    const want = Date.parse(`${day}T${hhmm}:00Z`);
    guess.setTime(guess.getTime() + (want - localAsUtc));
  }
  return guess;
}

export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-IN", { ...opts, timeZone: "UTC" });
}

export function formatTime(iso: string, tz: string = DEFAULT_TZ): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: tz });
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

export function tzLabel(tz: string): string {
  if (tz === "Asia/Kolkata") return "IST";
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date());
  return p.find((x) => x.type === "timeZoneName")?.value ?? tz;
}

/** The latest Mon–Fri on or before this day (Sat/Sun roll back to Friday). */
export function latestWeekday(day: string): string {
  const wd = weekdayOf(day);
  return wd <= 5 ? day : addDays(day, -(wd - 5));
}

/** The next Mon–Fri strictly after this day. */
export function nextWeekday(day: string): string {
  let d = addDays(day, 1);
  while (weekdayOf(d) > 5) d = addDays(d, 1);
  return d;
}
