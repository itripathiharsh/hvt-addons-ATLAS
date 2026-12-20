/**
 * Sending, answering and the daily jobs. Works only with the participation table (WHO) when sending
 * and reminding, and writes responses (WHAT) only through store.recordSubmission, with no link back.
 */
import { getStore } from "./db";
import type {
  AnswerRow,
  Organisation,
  Participation,
  Person,
  Question,
  ResponseRow,
  Survey,
  SurveyKind,
  SurveySchedule,
} from "./db/types";
import { managerKey, tenureBand } from "./anonymity";
import { EXIT_SET, ONBOARDING_SET } from "./library";
import { addDays, istDay, newToken, periodOf, sha256, uid } from "./util";

// ---------------------------------------------------------------- delivery

/**
 * Local mode: the email goes to the outbox table, shown on the Outbox page.
 * Production: plug an email provider in here (see README). The raw link must not be stored there.
 */
async function deliver(org: Organisation, person: Person, survey: Survey, token: string, kind: "invite" | "reminder") {
  const first = person.name.split(" ")[0];
  const subject =
    kind === "invite"
      ? survey.kind === "exit"
        ? `${org.name} · a few questions before you go`
        : `${org.name} · ${survey.title} (anonymous, about a minute)`
      : `Reminder: ${survey.title} closes soon`;
  const body =
    kind === "invite"
      ? `Hi ${first}, ${survey.title.toLowerCase()} is open. It takes about a minute. ${survey.anonymous ? "It's anonymous: results are only shown for groups of 5 or more, and nobody, including admins, can see your individual answers." : "This survey is named: HR will see your answers with your name."}`
      : `Hi ${first}, a gentle reminder: ${survey.title.toLowerCase()} is still open. If you've already answered, thank you, and ignore this.`;
  await getStore().insert("outbox", [
    {
      id: uid(),
      orgId: org.id,
      to: person.email,
      toName: person.name,
      subject,
      body,
      link: `/a/${token}`,
      kind,
      surveyId: survey.id,
      createdAt: new Date().toISOString(),
    },
  ]);
}

async function addToken(p: Participation, channel: "email" | "reminder" | "app"): Promise<string> {
  const token = newToken();
  const tokens = [...p.tokens, { hash: sha256(token), channel, createdAt: new Date().toISOString() }];
  await getStore().update("participation", p.id, { tokens });
  p.tokens = tokens;
  return token;
}

// ---------------------------------------------------------------- surveys

export interface NewSurveyInput {
  kind: SurveyKind;
  title: string;
  questionIds: string[];
  opensAt: string;
  durationDays: number;
  cadence: SurveySchedule["cadence"];
  audienceDepartments: string[];
  anonymous?: boolean;
  action: "draft" | "schedule" | "open";
}

export async function createSurvey(orgId: string, input: NewSurveyInput, actor: string | null): Promise<Survey> {
  const store = getStore();
  const today = istDay();
  const opensAt = input.action === "open" ? today : input.opensAt || today;
  const survey: Survey = {
    id: uid(),
    orgId,
    kind: input.kind,
    title: input.title.trim() || "Untitled survey",
    anonymous: input.anonymous ?? true,
    schedule: { cadence: input.cadence, durationDays: input.durationDays },
    opensAt,
    closesAt: addDays(opensAt, Math.max(1, input.durationDays)),
    status: input.action === "draft" ? "draft" : "scheduled",
    period: periodOf(opensAt),
    audienceDepartments: input.audienceDepartments,
    createdBy: actor,
    createdAt: new Date().toISOString(),
    nextSurveyId: null,
  };
  await store.insert("surveys", [survey]);
  const allowedQIds = new Set(
    (await store.all("questions"))
      .filter((q) => q.orgId === null || q.orgId === orgId)
      .map((q) => q.id),
  );
  const validQuestionIds = [...new Set(input.questionIds)].filter((qid) => allowedQIds.has(qid));
  if (!validQuestionIds.length) throw new Error("Select at least one valid question for this organisation.");
  await store.insert(
    "survey_questions",
    validQuestionIds.map((questionId, position) => ({ id: uid(), surveyId: survey.id, questionId, position })),
  );
  await audit(orgId, actor ?? "system", "survey.created", survey.title);
  if (input.action === "open" || (input.action === "schedule" && opensAt <= today)) await openSurvey(survey.id);
  return (await store.get("surveys", survey.id))!;
}

/** Opens a survey: one participation row per person in the audience, each with a single-use link. */
export async function openSurvey(surveyId: string, orgId?: string): Promise<number> {
  const store = getStore();
  const survey = await store.get("surveys", surveyId);
  if (!survey || (orgId && survey.orgId !== orgId) || survey.status === "open" || survey.status === "closed") return 0;
  const org = (await store.get("organisations", survey.orgId))!;
  const today = istDay();
  const closesAt = survey.closesAt && survey.closesAt > today ? survey.closesAt : addDays(today, survey.schedule.durationDays || 14);
  await store.update("surveys", survey.id, { status: "open", opensAt: today, closesAt, period: periodOf(today) });
  const people = (await store.all("people", { orgId: org.id, active: true })).filter(
    (p) => !survey.audienceDepartments.length || survey.audienceDepartments.includes(p.department),
  );
  const existing = new Set((await store.all("participation", { surveyId })).map((p) => p.personId));
  let sent = 0;
  for (const person of people) {
    if (existing.has(person.id)) continue;
    const token = newToken();
    const part: Participation = {
      id: uid(),
      surveyId,
      personId: person.id,
      tokens: [{ hash: sha256(token), channel: "email", createdAt: new Date().toISOString() }],
      scheduledFor: null,
      sentAt: new Date().toISOString(),
      remindedAt: [],
      responded: false,
      respondedOn: null,
    };
    await store.insert("participation", [part]);
    await deliver(org, person, { ...survey, status: "open" }, token, "invite");
    sent++;
  }
  await audit(org.id, "system", "survey.opened", `${survey.title} · ${sent} invites`);
  return sent;
}

export async function closeSurvey(surveyId: string, orgId?: string) {
  const store = getStore();
  const s = await store.get("surveys", surveyId);
  if (!s || (orgId && s.orgId !== orgId) || s.status === "closed") return;
  await store.update("surveys", surveyId, { status: "closed", closesAt: s.closesAt && s.closesAt < istDay() ? s.closesAt : istDay() });
  await audit(s.orgId, "system", "survey.closed", s.title);
  await scheduleNext(s);
}

const CADENCE_DAYS: Partial<Record<SurveySchedule["cadence"], number>> = { weekly: 7, biweekly: 14, every4weeks: 28, quarterly: 91 };

async function scheduleNext(s: Survey) {
  const days = CADENCE_DAYS[s.schedule.cadence];
  if (!days || s.nextSurveyId) return;
  const store = getStore();
  const qs = (await store.all("survey_questions", { surveyId: s.id })).sort((a, b) => a.position - b.position);
  let opensAt = addDays(s.opensAt, days);
  // Keep cadence aligned to opensAt when duration <= cadence + 1 day; only catch up if far overdue.
  while (opensAt < istDay()) opensAt = addDays(opensAt, days);
  const next = await createSurvey(
    s.orgId,
    {
      kind: s.kind,
      title: s.title.replace(/ · .*$/, ""),
      questionIds: qs.map((q) => q.questionId),
      opensAt,
      durationDays: s.schedule.durationDays,
      cadence: s.schedule.cadence,
      audienceDepartments: s.audienceDepartments,
      anonymous: s.anonymous,
      action: "schedule",
    },
    s.createdBy,
  );
  await store.update("surveys", s.id, { nextSurveyId: next.id });
}

/** Reminders after N days, to people who haven't responded. Driven by participation only. */
export async function sendReminders(orgId: string, today = istDay()): Promise<number> {
  const store = getStore();
  const org = (await store.get("organisations", orgId))!;
  const surveys = (await store.all("surveys", { orgId, status: "open" })).filter((s) => s.closesAt && s.closesAt >= today);
  let count = 0;
  for (const s of surveys) {
    const due = org.reminderDays.filter((d) => addDays(s.opensAt, d) <= today).length;
    if (!due) continue;
    for (const p of await store.all("participation", { surveyId: s.id, responded: false })) {
      if (!p.sentAt || p.remindedAt.length >= due) continue;
      const person = await store.get("people", p.personId);
      if (!person || !person.active) continue;
      const token = await addToken(p, "reminder");
      await store.update("participation", p.id, { remindedAt: [...p.remindedAt, new Date().toISOString()] });
      await deliver(org, person, s, token, "reminder");
      count++;
    }
  }
  return count;
}

// ---------------------------------------------------------------- rolling (onboarding / exit)

export async function ensureRollingSurveys(orgId: string): Promise<Survey[]> {
  const store = getStore();
  const existing = (await store.all("surveys", { orgId })).filter((s) => s.schedule.cadence === "rolling");
  const want: { kind: SurveyKind; title: string; dayOffset?: number; qs: string[] }[] = [
    { kind: "onboarding", title: "Onboarding · day 7 check-in", dayOffset: 7, qs: ONBOARDING_SET },
    { kind: "onboarding", title: "Onboarding · day 30 check-in", dayOffset: 30, qs: ONBOARDING_SET },
    { kind: "onboarding", title: "Onboarding · day 90 check-in", dayOffset: 90, qs: ONBOARDING_SET },
    { kind: "exit", title: "Exit survey", qs: EXIT_SET },
  ];
  for (const w of want) {
    if (existing.some((s) => s.kind === w.kind && s.schedule.dayOffset === w.dayOffset)) continue;
    const s: Survey = {
      id: uid(),
      orgId,
      kind: w.kind,
      title: w.title,
      anonymous: true,
      schedule: { cadence: "rolling", dayOffset: w.dayOffset, durationDays: w.kind === "exit" ? 14 : 10 },
      opensAt: istDay(),
      closesAt: null,
      status: "open",
      period: periodOf(istDay()),
      audienceDepartments: [],
      createdBy: null,
      createdAt: new Date().toISOString(),
      nextSurveyId: null,
    };
    await store.insert("surveys", [s]);
    await store.insert("survey_questions", w.qs.map((questionId, position) => ({ id: uid(), surveyId: s.id, questionId, position })));
    existing.push(s);
  }
  return existing;
}

/** Day 7 / 30 / 90 check-ins for a new joiner. Past check-ins older than their window are skipped. */
export async function triggerOnboarding(orgId: string, person: Person, joinedOn: string) {
  const store = getStore();
  const surveys = (await ensureRollingSurveys(orgId)).filter((s) => s.kind === "onboarding");
  const today = istDay();
  const scheduled: { survey_id: string; day: number; send_on: string; status: string }[] = [];
  for (const s of surveys) {
    const offset = s.schedule.dayOffset ?? 30;
    const sendOn = addDays(joinedOn, offset);
    const already = (await store.all("participation", { surveyId: s.id, personId: person.id }))[0];
    if (already) {
      scheduled.push({ survey_id: s.id, day: offset, send_on: already.scheduledFor ?? sendOn, status: already.sentAt ? "sent" : "scheduled" });
      continue;
    }
    if (addDays(sendOn, s.schedule.durationDays) < today) {
      scheduled.push({ survey_id: s.id, day: offset, send_on: sendOn, status: "skipped_past" });
      continue;
    }
    await store.insert("participation", [
      { id: uid(), surveyId: s.id, personId: person.id, tokens: [], scheduledFor: sendOn, sentAt: null, remindedAt: [], responded: false, respondedOn: null },
    ]);
    scheduled.push({ survey_id: s.id, day: offset, send_on: sendOn, status: "scheduled" });
  }
  await sendDueRolling(orgId, today);
  return scheduled.map((x) => {
    if (x.status === "scheduled" && x.send_on <= today) return { ...x, status: "sent" };
    return x;
  });
}

export async function triggerExit(orgId: string, person: Person, lastWorkingDate: string) {
  const store = getStore();
  const s = (await ensureRollingSurveys(orgId)).find((x) => x.kind === "exit")!;
  await store.update("people", person.id, { lastWorkingDate });
  const already = (await store.all("participation", { surveyId: s.id, personId: person.id }))[0];
  if (already) return { survey_id: s.id, status: already.responded ? "answered" : "sent", anonymous: s.anonymous };
  await store.insert("participation", [
    { id: uid(), surveyId: s.id, personId: person.id, tokens: [], scheduledFor: istDay(), sentAt: null, remindedAt: [], responded: false, respondedOn: null },
  ]);
  await sendDueRolling(orgId, istDay());
  return { survey_id: s.id, status: "sent", anonymous: s.anonymous };
}

async function sendDueRolling(orgId: string, today: string): Promise<number> {
  const store = getStore();
  const org = (await store.get("organisations", orgId))!;
  const rolling = (await store.all("surveys", { orgId, status: "open" })).filter((s) => s.schedule.cadence === "rolling");
  let n = 0;
  for (const s of rolling) {
    for (const p of await store.all("participation", { surveyId: s.id })) {
      if (p.sentAt || !p.scheduledFor || p.scheduledFor > today) continue;
      const person = await store.get("people", p.personId);
      if (!person || (!person.active && s.kind === "onboarding")) continue;
      const token = await addToken(p, "email");
      await store.update("participation", p.id, { sentAt: new Date().toISOString() });
      await deliver(org, person, s, token, "invite");
      n++;
    }
  }
  return n;
}

// ---------------------------------------------------------------- daily jobs

export async function runDailyJobs(today = istDay(), onlyOrgId?: string) {
  const store = getStore();
  const report = { opened: 0, invites: 0, reminders: 0, closed: 0, rolling: 0, purgedResponses: 0 };
  const orgs = onlyOrgId
    ? (await store.all("organisations")).filter((o) => o.id === onlyOrgId)
    : await store.all("organisations");
  for (const org of orgs) {
    for (const s of await store.all("surveys", { orgId: org.id })) {
      if (s.status === "scheduled" && s.opensAt <= today) {
        report.invites += await openSurvey(s.id);
        report.opened++;
      } else if (s.status === "open" && s.closesAt && s.closesAt < today) {
        await closeSurvey(s.id);
        report.closed++;
      }
    }
    report.reminders += await sendReminders(org.id, today);
    report.rolling += await sendDueRolling(org.id, today);
    report.purgedResponses += await purgeOld(org, today);
  }
  return report;
}

/** Deletes answers older than the retention period (default 3 years). */
async function purgeOld(org: Organisation, today: string): Promise<number> {
  const store = getStore();
  const cutoff = addDays(today, -Math.round(org.retentionYears * 365.25));
  const surveyIds = new Set((await store.all("surveys", { orgId: org.id })).map((s) => s.id));
  // Retention is the one other place that touches responses: it only deletes, by date.
  const old = (await store.all("responses")).filter((r) => surveyIds.has(r.surveyId) && r.submittedOn < cutoff);
  for (const r of old) {
    await store.remove("answers", { responseId: r.id });
    await store.remove("responses", { id: r.id });
  }
  return old.length;
}

// ---------------------------------------------------------------- answering

export type LinkState =
  | { state: "invalid" }
  | { state: "used"; survey: Survey; org: Organisation }
  | { state: "closed"; survey: Survey; org: Organisation }
  | { state: "ok"; survey: Survey; org: Organisation; questions: Question[]; firstName: string };

export async function resolveToken(token: string): Promise<LinkState> {
  if (!token || token.length < 16 || token.length > 128) return { state: "invalid" };
  const store = getStore();
  const p = await store.findParticipationByTokenHash(sha256(token));
  if (!p) return { state: "invalid" };
  const survey = await store.get("surveys", p.surveyId);
  if (!survey) return { state: "invalid" };
  const org = (await store.get("organisations", survey.orgId))!;
  if (p.responded) return { state: "used", survey, org };
  if (survey.status !== "open" || (survey.closesAt && survey.closesAt < istDay())) return { state: "closed", survey, org };
  const sqs = (await store.all("survey_questions", { surveyId: survey.id })).sort((a, b) => a.position - b.position);
  const all = new Map((await store.all("questions")).map((q) => [q.id, q]));
  const questions = sqs.map((sq) => all.get(sq.questionId)).filter((q): q is Question => !!q);
  const person = await store.get("people", p.personId);
  return { state: "ok", survey, org, questions, firstName: person?.name.split(" ")[0] ?? "" };
}

export type AnswerValue = number | string | string[] | null;

export function validateAnswer(q: Question, v: AnswerValue): Omit<AnswerRow, "id" | "responseId"> | null {
  if (v === null || v === undefined || v === "") return null; // skipped
  const base = { questionId: q.id, valueNum: null, valueChoice: null, valueText: null };
  const opts = (q.options ?? []).map((o) => o.en);
  switch (q.kind) {
    case "scale5":
      return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? { ...base, valueNum: v } : null;
    case "nps":
      return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 10 ? { ...base, valueNum: v } : null;
    case "single":
      return typeof v === "string" && opts.includes(v) ? { ...base, valueChoice: [v] } : null;
    case "multi": {
      const arr = Array.isArray(v) ? [...new Set(v.filter((x) => opts.includes(x)))] : [];
      return arr.length ? { ...base, valueChoice: arr } : null;
    }
    case "text": {
      const t = typeof v === "string" ? v.trim().slice(0, 2000) : "";
      return t ? { ...base, valueText: t } : null;
    }
  }
}

/**
 * Stores an answer set. The response row is built from coarse attributes only
 * (department, location, tenure band, hashed manager) and today's date. It has no person id,
 * no token and no participation id.
 */
export async function submitAnswers(token: string, values: Record<string, AnswerValue>): Promise<{ ok: boolean; error?: string }> {
  const link = await resolveToken(token);
  if (link.state !== "ok") return { ok: false, error: link.state };
  const store = getStore();
  const p = (await store.findParticipationByTokenHash(sha256(token)))!;
  const person = await store.get("people", p.personId);
  if (!person) return { ok: false, error: "invalid" };
  const day = istDay();
  const response: ResponseRow = {
    id: uid(),
    surveyId: link.survey.id,
    submittedOn: day,
    department: person.department,
    location: person.location,
    tenureBand: tenureBand(person.joinedOn, day),
    managerKey: managerKey(person.managerPersonId),
  };
  const answers: AnswerRow[] = [];
  for (const q of link.questions) {
    const a = validateAnswer(q, values[q.id] ?? null);
    if (a) answers.push({ ...a, id: uid(), responseId: response.id });
  }
  const ok = await store.recordSubmission({ participationId: p.id, respondedOn: day, response, answers });
  return ok ? { ok: true } : { ok: false, error: "used" };
}

/** A fresh single-use link for the Atlas in-app card. Other links for the same person keep working. */
export async function appLinksFor(orgId: string, personId: string) {
  const store = getStore();
  const open = new Map((await store.all("surveys", { orgId, status: "open" })).map((s) => [s.id, s]));
  const out: { survey: Survey; token: string }[] = [];
  for (const p of await store.all("participation", { personId, responded: false })) {
    const s = open.get(p.surveyId);
    if (!s || !p.sentAt) continue;
    if (s.closesAt && s.closesAt < istDay()) continue;
    // Keep at most one live app token per participation.
    const tokens = p.tokens.filter((t) => t.channel !== "app");
    if (tokens.length !== p.tokens.length) await store.update("participation", p.id, { tokens });
    p.tokens = tokens;
    out.push({ survey: s, token: await addToken(p, "app") });
  }
  return out;
}

// ---------------------------------------------------------------- response rate (participation only)

export async function responseRate(orgId: string, surveyIds: string[]) {
  const store = getStore();
  const ids = new Set(surveyIds);
  const people = new Map((await store.all("people", { orgId })).map((p) => [p.id, p]));
  const parts = (await store.all("participation")).filter((p) => ids.has(p.surveyId) && p.sentAt);
  const byDept = new Map<string, { invited: number; responded: number }>();
  let invited = 0;
  let responded = 0;
  for (const p of parts) {
    invited++;
    if (p.responded) responded++;
    const d = people.get(p.personId)?.department ?? "Unknown";
    const row = byDept.get(d) ?? { invited: 0, responded: 0 };
    row.invited++;
    if (p.responded) row.responded++;
    byDept.set(d, row);
  }
  return {
    invited,
    responded,
    rate: invited ? Math.round((responded / invited) * 100) : 0,
    byDepartment: [...byDept].map(([department, r]) => ({ department, ...r, rate: r.invited ? Math.round((r.responded / r.invited) * 100) : 0 })).sort((a, b) => a.department.localeCompare(b.department)),
  };
}

export async function audit(orgId: string, actor: string, action: string, detail: string) {
  await getStore().insert("audit_log", [{ id: uid(), orgId, actor, action, detail, at: new Date().toISOString() }]);
}
