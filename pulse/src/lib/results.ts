/**
 * The ONLY module that reads raw `responses` and `answers`. Everything it returns has the
 * minimum-group-size rules from ./anonymity applied. Nothing here returns a row, an id or a timestamp
 * for an individual response. tests/anonymity.test.ts checks this file is the only reader.
 */
import { getStore } from "./db";
import type { AnswerRow, Organisation, Question, ResponseRow, Survey, Theme } from "./db/types";
import {
  activeFilters,
  checkGroup,
  effectiveThreshold,
  FILTER_KEYS,
  inGroup,
  managerKey,
  partitionHidden,
  TENURE_BANDS,
  type GroupCheck,
  type GroupFilters,
  type HiddenReason,
} from "./anonymity";
import { enps, favourable, scaleScore, type EnpsResult } from "./scoring";
import { SCORED_THEMES } from "./library";
import { addMonths, istDay } from "./util";

export interface ThemeScore {
  theme: Theme;
  score: number;
  favourable: number | null;
}

export interface QuestionResult {
  questionId: string;
  theme: Theme;
  kind: Question["kind"];
  text: Question["text"];
  answered: number;
  score: number | null;
  enps: EnpsResult | null;
  distribution: { label: string; count: number }[];
}

export interface Comment {
  theme: Theme;
  questionId: string;
  question: string;
  text: string;
  period: string;
}

export type GroupResult =
  | { ok: false; reason: HiddenReason }
  | {
      ok: true;
      n: number;
      enps: EnpsResult | null;
      engagement: number | null;
      themes: ThemeScore[];
      questions: QuestionResult[];
      comments: Comment[];
    };

interface Loaded {
  org: Organisation;
  threshold: number;
  surveys: Survey[];
  questions: Map<string, Question>;
  rows: ResponseRow[];
  answersByResponse: Map<string, AnswerRow[]>;
  surveyOfResponse: Map<string, string>;
}

async function load(orgId: string, surveyIds: string[]): Promise<Loaded> {
  const store = getStore();
  const org = await store.get("organisations", orgId);
  if (!org) throw new Error("Organisation not found");
  const allSurveys = await store.all("surveys", { orgId });
  const ids = new Set(surveyIds.filter((id) => allSurveys.some((s) => s.id === id)));
  const surveys = allSurveys.filter((s) => ids.has(s.id));
  const questions = new Map((await store.all("questions")).filter((q) => q.orgId === null || q.orgId === orgId).map((q) => [q.id, q]));
  // While a survey is open, today's answers are held back until tomorrow (IST). Otherwise someone
  // watching the dashboard could compare it before and after one person answers and read that
  // person's answers off the difference. The response rate (participation) still updates live.
  const today = istDay();
  const openIds = new Set(surveys.filter((s) => s.status === "open").map((s) => s.id));
  const rows = (await store.all("responses")).filter((r) => ids.has(r.surveyId) && !(openIds.has(r.surveyId) && r.submittedOn >= today));
  const rowIds = new Set(rows.map((r) => r.id));
  const answersByResponse = new Map<string, AnswerRow[]>();
  for (const a of await store.all("answers")) {
    if (!rowIds.has(a.responseId)) continue;
    const list = answersByResponse.get(a.responseId) ?? [];
    list.push(a);
    answersByResponse.set(a.responseId, list);
  }
  const surveyOfResponse = new Map(rows.map((r) => [r.id, r.surveyId]));
  return { org, threshold: effectiveThreshold(org), surveys, questions, rows, answersByResponse, surveyOfResponse };
}

/**
 * Rules 1 + 2 (checkGroup) and rule 3 for every filtered dimension: with the other filters held fixed,
 * this group's value must not be hidden in its own partition. So a single-department view can never
 * show something the heatmap had to hide.
 */
function safeCheck(L: Loaded, filters: GroupFilters): GroupCheck {
  const f = activeFilters(filters);
  const check = safeCheckRows(L, f);
  if (!check.ok) return check;
  // Several surveys in one scope (two fortnightly pulses in a month, a pulse plus an eNPS survey):
  // the same person can answer each of them, so counting responses would let 3 people answering
  // twice pass a threshold of 5. Every survey that contributes to the group must be safe on its own.
  const contributing = [...new Set(L.rows.filter((r) => inGroup(r, f)).map((r) => r.surveyId))];
  if (contributing.length > 1) {
    for (const sid of contributing) {
      const per = safeCheckRows({ ...L, rows: L.rows.filter((r) => r.surveyId === sid) }, f);
      if (!per.ok) return per;
    }
  }
  return check;
}

/** At least this many different people gave these responses: one person answers each survey at most once. */
function peopleLowerBound(L: Loaded, responseIds: Iterable<string>): number {
  const perSurvey = new Map<string, number>();
  for (const id of responseIds) {
    const sid = L.surveyOfResponse.get(id) ?? "";
    perSurvey.set(sid, (perSurvey.get(sid) ?? 0) + 1);
  }
  return Math.max(0, ...perSurvey.values());
}

function safeCheckRows(L: Loaded, f: GroupFilters): GroupCheck {
  const check = checkGroup(L.rows, f, L.threshold);
  if (!check.ok) return check;
  const dims = (Object.keys(f) as (keyof GroupFilters)[]).filter((k) => k !== "managerKey");
  if (!dims.length) return check;

  // Single-dim Rule 3 check for every active dim, plus fixed-point 2D/multi-D matrix suppression
  // so hiding a sibling cell on one axis also suppresses exposed complements on the other axis.
  if (L.org.protectBySubtraction && dims.length >= 2) {
    const dimVals = new Map<keyof GroupFilters, string[]>();
    for (const d of dims) {
      dimVals.set(d, [...new Set(L.rows.map((r) => r[d]).filter((v): v is NonNullable<typeof v> => !!v))]);
    }
    const keyOf = (gf: GroupFilters) => dims.map((d) => `${d}=${gf[d] ?? ""}`).join("|");
    // Enumerate all cells across the active dimensions that exist in rows (or equal f)
    const cells = new Map<string, GroupFilters>();
    const combos: GroupFilters[] = [{}];
    for (const d of dims) {
      const vals = dimVals.get(d) ?? [];
      const next: GroupFilters[] = [];
      for (const c of combos) for (const v of vals) next.push({ ...c, [d]: v });
      combos.length = 0;
      combos.push(...next);
    }
    for (const c of combos) cells.set(keyOf(c), c);
    const suppressed = new Map<string, HiddenReason>();
    const counts = new Map<string, number>();
    for (const [k, c] of cells) {
      const gc = checkGroup(L.rows, c, L.threshold);
      const n = L.rows.filter((r) => inGroup(r, c)).length;
      counts.set(k, n);
      if (n > 0 && !gc.ok) suppressed.set(k, gc.reason ?? "small");
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (const d of dims) {
        const otherDims = dims.filter((x) => x !== d);
        const slices = new Map<string, { key: string; n: number; check: GroupCheck }[]>();
        for (const [k, c] of cells) {
          const sk = otherDims.map((od) => `${od}=${c[od] ?? ""}`).join("|");
          const list = slices.get(sk) ?? [];
          const n = counts.get(k) ?? 0;
          const reason = suppressed.get(k) ?? null;
          list.push({ key: k, n, check: reason ? { ok: false, n: null, reason } : { ok: true, n, reason: null } });
          slices.set(sk, list);
        }
        for (const grp of slices.values()) {
          const hid = partitionHidden(grp, L.threshold, true);
          for (const [ck, reason] of hid) {
            if (!suppressed.has(ck)) {
              suppressed.set(ck, reason);
              changed = true;
            }
          }
        }
      }
    }
    const fKey = keyOf(f);
    const fReason = suppressed.get(fKey);
    if (fReason) return { ok: false, n: null, reason: fReason };
  }

  for (const dim of FILTER_KEYS.filter((k) => k !== "managerKey")) {
    const value = f[dim];
    if (!value) continue;
    const others = { ...f };
    delete others[dim];
    const values = [...new Set(L.rows.map((r) => r[dim]).filter((v): v is NonNullable<typeof v> => !!v))];
    const siblings = values.map((v) => {
      const sf = { ...others, [dim]: v } as GroupFilters;
      return { key: String(v), n: L.rows.filter((r) => inGroup(r, sf)).length, check: checkGroup(L.rows, sf, L.threshold) };
    });
    const reason = partitionHidden(siblings, L.threshold, L.org.protectBySubtraction).get(String(value));
    if (reason) return { ok: false, n: null, reason };
  }
  return check;
}

function compute(L: Loaded, rows: ResponseRow[], check: GroupCheck, withDetail: boolean): GroupResult {
  if (!check.ok) return { ok: false, reason: check.reason ?? "small" };
  const answers = rows.flatMap((r) => L.answersByResponse.get(r.id) ?? []);
  const byQ = new Map<string, AnswerRow[]>();
  for (const a of answers) {
    const list = byQ.get(a.questionId) ?? [];
    list.push(a);
    byQ.set(a.questionId, list);
  }
  const npsValues: number[] = [];
  const npsRespIds = new Set<string>();
  const themeValues = new Map<Theme, number[]>();
  const themeRespIds = new Map<Theme, Set<string>>();
  const scaleAll: number[] = [];
  const scaleAllRespIds = new Set<string>();
  const questions: QuestionResult[] = [];
  const comments: Comment[] = [];
  const surveyPeriod = new Map(L.surveys.map((s) => [s.id, s.period]));
  const rowSurvey = new Map(rows.map((r) => [r.id, r.surveyId]));

  for (const [qid, list] of byQ) {
    const q = L.questions.get(qid);
    if (!q) continue;
    const respCount = peopleLowerBound(L, new Set(list.map((a) => a.responseId)));
    // Enforce minimum threshold per question so skipped optional items never leak < threshold answers.
    if (respCount < L.threshold) continue;
    const nums = list.map((a) => a.valueNum).filter((v): v is number => v !== null);
    let distribution: { label: string; count: number }[] = [];
    if (q.kind === "nps" && q.theme === "enps") {
      npsValues.push(...nums);
      for (const a of list) if (a.valueNum !== null) npsRespIds.add(a.responseId);
    }
    if (q.kind === "scale5") {
      const arr = themeValues.get(q.theme) ?? [];
      arr.push(...nums);
      themeValues.set(q.theme, arr);
      const tset = themeRespIds.get(q.theme) ?? new Set<string>();
      for (const a of list) if (a.valueNum !== null) tset.add(a.responseId);
      themeRespIds.set(q.theme, tset);
      if (SCORED_THEMES.includes(q.theme)) {
        scaleAll.push(...nums);
        for (const a of list) if (a.valueNum !== null) scaleAllRespIds.add(a.responseId);
      }
      distribution = [1, 2, 3, 4, 5].map((v) => ({ label: String(v), count: nums.filter((x) => x === v).length }));
    }
    if (q.kind === "nps") distribution = Array.from({ length: 11 }, (_, v) => ({ label: String(v), count: nums.filter((x) => x === v).length }));
    if (q.kind === "single" || q.kind === "multi") {
      const counts = new Map<string, number>();
      for (const o of q.options ?? []) counts.set(o.en, 0);
      for (const a of list) for (const c of a.valueChoice ?? []) counts.set(c, (counts.get(c) ?? 0) + 1);
      distribution = [...counts].map(([label, count]) => ({ label, count }));
    }
    if (q.kind === "text" && withDetail) {
      for (const a of list) {
        if (!a.valueText) continue;
        comments.push({
          theme: q.theme,
          questionId: qid,
          question: q.text.en,
          text: a.valueText,
          period: surveyPeriod.get(rowSurvey.get(a.responseId) ?? "") ?? "",
        });
      }
    }
    questions.push({
      questionId: qid,
      theme: q.theme,
      kind: q.kind,
      text: q.text,
      answered: list.length,
      score: q.kind === "scale5" ? scaleScore(nums) : null,
      enps: q.kind === "nps" ? enps(nums) : null,
      distribution,
    });
  }

  const themes: ThemeScore[] = [...themeValues]
    .filter(([theme]) => peopleLowerBound(L, themeRespIds.get(theme) ?? []) >= L.threshold)
    .map(([theme, v]) => ({ theme, score: scaleScore(v) ?? 0, favourable: favourable(v) }))
    .sort((a, b) => SCORED_THEMES.indexOf(a.theme) - SCORED_THEMES.indexOf(b.theme));

  // Newest period first; within a period the order is shuffled (nothing to sort by, on purpose).
  comments.sort((a, b) => b.period.localeCompare(a.period) || Math.random() - 0.5);

  return {
    ok: true,
    n: check.n!,
    enps: peopleLowerBound(L, npsRespIds) >= L.threshold ? enps(npsValues) : null,
    engagement: peopleLowerBound(L, scaleAllRespIds) >= L.threshold ? scaleScore(scaleAll) : null,
    themes,
    questions: withDetail ? questions : [],
    comments: withDetail ? comments : [],
  };
}

/** Results for one group (any combination of filters). Hidden unless the group is large enough. */
export async function groupResults(orgId: string, surveyIds: string[], filters: GroupFilters = {}): Promise<GroupResult> {
  const L = await load(orgId, surveyIds);
  return compute(L, L.rows.filter((r) => inGroup(r, filters)), safeCheck(L, filters), true);
}

export type BreakdownBy = "department" | "location" | "tenureBand";

export interface BreakdownColumn {
  group: string;
  hidden: HiddenReason | null;
  n: number | null;
  enps: number | null;
  engagement: number | null;
  themes: Partial<Record<Theme, number>>;
}

/** A heatmap / "by group" table. Every cell obeys the threshold, and the partition rule. */
export async function breakdown(
  orgId: string,
  surveyIds: string[],
  by: BreakdownBy,
  baseFilters: GroupFilters = {},
): Promise<{ overall: GroupResult; columns: BreakdownColumn[]; threshold: number }> {
  const L = await load(orgId, surveyIds);
  const overallCheck = safeCheck(L, baseFilters);
  const overall = compute(L, L.rows.filter((r) => inGroup(r, baseFilters)), overallCheck, false);
  const values = await groupValues(orgId, by);
  const groups = values.map((value) => {
    const f = { ...baseFilters, [by]: value } as GroupFilters;
    const rows = L.rows.filter((r) => inGroup(r, f));
    return { key: value, n: rows.length, rows, check: safeCheck(L, f) };
  });
  const columns: BreakdownColumn[] = groups.map((g) => {
    const reason = g.check.ok ? null : (g.check.reason ?? "small");
    if (reason || !overallCheck.ok) return { group: g.key, hidden: reason ?? "small", n: null, enps: null, engagement: null, themes: {} };
    const r = compute(L, g.rows, g.check, false);
    if (!r.ok) return { group: g.key, hidden: r.reason, n: null, enps: null, engagement: null, themes: {} };
    return {
      group: g.key,
      hidden: null,
      n: r.n,
      enps: r.enps?.score ?? null,
      engagement: r.engagement,
      themes: Object.fromEntries(r.themes.map((t) => [t.theme, t.score])),
    };
  });
  return { overall, columns, threshold: L.threshold };
}

async function groupValues(orgId: string, by: BreakdownBy): Promise<string[]> {
  if (by === "tenureBand") return TENURE_BANDS;
  const people = await getStore().all("people", { orgId });
  return [...new Set(people.map((p) => (by === "department" ? p.department : p.location)))].sort();
}

/** Pulse/eNPS surveys that belong to a month. */
export async function surveysForPeriod(orgId: string, period: string): Promise<Survey[]> {
  return (await getStore().all("surveys", { orgId })).filter(
    (s) => (s.kind === "pulse" || s.kind === "enps") && s.period === period && s.status !== "draft" && s.status !== "scheduled",
  );
}

export async function latestPeriod(orgId: string): Promise<string | null> {
  const periods = (await getStore().all("surveys", { orgId }))
    .filter((s) => (s.kind === "pulse" || s.kind === "enps") && (s.status === "open" || s.status === "closed"))
    .map((s) => s.period)
    .sort();
  return periods.at(-1) ?? null;
}

export interface TrendPoint {
  period: string;
  hidden: HiddenReason | null;
  n: number | null;
  enps: number | null;
  engagement: number | null;
  themes: Partial<Record<Theme, number>>;
}

/** The last `count` monthly periods up to `period`, each one threshold-checked on its own. */
export async function trend(orgId: string, period: string, count = 6, filters: GroupFilters = {}): Promise<TrendPoint[]> {
  const out: TrendPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const p = addMonths(period, -i);
    const surveys = await surveysForPeriod(orgId, p);
    if (!surveys.length) {
      out.push({ period: p, hidden: null, n: null, enps: null, engagement: null, themes: {} });
      continue;
    }
    const r = await groupResults(orgId, surveys.map((s) => s.id), filters);
    out.push(
      r.ok
        ? { period: p, hidden: null, n: r.n, enps: r.enps?.score ?? null, engagement: r.engagement, themes: Object.fromEntries(r.themes.map((t) => [t.theme, t.score])) }
        : { period: p, hidden: r.reason, n: null, enps: null, engagement: null, themes: {} },
    );
  }
  return out;
}

/** A manager's own team. Same threshold rules, keyed by the hashed manager id on responses. */
export async function teamResults(orgId: string, managerPersonId: string, surveyIds: string[]) {
  const key = managerKey(managerPersonId);
  if (!key) return { ok: false as const, reason: "small" as HiddenReason };
  return groupResults(orgId, surveyIds, { managerKey: key });
}

export interface Mover {
  label: string;
  theme: Theme | "enps";
  group: string | null;
  delta: number;
  now: number;
}

/** Biggest rises and drops between two periods, only for groups that pass the threshold in both. */
export async function whatChanged(orgId: string, period: string): Promise<Mover[]> {
  const prev = addMonths(period, -1);
  const [a, b] = await Promise.all([surveysForPeriod(orgId, prev), surveysForPeriod(orgId, period)]);
  if (!a.length || !b.length) return [];
  const [before, now] = await Promise.all([
    breakdown(orgId, a.map((s) => s.id), "department"),
    breakdown(orgId, b.map((s) => s.id), "department"),
  ]);
  const movers: Mover[] = [];
  if (before.overall.ok && now.overall.ok) {
    for (const t of now.overall.themes) {
      const old = before.overall.themes.find((x) => x.theme === t.theme);
      if (old) movers.push({ label: t.theme, theme: t.theme, group: null, delta: t.score - old.score, now: t.score });
    }
    if (now.overall.enps && before.overall.enps)
      movers.push({ label: "eNPS", theme: "enps", group: null, delta: now.overall.enps.score - before.overall.enps.score, now: now.overall.enps.score });
  }
  for (const col of now.columns) {
    const old = before.columns.find((c) => c.group === col.group);
    if (!old || col.hidden || old.hidden) continue;
    for (const [theme, score] of Object.entries(col.themes) as [Theme, number][]) {
      const o = old.themes[theme];
      if (o !== undefined) movers.push({ label: theme, theme, group: col.group, delta: score - o, now: score });
    }
  }
  return movers.filter((m) => m.delta !== 0).sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
}
