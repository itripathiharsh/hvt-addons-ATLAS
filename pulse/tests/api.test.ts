import { beforeAll, describe, expect, it } from "vitest";
import { freshStore } from "./helpers";
import { createApiKey, revokeApiKey } from "@/lib/apikeys";
import { getMe, getOpenSurveys, getSummary, postExit, postOnboarding, putPerson } from "@/lib/api";
import { getStore } from "@/lib/db";
import { DEMO_ORG_ID } from "@/lib/seed";
import { addDays, istDay } from "@/lib/util";
import { resolveToken } from "@/lib/surveys";

const BASE = "http://localhost:3103";
let key = "";

const req = (path: string, init: RequestInit = {}, auth = key) =>
  new Request(`${BASE}${path}`, {
    ...init,
    headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), "content-type": "application/json", ...(init.headers ?? {}) },
  });

beforeAll(async () => {
  freshStore("api");
  key = (await createApiKey(DEMO_ORG_ID, "Atlas")).raw;
});

describe("auth", () => {
  it("rejects missing, malformed and unknown keys", async () => {
    expect((await getMe(req("/api/v1/me", {}, ""))).status).toBe(401);
    expect((await getMe(req("/api/v1/me", {}, "sk_live_nope"))).status).toBe(401);
    expect((await getMe(req("/api/v1/me", {}, "pu_live_doesnotexist000000000"))).status).toBe(401);
  });

  it("accepts a pu_live_ key and returns the org", async () => {
    expect(key.startsWith("pu_live_")).toBe(true);
    const res = await getMe(req("/api/v1/me"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ product: "pulse", org: { id: DEMO_ORG_ID }, threshold: 5 });
  });

  it("stops accepting a revoked key", async () => {
    const extra = await createApiKey(DEMO_ORG_ID, "temp");
    expect((await getMe(req("/api/v1/me", {}, extra.raw))).status).toBe(200);
    await revokeApiKey(DEMO_ORG_ID, extra.key.id);
    expect((await getMe(req("/api/v1/me", {}, extra.raw))).status).toBe(401);
  });
});

describe("GET /api/v1/summary", () => {
  it("returns eNPS, trend, themes and departments with the threshold applied", async () => {
    const res = await getSummary(req("/api/v1/summary"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.threshold).toBe(5);
    expect(typeof body.enps).toBe("number");
    expect(body.enps_trend).toHaveLength(6);
    expect(body.themes.length).toBeGreaterThan(3);
    const fin = body.departments.find((d: { name: string }) => d.name === "Finance & People");
    expect(fin).toMatchObject({ score: null, n: null, enps: null });
    for (const d of body.departments) if (d.n !== null) expect(d.n).toBeGreaterThanOrEqual(5);
  });

  it("never reveals numbers for a department under the threshold, in any period", async () => {
    const store = getStore();
    const periods = [...new Set((await store.all("surveys", { orgId: DEMO_ORG_ID, kind: "pulse" })).map((s) => s.period))];
    for (const period of periods) {
      const body = await (await getSummary(req(`/api/v1/summary?period=${period}`))).json();
      const rows = (await store.all("responses")).filter((r) => r.surveyId === `sv-pulse-${period}`);
      for (const d of body.departments) {
        const actual = rows.filter((r) => r.department === d.name).length;
        if (actual < 5) expect(d.score, `${period} ${d.name}`).toBeNull();
        if (d.n !== null) expect(d.n).toBe(actual);
      }
    }
  });

  it("validates the period", async () => {
    expect((await getSummary(req("/api/v1/summary?period=12-2026"))).status).toBe(422);
  });
});

describe("roster and lifecycle", () => {
  it("PUT /people/:external_ref creates then updates a person", async () => {
    const body = { email: "new.joiner@neemtree.example", name: "Test Joiner", department: "Engineering", location: "Pune", manager_ref: "atlas-1000", joined_on: addDays(istDay(), -7) };
    const r1 = await putPerson(req("/api/v1/people/atlas-9001", { method: "PUT", body: JSON.stringify(body) }), "atlas-9001");
    expect(r1.status).toBe(201);
    const r2 = await putPerson(req("/api/v1/people/atlas-9001", { method: "PUT", body: JSON.stringify({ location: "Bengaluru" }) }), "atlas-9001");
    expect(r2.status).toBe(200);
    expect((await r2.json()).person).toMatchObject({ location: "Bengaluru" });
    const p = (await getStore().all("people", { externalRef: "atlas-9001" }))[0];
    expect(p.managerPersonId).toBe("per-01");
  });

  it("rejects a new person without name or email", async () => {
    const r = await putPerson(req("/api/v1/people/atlas-9002", { method: "PUT", body: JSON.stringify({ department: "Sales" }) }), "atlas-9002");
    expect(r.status).toBe(422);
  });

  it("POST /triggers/onboarding schedules day 7/30/90 and sends the one that is due", async () => {
    const res = await postOnboarding(req("/api/v1/triggers/onboarding", { method: "POST", body: JSON.stringify({ external_ref: "atlas-9001", joined_on: addDays(istDay(), -7) }) }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.checkins.map((c: { day: number }) => c.day).sort((a: number, b: number) => a - b)).toEqual([7, 30, 90]);
    expect(body.checkins.find((c: { day: number }) => c.day === 7).status).toBe("sent");
    expect(body.checkins.find((c: { day: number }) => c.day === 30).status).toBe("scheduled");
  });

  it("GET /open-surveys returns single-use answer links for the in-app card", async () => {
    const res = await getOpenSurveys(req("/api/v1/open-surveys?person=atlas-9001"));
    const list = await res.json();
    expect(list.length).toBeGreaterThan(0);
    const url = new URL(list[0].answer_url);
    expect(url.origin).toBe(BASE);
    const token = url.pathname.split("/a/")[1];
    expect((await resolveToken(token)).state).toBe("ok");
  });

  it("POST /triggers/exit sends the exit survey and reports status, never answers", async () => {
    const res = await postExit(req("/api/v1/triggers/exit", { method: "POST", body: JSON.stringify({ external_ref: "atlas-1003", last_working_date: addDays(istDay(), 20) }) }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ external_ref: "atlas-1003", status: "sent", anonymous: true });
    expect(Object.keys(body).sort()).toEqual(["anonymous", "external_ref", "status", "survey_id"]);
  });

  it("returns 404 for unknown people", async () => {
    const res = await postExit(req("/api/v1/triggers/exit", { method: "POST", body: JSON.stringify({ external_ref: "nobody", last_working_date: istDay() }) }));
    expect(res.status).toBe(404);
  });
});
