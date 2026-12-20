/** Scoring maths. Pure, no data access. */

export interface EnpsResult {
  /** % promoters − % detractors, rounded to a whole number. -100..100 */
  score: number;
  promoters: number;
  passives: number;
  detractors: number;
  n: number;
}

/** eNPS = % promoters (9–10) − % detractors (0–6). Skipped answers are not counted. */
export function enps(values: (number | null | undefined)[]): EnpsResult | null {
  const v = values.filter((x): x is number => typeof x === "number" && x >= 0 && x <= 10);
  if (!v.length) return null;
  const promoters = v.filter((x) => x >= 9).length;
  const detractors = v.filter((x) => x <= 6).length;
  const passives = v.length - promoters - detractors;
  const raw = ((promoters - detractors) / v.length) * 100;
  return { score: Math.round(raw) + 0, promoters, passives, detractors, n: v.length };
}

/** Theme score 0–100 from 1–5 answers: 1 → 0, 3 → 50, 5 → 100. */
export function scaleScore(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && x >= 1 && x <= 5);
  if (!v.length) return null;
  const mean = v.reduce((s, x) => s + x, 0) / v.length;
  return Math.round(((mean - 1) / 4) * 100);
}

/** % favourable (4 or 5) — shown alongside the score. */
export function favourable(values: (number | null | undefined)[]): number | null {
  const v = values.filter((x): x is number => typeof x === "number" && x >= 1 && x <= 5);
  if (!v.length) return null;
  return Math.round((v.filter((x) => x >= 4).length / v.length) * 100);
}

export const delta = (now: number | null, before: number | null) =>
  now === null || before === null ? null : now - before;
