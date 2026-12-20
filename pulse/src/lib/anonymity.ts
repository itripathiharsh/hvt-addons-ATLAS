/**
 * The anonymity rules, as pure functions. Everything that turns responses into numbers goes through here.
 *
 * 1. Minimum group size: a group with fewer than `threshold` responses shows nothing.
 * 2. Combined filters: a filtered group is also hidden if dropping any one filter leaves a parent group
 *    whose difference from this one is 1..threshold-1 responses (otherwise you could subtract to find them).
 * 3. Partitions (a heatmap row, a "by department" table): if the hidden groups add up to fewer than
 *    `threshold` responses, the next-smallest group is hidden too, so the hidden ones can't be worked out
 *    as "total minus everyone shown".
 */
import type { Organisation, TenureBand } from "./db/types";
import { daysBetween, hmac } from "./util";

export const DEFAULT_THRESHOLD = 5;
export const MIN_THRESHOLD = 3;

export const effectiveThreshold = (org: Pick<Organisation, "threshold">) =>
  Math.max(MIN_THRESHOLD, Math.floor(org.threshold || DEFAULT_THRESHOLD));

export function tenureBand(joinedOn: string, onDay: string): TenureBand {
  const days = daysBetween(joinedOn, onDay);
  if (days < 183) return "<6m";
  if (days < 365) return "6-12m";
  if (days < 365 * 3) return "1-3y";
  return "3y+";
}

export const TENURE_BANDS: TenureBand[] = ["<6m", "6-12m", "1-3y", "3y+"];

/** Hashed manager id stored on responses. Can't be reversed without the server secret. */
export const managerKey = (managerPersonId: string | null | undefined) =>
  managerPersonId ? hmac(`manager:${managerPersonId}`).slice(0, 32) : null;

export interface GroupFilters {
  department?: string;
  location?: string;
  tenureBand?: TenureBand;
  managerKey?: string;
}

export const FILTER_KEYS = ["department", "location", "tenureBand", "managerKey"] as const;

export interface Groupable {
  department: string;
  location: string;
  tenureBand: TenureBand;
  managerKey: string | null;
}

export function activeFilters(f: GroupFilters): GroupFilters {
  const out: GroupFilters = {};
  for (const k of FILTER_KEYS) if (f[k]) (out as Record<string, string>)[k] = f[k] as string;
  return out;
}

export function inGroup(row: Groupable, f: GroupFilters): boolean {
  for (const k of FILTER_KEYS) {
    const want = f[k];
    if (want && row[k] !== want) return false;
  }
  return true;
}

export type HiddenReason = "small" | "subtraction";

export interface GroupCheck {
  ok: boolean;
  /** Exact count only when ok. */
  n: number | null;
  reason: HiddenReason | null;
}

/** Rules 1 and 2 for one (possibly combined) filter. */
export function checkGroup(rows: Groupable[], filters: GroupFilters, threshold: number): GroupCheck {
  const f = activeFilters(filters);
  const n = rows.filter((r) => inGroup(r, f)).length;
  if (n < threshold) return { ok: false, n: null, reason: "small" };
  const keys = Object.keys(f) as (keyof GroupFilters)[];
  for (const drop of keys) {
    const parent = { ...f };
    delete parent[drop];
    const pn = rows.filter((r) => inGroup(r, parent)).length;
    const diff = pn - n;
    if (diff > 0 && diff < threshold) return { ok: false, n: null, reason: "subtraction" };
  }
  return { ok: true, n, reason: null };
}

/**
 * Rule 3 for a set of sibling groups that together make up a shown total.
 * Returns the reason each hidden group is hidden; groups not in the map may be shown.
 */
export function partitionHidden(
  groups: { key: string; n: number; check: GroupCheck }[],
  threshold: number,
  protectBySubtraction: boolean,
): Map<string, HiddenReason> {
  const hidden = new Map<string, HiddenReason>();
  for (const g of groups) if (!g.check.ok) hidden.set(g.key, g.check.reason ?? "small");
  if (!protectBySubtraction) return hidden;
  const hiddenNonZero = () => groups.filter((g) => hidden.has(g.key) && g.n > 0);
  const hiddenTotal = () => hiddenNonZero().reduce((s, g) => s + g.n, 0);
  const visible = () => groups.filter((g) => !hidden.has(g.key) && g.n > 0).sort((a, b) => a.n - b.n);
  // Hide the next-smallest visible group whenever hidden non-zero groups sum below threshold OR only 1 non-zero group is hidden
  // (a single hidden sibling can always be recovered as parent - visible siblings, regardless of its size).
  while (hidden.size > 0 && hiddenNonZero().length > 0 && (hiddenTotal() < threshold || hiddenNonZero().length === 1) && visible().length > 0) {
    hidden.set(visible()[0].key, "subtraction");
  }
  return hidden;
}
