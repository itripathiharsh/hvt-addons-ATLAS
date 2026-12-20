import type { Answers, Checkin, DB, Person, Schedule, Severity, Team } from "../types";
import { randomToken, sha256, uid } from "../crypto";
import { DEFAULT_TZ, localParts, zonedToUtc } from "../time";
import { carryOver, openBlocker, resolveBlocker, personRef } from "./blockers";
import { emit } from "./events";

export const DEFAULT_SCHEDULE = (team_id: string): Schedule => ({
  team_id,
  weekdays: [1, 2, 3, 4, 5],
  prompt_time: "09:30",
  summary_time: "11:00",
  questions: [],
  mood_enabled: true,
});

export const MAX_QUESTIONS = 5; // yesterday + today + blockers + up to 2 extra
export const MAX_EXTRA_QUESTIONS = MAX_QUESTIONS - 3;
export const TOKEN_TTL_HOURS = 36;

export function scheduleFor(db: DB, teamId: string): Schedule {
  return db.schedules.find((s) => s.team_id === teamId) ?? DEFAULT_SCHEDULE(teamId);
}

export function membersOf(db: DB, teamId: string): Person[] {
  const ids = new Set(db.team_members.filter((m) => m.team_id === teamId).map((m) => m.person_id));
  return db.people.filter((p) => ids.has(p.id) && p.active);
}

export function teamsOf(db: DB, personId: string): Team[] {
  const ids = new Set(db.team_members.filter((m) => m.person_id === personId).map((m) => m.team_id));
  return db.teams.filter((t) => ids.has(t.id) || t.lead_id === personId);
}

/**
 * Which teams' standups a person can read. Owners, admins and viewers see every team in the org.
 * Leads and members see their own teams, plus any team whose visibility is "org".
 */
export function visibleTeams(db: DB, person: Person, role: string): Team[] {
  const inOrg = db.teams.filter((t) => t.org_id === person.org_id);
  if (role === "owner" || role === "admin" || role === "viewer") return inOrg;
  const mine = new Set(teamsOf(db, person.id).map((t) => t.id));
  return inOrg.filter((t) => mine.has(t.id) || t.visibility === "org");
}

/** Summaries go out in the lead's local time. */
export function teamTz(db: DB, team: Team): string {
  return db.people.find((p) => p.id === team.lead_id)?.timezone ?? DEFAULT_TZ;
}

export function teamToday(db: DB, team: Team, now: Date): string {
  return localParts(now, teamTz(db, team)).day;
}

export function lockAt(db: DB, team: Team, day: string): Date {
  return zonedToUtc(day, scheduleFor(db, team.id).summary_time, teamTz(db, team));
}

export function isLocked(db: DB, team: Team, day: string, now: Date) {
  return now.getTime() >= lockAt(db, team, day).getTime();
}

export function findCheckin(db: DB, teamId: string, personId: string, day: string) {
  return db.checkins.find((c) => c.team_id === teamId && c.person_id === personId && c.day === day);
}

export function emptyAnswers(): Answers {
  return { yesterday: "", today: "", extra: [] };
}

/** Creates the (team, person, day) row if missing. The unique key is what makes prompting idempotent. */
export function ensureCheckin(db: DB, teamId: string, personId: string, day: string, now: Date): { checkin: Checkin; created: boolean } {
  const existing = findCheckin(db, teamId, personId, day);
  if (existing) return { checkin: existing, created: false };
  const c: Checkin = {
    id: uid(),
    team_id: teamId,
    person_id: personId,
    day,
    answers: emptyAnswers(),
    mood: null,
    prompted_at: null,
    submitted_at: null,
    updated_at: null,
    edited_after_lock: false,
    status: "pending",
    skip_reason: null,
  };
  db.checkins.push(c);
  carryOver(db, teamId, personId, day);
  return { checkin: c, created: true };
}

/** The previous submitted check-in, for prefilling "yesterday". */
export function previousCheckin(db: DB, teamId: string, personId: string, day: string) {
  return db.checkins
    .filter((c) => c.team_id === teamId && c.person_id === personId && c.day < day && c.status === "submitted")
    .sort((a, b) => b.day.localeCompare(a.day))[0];
}

export function prefill(db: DB, checkin: Checkin) {
  const prev = previousCheckin(db, checkin.team_id, checkin.person_id, checkin.day);
  const prevTasks = prev ? db.checkin_tasks.filter((t) => t.checkin_id === prev.id && t.kind === "today") : [];
  return { yesterday: prev?.answers.today ?? "", yesterdayTasks: prevTasks, prevDay: prev?.day ?? null };
}

export function issueToken(db: DB, personId: string, teamId: string, day: string, now: Date): string {
  const token = randomToken(40);
  db.prompt_tokens.push({
    id: uid(),
    person_id: personId,
    team_id: teamId,
    day,
    token_hash: sha256(token),
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + TOKEN_TTL_HOURS * 3600_000).toISOString(),
    used_at: null,
  });
  return token;
}

export type TokenState = "ok" | "used" | "expired" | "invalid";
export function lookupToken(db: DB, token: string, now: Date) {
  const t = db.prompt_tokens.find((x) => x.token_hash === sha256(token));
  if (!t) return { state: "invalid" as TokenState, token: null };
  if (Date.parse(t.expires_at) < now.getTime()) return { state: "expired" as TokenState, token: t };
  if (t.used_at) return { state: "used" as TokenState, token: t };
  return { state: "ok" as TokenState, token: t };
}

export interface SubmitInput {
  answers: Answers;
  mood: number | null;
  todayTasks: string[]; // task refs
  yesterdayTasks: string[];
  newBlocker: { text: string; severity: Severity; unblocker_id: string | null; project_ref: string | null } | null;
  stillBlocked: Record<string, boolean>; // carried blocker id -> still blocked?
}

export function submitCheckin(db: DB, checkinId: string, input: SubmitInput, now: Date) {
  const c = db.checkins.find((x) => x.id === checkinId);
  if (!c) throw new Error("Check-in not found");
  const team = db.teams.find((t) => t.id === c.team_id)!;
  const first = c.status !== "submitted";
  const locked = isLocked(db, team, c.day, now);

  c.answers = {
    yesterday: input.answers.yesterday.trim(),
    today: input.answers.today.trim(),
    extra: input.answers.extra.map((e) => ({ question_id: e.question_id, answer: e.answer.trim() })),
  };
  c.mood = input.mood && input.mood >= 1 && input.mood <= 5 ? Math.round(input.mood) : null;
  c.status = "submitted";
  c.skip_reason = null;
  if (first) c.submitted_at = now.toISOString();
  else if (locked) c.edited_after_lock = true;
  c.updated_at = now.toISOString();

  // Tasks: replace the snapshot for this check-in.
  db.checkin_tasks = db.checkin_tasks.filter((t) => t.checkin_id !== c.id);
  const myTasks = db.person_tasks.filter((t) => t.person_id === c.person_id);
  const prevYesterday = prefill(db, c).yesterdayTasks;
  const titleFor = (ref: string) => myTasks.find((t) => t.task_ref === ref)?.title ?? prevYesterday.find((t) => t.task_ref === ref)?.title_snapshot ?? ref;
  for (const ref of new Set(input.todayTasks)) db.checkin_tasks.push({ checkin_id: c.id, task_ref: ref, title_snapshot: titleFor(ref), kind: "today" });
  for (const ref of new Set(input.yesterdayTasks)) db.checkin_tasks.push({ checkin_id: c.id, task_ref: ref, title_snapshot: titleFor(ref), kind: "yesterday" });

  // Carried blockers: "Still blocked?" — unticked means resolved by the raiser.
  for (const [id, still] of Object.entries(input.stillBlocked)) {
    const b = db.blockers.find((x) => x.id === id && x.raised_by === c.person_id);
    if (b && !still) resolveBlocker(db, b.id, c.person_id, "Resolved in standup", now);
  }

  let opened = null;
  if (input.newBlocker && input.newBlocker.text.trim()) {
    const dup = db.blockers.find((b) => b.checkin_id === c.id && b.status !== "resolved");
    if (dup) {
      dup.text = input.newBlocker.text.trim();
      dup.severity = input.newBlocker.severity;
      dup.unblocker_id = input.newBlocker.unblocker_id;
      dup.project_ref = input.newBlocker.project_ref;
      opened = dup;
    } else {
      opened = openBlocker(db, { ...input.newBlocker, team_id: c.team_id, raised_by: c.person_id, checkin_id: c.id, day: c.day }, now);
    }
  }

  // Single-use: every outstanding link for this check-in is spent once it has been answered.
  for (const t of db.prompt_tokens) {
    if (t.person_id === c.person_id && t.team_id === c.team_id && t.day === c.day && !t.used_at) t.used_at = now.toISOString();
  }

  if (first) {
    emit(db, team.org_id, "checkin.submitted", {
      team: { id: team.id, ref: team.external_ref, name: team.name },
      person: personRef(db, c.person_id),
      day: c.day,
      task_refs: db.checkin_tasks.filter((t) => t.checkin_id === c.id).map((t) => ({ ref: t.task_ref, kind: t.kind })),
      has_blocker: Boolean(opened),
    }, now);
  }
  return { checkin: c, blocker: opened, first, locked };
}

/** Personal "I'm off today" toggle. */
export function setOffToday(db: DB, personId: string, day: string, off: boolean) {
  const idx = db.absences.findIndex((a) => a.person_id === personId && a.day === day && a.source === "manual");
  if (off && idx < 0) db.absences.push({ id: uid(), person_id: personId, day, source: "manual", note: "Marked off in Standup" });
  if (!off && idx >= 0) db.absences.splice(idx, 1);
  for (const c of db.checkins) {
    if (c.person_id !== personId || c.day !== day || c.status === "submitted") continue;
    c.status = off ? "skipped" : "pending";
    c.skip_reason = off ? "Off today" : null;
  }
}
