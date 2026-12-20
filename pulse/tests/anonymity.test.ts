import fs from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { freshStore } from "./helpers";
import { getStore } from "@/lib/db";
import type { ResponseRow, TenureBand } from "@/lib/db/types";
import {
  checkGroup,
  effectiveThreshold,
  inGroup,
  managerKey,
  partitionHidden,
  TENURE_BANDS,
  type Groupable,
  type GroupFilters,
} from "@/lib/anonymity";
import { breakdown, groupResults, surveysForPeriod, latestPeriod, teamResults, trend, whatChanged } from "@/lib/results";
import { DEMO_ORG_ID } from "@/lib/seed";
import { sha256 } from "@/lib/util";

const T = 5;
const row = (department: string, location = "Pune", tenureBand: TenureBand = "1-3y", mk: string | null = null): Groupable => ({
  department,
  location,
  tenureBand,
  managerKey: mk,
});

describe("rules (pure)", () => {
  it("the threshold can never go below 3", () => {
    expect(effectiveThreshold({ threshold: 1 })).toBe(3);
    expect(effectiveThreshold({ threshold: 0 })).toBe(5);
    expect(effectiveThreshold({ threshold: 8 })).toBe(8);
  });

  it("hides a group with fewer than 5 responses", () => {
    const rows = [...Array(4)].map(() => row("Finance"));
    expect(checkGroup(rows, { department: "Finance" }, T)).toEqual({ ok: false, n: null, reason: "small" });
    rows.push(row("Finance"));
    expect(checkGroup(rows, { department: "Finance" }, T)).toMatchObject({ ok: true, n: 5 });
  });

  it("hides a combined filter that narrows to fewer than 5, even when each filter alone is big", () => {
    const rows = [
      ...[...Array(10)].map(() => row("Engineering", "Bengaluru")),
      ...[...Array(3)].map(() => row("Engineering", "Pune")),
      ...[...Array(10)].map(() => row("Sales", "Pune")),
    ];
    expect(checkGroup(rows, { department: "Engineering" }, T).ok).toBe(true);
    expect(checkGroup(rows, { location: "Pune" }, T).ok).toBe(true);
    expect(checkGroup(rows, { department: "Engineering", location: "Pune" }, T).ok).toBe(false);
  });

  it("hides a group that could be worked out by subtracting it from a parent group", () => {
    // Engineering = 12; Engineering + Pune = 9 → the other 3 could be found by subtraction.
    const rows = [
      ...[...Array(9)].map(() => row("Engineering", "Pune")),
      ...[...Array(3)].map(() => row("Engineering", "Bengaluru")),
      ...[...Array(20)].map(() => row("Sales", "Pune")),
    ];
    expect(checkGroup(rows, { department: "Engineering", location: "Pune" }, T)).toMatchObject({ ok: false, reason: "subtraction" });
  });

  it("hides the next-smallest sibling when hidden groups add up to fewer than 5", () => {
    const groups = [
      { key: "A", n: 20, check: { ok: true, n: 20, reason: null } },
      { key: "B", n: 8, check: { ok: true, n: 8, reason: null } },
      { key: "C", n: 3, check: { ok: false, n: null, reason: "small" as const } },
    ];
    const hidden = partitionHidden(groups, T, true);
    expect(hidden.get("C")).toBe("small");
    expect(hidden.get("B")).toBe("subtraction");
    expect(hidden.has("A")).toBe(false);
    expect(partitionHidden(groups, T, false).has("B")).toBe(false);
  });
});

describe("results on the seeded company (server-side queries)", () => {
  let orgId = DEMO_ORG_ID;
  let rows: ResponseRow[] = [];
  let surveyIds: string[] = [];
  let departments: string[] = [];
  let locations: string[] = [];
  let managerKeys: string[] = [];

  beforeAll(async () => {
    freshStore("anon");
    const store = getStore();
    const period = (await latestPeriod(orgId))!;
    surveyIds = (await surveysForPeriod(orgId, period)).map((s) => s.id);
    rows = (await store.all("responses")).filter((r) => surveyIds.includes(r.surveyId));
    const people = await store.all("people", { orgId });
    departments = [...new Set(people.map((p) => p.department))];
    locations = [...new Set(people.map((p) => p.location))];
    managerKeys = [...new Set(people.map((p) => managerKey(p.managerPersonId)).filter((x): x is string => !!x))];
  });

  it("the seed has one department deliberately under the threshold", async () => {
    const fin = rows.filter((r) => r.department === "Finance & People").length;
    expect(fin).toBeGreaterThan(0);
    expect(fin).toBeLessThan(T);
    const r = await groupResults(orgId, surveyIds, { department: "Finance & People" });
    expect(r.ok).toBe(false);
  });

  it("no filter combination returns results for fewer than 5 responses", async () => {
    const opt = <X,>(xs: X[]) => [undefined, ...xs];
    let checked = 0;
    let shown = 0;
    for (const department of opt(departments))
      for (const location of opt(locations))
        for (const tenureBand of opt(TENURE_BANDS))
          for (const mk of opt(managerKeys)) {
            const f: GroupFilters = { department, location, tenureBand, managerKey: mk };
            const r = await groupResults(orgId, surveyIds, f);
            const actual = rows.filter((x) => inGroup(x, f)).length;
            checked++;
            if (actual < T) expect(r.ok, JSON.stringify(f)).toBe(false);
            if (r.ok) {
              shown++;
              expect(r.n).toBe(actual);
              expect(r.n).toBeGreaterThanOrEqual(T);
              expect(r.comments.length === 0 || r.n >= T).toBe(true);
            } else {
              // Nothing at all comes back for a hidden group: no scores, no comments, no count.
              expect(Object.keys(r).sort()).toEqual(["ok", "reason"]);
            }
          }
    expect(checked).toBeGreaterThan(200);
    expect(shown).toBeGreaterThan(0);
  });

  it("no shown filtered group can be subtracted from a shown parent to reveal fewer than 5", async () => {
    const keys = ["department", "location", "tenureBand"] as const;
    for (const department of [undefined, ...departments])
      for (const location of [undefined, ...locations])
        for (const tenureBand of [undefined, ...TENURE_BANDS]) {
          const f: GroupFilters = { department, location, tenureBand };
          const r = await groupResults(orgId, surveyIds, f);
          if (!r.ok) continue;
          for (const k of keys) {
            if (!f[k]) continue;
            const parent = { ...f, [k]: undefined };
            const pr = await groupResults(orgId, surveyIds, parent);
            if (!pr.ok) continue;
            const diff = pr.n - r.n;
            expect(diff === 0 || diff >= T, `${JSON.stringify(f)} vs parent`).toBe(true);
          }
        }
  });

  it("the heatmap greys out small groups, and hidden cells always total 5 or more", async () => {
    for (const by of ["department", "location", "tenureBand"] as const) {
      const b = await breakdown(orgId, surveyIds, by);
      for (const c of b.columns) {
        const actual = rows.filter((x) => x[by] === c.group).length;
        if (actual < T) expect(c.hidden, `${by}=${c.group}`).not.toBeNull();
        if (c.hidden) {
          expect(c.n).toBeNull();
          expect(c.engagement).toBeNull();
          expect(c.enps).toBeNull();
          expect(c.themes).toEqual({});
        } else expect(c.n!).toBeGreaterThanOrEqual(T);
      }
      const hiddenTotal = b.columns.filter((c) => c.hidden).reduce((s, c) => s + rows.filter((x) => x[by] === c.group).length, 0);
      expect(hiddenTotal === 0 || hiddenTotal >= T, by).toBe(true);
    }
  });

  it("a single-department view can't show a department the heatmap had to hide", async () => {
    const b = await breakdown(orgId, surveyIds, "department");
    for (const c of b.columns) {
      const r = await groupResults(orgId, surveyIds, { department: c.group });
      expect(r.ok).toBe(!c.hidden);
    }
  });

  it("trends and 'what changed' apply the threshold to every period and group", async () => {
    const period = (await latestPeriod(orgId))!;
    for (const d of departments) {
      for (const p of await trend(orgId, period, 6, { department: d })) {
        if (p.hidden) expect(p.enps).toBeNull();
        else if (p.n !== null) expect(p.n).toBeGreaterThanOrEqual(T);
      }
    }
    const movers = await whatChanged(orgId, period);
    expect(movers.some((m) => m.group === "Finance & People")).toBe(false);
  });

  it("manager team results obey the threshold", async () => {
    const store = getStore();
    const managers = [...new Set((await store.all("people", { orgId })).map((p) => p.managerPersonId).filter((x): x is string => !!x))];
    for (const m of managers) {
      const r = await teamResults(orgId, m, surveyIds);
      const actual = rows.filter((x) => x.managerKey === managerKey(m)).length;
      if (actual < T) expect(r.ok).toBe(false);
      if (r.ok) expect(r.n).toBeGreaterThanOrEqual(T);
    }
  });

  it("onboarding and exit surveys obey the threshold too", async () => {
    const store = getStore();
    const exit = (await store.all("surveys", { orgId, kind: "exit" }))[0];
    const n = (await store.all("responses", { surveyId: exit.id })).length;
    expect(n).toBeLessThan(T);
    expect((await groupResults(orgId, [exit.id])).ok).toBe(false);
  });
});

describe("responses have no link to a person", () => {
  beforeAll(() => {
    freshStore("link");
  });

  const ALLOWED = ["department", "id", "location", "managerKey", "submittedOn", "surveyId", "tenureBand"];

  it("response rows carry only coarse attributes", async () => {
    const store = getStore();
    const responses = await store.all("responses");
    expect(responses.length).toBeGreaterThan(100);
    for (const r of responses) expect(Object.keys(r).sort()).toEqual(ALLOWED);
    for (const a of (await store.all("answers")).slice(0, 500))
      expect(Object.keys(a).sort()).toEqual(["id", "questionId", "responseId", "valueChoice", "valueNum", "valueText"]);
  });

  it("no response or answer value equals a person id, email, participation id or token hash", async () => {
    const store = getStore();
    const people = await store.all("people");
    const parts = await store.all("participation");
    const forbidden = new Set<string>([
      ...people.flatMap((p) => [p.id, p.email, p.externalRef ?? "", p.name]),
      ...parts.flatMap((p) => [p.id, ...p.tokens.map((t) => t.hash)]),
    ]);
    forbidden.delete("");
    for (const r of await store.all("responses")) for (const v of Object.values(r)) expect(forbidden.has(String(v))).toBe(false);
    for (const a of await store.all("answers")) {
      expect(forbidden.has(a.responseId)).toBe(false);
      for (const p of people) if (a.valueText) expect(a.valueText.includes(p.email)).toBe(false);
    }
  });

  it("manager keys are hashed, not person ids", async () => {
    const store = getStore();
    const ids = new Set((await store.all("people")).map((p) => p.id));
    for (const r of await store.all("responses")) if (r.managerKey) expect(ids.has(r.managerKey)).toBe(false);
  });

  it("submission timestamps are rounded to the day (responses and participation)", async () => {
    const store = getStore();
    for (const r of await store.all("responses")) expect(r.submittedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const p of await store.all("participation")) if (p.respondedOn) expect(p.respondedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("answering through a link stores a response that can't be traced back", async () => {
    const { submitAnswers, resolveToken } = await import("@/lib/surveys");
    const store = getStore();
    const msg = (await store.all("outbox")).find((m) => m.kind === "invite")!;
    const token = msg.link.split("/a/")[1];
    const before = await store.all("responses");
    const p = (await store.findParticipationByTokenHash(sha256(token)))!;
    const link = await resolveToken(token);
    expect(link.state).toBe("ok");
    if (link.state !== "ok") return;
    const values: Record<string, number | string> = {};
    for (const q of link.questions) {
      if (q.kind === "nps") values[q.id] = 9;
      if (q.kind === "scale5") values[q.id] = 4;
      if (q.kind === "text") values[q.id] = "Pune Wi-Fi is better now.";
    }
    expect(await submitAnswers(token, values)).toEqual({ ok: true });
    const after = await store.all("responses");
    expect(after.length).toBe(before.length + 1);
    const added = after.filter((r) => !before.some((b) => b.id === r.id));
    expect(added).toHaveLength(1);
    const r = added[0];
    expect(Object.keys(r).sort()).toEqual(ALLOWED);
    expect(JSON.stringify(r)).not.toContain(p.personId);
    expect(JSON.stringify(r)).not.toContain(p.id);
    expect(JSON.stringify(r)).not.toContain(token);
    // Participation knows THAT they answered, not what.
    const p2 = (await store.get("participation", p.id))!;
    expect(p2.responded).toBe(true);
    expect(p2.respondedOn).toBe(r.submittedOn);
    expect(Object.keys(p2)).not.toContain("responseId");
    // The link works once.
    expect((await submitAnswers(token, values)).ok).toBe(false);
    expect((await resolveToken(token)).state).toBe("used");
  });

  it("the raw API key and raw answer tokens are never stored", async () => {
    const { createApiKey } = await import("@/lib/apikeys");
    const { raw } = await createApiKey(DEMO_ORG_ID, "Atlas test");
    const store = getStore();
    const keys = await store.all("api_keys");
    expect(JSON.stringify(keys)).not.toContain(raw);
    expect(keys.some((k) => k.hash === sha256(raw))).toBe(true);
    const parts = JSON.stringify(await store.all("participation"));
    const msg = (await store.all("outbox"))[0];
    expect(parts).not.toContain(msg.link.split("/a/")[1]);
  });
});

describe("only the results module reads raw responses", () => {
  const SRC = path.resolve("src");
  const files: string[] = [];
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
    }
  };
  walk(SRC);

  it("no page, route or component touches the responses or answers tables", () => {
    // Allowed: the results module (threshold applied), the adapters, the seed, and two write/delete-only paths.
    const allowed = new Set(
      ["lib/results.ts", "lib/db/local.ts", "lib/db/supabase.ts", "lib/db/types.ts", "lib/db/store.ts", "lib/seed.ts", "lib/surveys.ts"].map((f) => path.join(SRC, f)),
    );
    const offenders = files.filter((f) => {
      if (allowed.has(f)) return false;
      return /["'](responses|answers)["']/.test(fs.readFileSync(f, "utf8"));
    });
    expect(offenders).toEqual([]);
  });

  it("surveys.ts only reads responses to delete them for retention", () => {
    const src = fs.readFileSync(path.join(SRC, "lib/surveys.ts"), "utf8");
    const reads = src.match(/all\("responses"\)|all\("answers"\)/g) ?? [];
    expect(reads.length).toBe(1);
    expect(src).toMatch(/Retention is the one other place/);
  });
});

describe("Supabase schema", () => {
  const sql = fs
    .readdirSync("supabase/migrations")
    .sort()
    .map((f) => fs.readFileSync(path.join("supabase/migrations", f), "utf8"))
    .join("\n");

  const tableBody = (name: string) => {
    const m = new RegExp(`create table (?:if not exists )?(?:public\\.)?${name}\\s*\\(([\\s\\S]*?)\\n\\);`, "i").exec(sql);
    if (!m) throw new Error(`table ${name} not found`);
    return m[1];
  };

  it("responses and answers have no user id, person id, email or token", () => {
    for (const t of ["responses", "answers"]) {
      const body = tableBody(t).toLowerCase();
      for (const bad of ["user_id", "person_id", "email", "token", "participation_id", "profile_id"]) expect(body).not.toContain(bad);
    }
    expect(tableBody("responses")).toMatch(/submitted_on\s+date/i);
  });

  it("RLS is on and nobody but the service role can read raw responses", () => {
    for (const t of ["responses", "answers", "participation", "people", "api_keys"])
      expect(sql).toMatch(new RegExp(`alter table (?:public\\.)?${t}\\s+enable row level security`, "i"));
    expect(sql).not.toMatch(/create policy[^;]*on (?:public\.)?responses[^;]*for (select|all)/i);
    expect(sql).not.toMatch(/create policy[^;]*on (?:public\.)?answers[^;]*for (select|all)/i);
    expect(sql).toMatch(/revoke all on (?:public\.)?responses\s+from anon, authenticated/i);
  });
});
