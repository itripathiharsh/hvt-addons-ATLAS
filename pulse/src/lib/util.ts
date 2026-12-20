import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export const uid = () => randomUUID();

export function secret(): string {
  const s = process.env.PULSE_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production" || (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY)) {
    throw new Error("PULSE_SECRET must be set in production or Supabase mode.");
  }
  return "pulse-local-demo-secret-change-me";
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const hmac = (s: string, key = secret()) => createHmac("sha256", key).update(s).digest("hex");

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/** A random URL-safe token. Only its sha256 is stored. */
export const newToken = (bytes = 24) => randomBytes(bytes).toString("base64url");

const IST_OFFSET_MS = 330 * 60 * 1000;

/** Calendar day in India (YYYY-MM-DD). Used to round every timestamp that could identify someone. */
export function istDay(d: Date | string = new Date()): string {
  const t = typeof d === "string" ? new Date(d) : d;
  return new Date(t.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export const periodOf = (day: string) => day.slice(0, 7);

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86400000);
}

export function addMonths(period: string, n: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function periodLabel(period: string, long = false): string {
  const [y, m] = period.split("-").map(Number);
  return long ? `${MONTHS[m - 1]} ${y}` : MONTHS[m - 1];
}

export function formatDay(day: string | null | undefined): string {
  if (!day) return "—";
  const [y, m, d] = day.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Deterministic PRNG for the seed. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
