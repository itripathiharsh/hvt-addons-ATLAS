/**
 * Regression tests for bugs found while checking the prototype end to end.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { freshStore } from "./helpers";
import { getStore } from "@/lib/db";
import type { AnswerRow, ResponseRow, Survey } from "@/lib/db/types";
import { groupResults, latestPeriod, surveysForPeriod } from "@/lib/results";
import { createSurvey, sendReminders, submitAnswers } from "@/lib/surveys";
import { DEFAULT_PULSE_SET } from "@/lib/library";
import { DEMO_ORG_ID } from "@/lib/seed";
import { addDays, istDay } from "@/lib/util";

const orgId = DEMO_ORG_ID;

function fakeResponses(surveyId: string, department: string, n: number, day: string): { rows: ResponseRow[]; answers: AnswerRow[] } {
  const rows: ResponseRow[] = [];
  const answers: AnswerRow[] = [];
  for (let i = 0; i < n; i++) {
    const id = crypto.randomUUID();
    rows.push({ id, surveyId, submittedOn: day, department, location: "Pune", tenureBand: "1-3y", managerKey: null });
    answers.push({ id: crypto.randomUUID(), responseId: id, questionId: "lib-enps", valueNum: 9, valueChoice: null, valueText: null });
    answers.push({ id: crypto.randomUUID(), responseId: id, questionId: "lib-workload-1", valueNum: 4, valueChoice: null, valueText: null });
  }
  return { rows, answers };
}

describe("two surveys in one period (e.g. fortnightly pulses)", () => {
  let period = "";
  let ids: string[] = [];

  beforeAll(async () => {
    freshStore("fixes-period");
    const store = getStore();
    period = (await latestPeriod(orgId))!;
    const base = (await surveysForPeriod(orgId, period))[0];
    const second: Survey = { ...base, id: "sv-second-in-period", title: "Second pulse", status: "closed" };
    await store.insert("surveys", [second]);
    ids = [base.id, second.id];
    const yesterday = addDays(istDay(), -1);
    // 3 people in a new team answer both pulses: 6 responses, but only 3 people.
    for (const sid of ids) {
      const { rows, answers } = fakeResponses(sid, "Legal", 3, yesterday);
      await store.insert("responses", rows);
      await store.insert("answers", answers);
    }
    // Another 3-person team, so the hidden groups add up to 5 or more and nothing else has to hide.
    // And 5 people in a third team answer both pulses: safe to show.
    for (const sid of ids) {
      for (const [dept, n] of [["Support", 3], ["Design", 5]] as const) {
        const { rows, answers } = fakeResponses(sid, dept, n, yesterday);
        await store.insert("responses", rows);
        await store.insert("answers", answers);
      }
    }
  });

  it("does not let 3 people who answered twice pass a threshold of 5", async () => {
    const r = await groupResults(orgId, ids, { department: "Legal" });
    expect(r.ok).toBe(false);
  });

  it("still shows a team where every survey has 5 or more", async () => {
    const r = await groupResults(orgId, ids, { department: "Design" });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.n).toBe(10);
      expect(r.enps?.score).toBe(100);
    }
  });
});

describe("live results on an open survey", () => {
  beforeAll(() => {
    freshStore("fixes-live");
  });

  it("holds back today's answers until tomorrow, so one new answer can't be read off a before/after diff", async () => {
    const store = getStore();
    const period = (await latestPeriod(orgId))!;
    const open = (await surveysForPeriod(orgId, period)).find((s) => s.status === "open")!;
    const before = await groupResults(orgId, [open.id], { department: "Engineering" });
    const { rows, answers } = fakeResponses(open.id, "Engineering", 1, istDay());
    await store.insert("responses", rows);
    await store.insert("answers", answers);
    const after = await groupResults(orgId, [open.id], { department: "Engineering" });
    expect(after).toEqual(before);
  });
});

describe("reminders", () => {
  beforeAll(() => {
    freshStore("fixes-remind");
  });

  it("go only to people who haven't answered", async () => {
    const store = getStore();
    const survey = await createSurvey(
      orgId,
      { kind: "custom", title: "Reminder check", questionIds: DEFAULT_PULSE_SET.slice(0, 3), opensAt: istDay(), durationDays: 7, cadence: "once", audienceDepartments: ["Sales"], action: "open" },
      null,
    );
    const invites = (await store.all("outbox", { surveyId: survey.id, kind: "invite" }));
    expect(invites.length).toBeGreaterThan(3);
    const answered = invites.slice(0, 2);
    for (const m of answered) expect((await submitAnswers(m.link.split("/a/")[1], {})).ok).toBe(true);

    // Day 2: one reminder each to everyone else.
    await sendReminders(orgId, addDays(istDay(), 2));
    const reminders = await store.all("outbox", { surveyId: survey.id, kind: "reminder" });
    expect(reminders.length).toBe(invites.length - answered.length);
    const answeredTo = new Set(answered.map((m) => m.to));
    expect(reminders.some((m) => answeredTo.has(m.to))).toBe(false);

    // Running it again on the same day sends nothing new.
    await sendReminders(orgId, addDays(istDay(), 2));
    expect((await store.all("outbox", { surveyId: survey.id, kind: "reminder" })).length).toBe(reminders.length);
  });
});
