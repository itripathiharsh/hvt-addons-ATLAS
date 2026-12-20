import type { Blocker, DB, Team } from "../types";
import { formatDay, localParts } from "../time";
import { blockerAgeDays, sortBoard } from "./blockers";
import { membersOf, scheduleFor, teamTz } from "./checkins";
import { describeSkip, skipReason } from "./calendar";

export interface Digest {
  team: { id: string; name: string; ref: string | null };
  day: string;
  participation: { expected: number; submitted: number; skipped: { name: string; reason: string }[]; rate: number | null };
  blockers: {
    id: string;
    raised_by_id: string;
    text: string;
    severity: Blocker["severity"];
    status: Blocker["status"];
    raised_by: string;
    unblocker: string | null;
    since: string;
    age_days: number;
    carried_days: number;
    project_ref: string | null;
  }[];
  people: { person_id: string; name: string; today: string; yesterday: string; tasks: string[]; extra: { label: string; answer: string }[]; edited: boolean }[];
  mood: { average: number; answers: number } | null; // only with >= 3 answers
  resolvedToday: number;
}

export const MOOD_MIN_ANSWERS = 3;

export function buildDigest(db: DB, team: Team, day: string): Digest {
  const sched = scheduleFor(db, team.id);
  const members = membersOf(db, team.id);
  const ids = new Set(members.map((m) => m.id));
  const rows = db.checkins.filter((c) => c.team_id === team.id && c.day === day && ids.has(c.person_id));
  const name = (id: string | null) => db.people.find((p) => p.id === id)?.name ?? "—";

  const skipped = rows.filter((c) => c.status === "skipped").map((c) => ({ name: name(c.person_id), reason: c.skip_reason ?? "Away" }));
  // Once the digest for this day has gone out, the day is closed: only the people who had a row that day count.
  // (Someone added to the team later must not change last week's "3 of 4".)
  const closed = db.summaries.some((s) => s.team_id === team.id && s.day === day);
  // Before that, people with no row yet who are on leave or on a holiday are away, not "still to come".
  for (const m of closed ? [] : members) {
    if (rows.some((c) => c.person_id === m.id)) continue;
    const r = skipReason(db, m, sched, day);
    if (r && r.kind !== "not_scheduled") skipped.push({ name: m.name, reason: describeSkip(r) });
  }
  const submitted = rows.filter((c) => c.status === "submitted");
  const expected = closed ? rows.length - rows.filter((c) => c.status === "skipped").length : members.length - skipped.length;

  const tz = teamTz(db, team);
  const resolvedDay = (b: Blocker) => (b.resolved_at ? localParts(new Date(b.resolved_at), tz).day : null);
  // Blockers that were open on this day: raised on or before it, and not resolved by the end of it.
  // (A blocker resolved today drops off today's digest; viewing an older day still shows it as it was then.)
  const openOn = (b: Blocker) => b.team_id === team.id && b.opened_on <= day && (b.status !== "resolved" || (resolvedDay(b) ?? "") > day);
  const blockers = sortBoard(db.blockers.filter(openOn)).map((b) => ({
    id: b.id,
    raised_by_id: b.raised_by,
    text: b.text,
    severity: b.severity,
    status: (b.status === "resolved" ? (b.acknowledged_at ? "acknowledged" : "open") : b.status) as Blocker["status"], // as it stood that day
    raised_by: name(b.raised_by),
    unblocker: b.unblocker_id ? name(b.unblocker_id) : null,
    since: b.opened_on,
    age_days: blockerAgeDays(b, day),
    carried_days: b.carried_days,
    project_ref: b.project_ref,
  }));
  // Severity first, then age.
  blockers.sort((a, b) => (a.severity === b.severity ? b.age_days - a.age_days : a.severity === "blocked" ? -1 : 1));

  const moods = submitted.map((c) => c.mood).filter((m): m is number => typeof m === "number");
  const mood = sched.mood_enabled && moods.length >= MOOD_MIN_ANSWERS ? { average: Math.round((moods.reduce((a, b) => a + b, 0) / moods.length) * 10) / 10, answers: moods.length } : null;

  const resolvedToday = db.blockers.filter((b) => b.team_id === team.id && resolvedDay(b) === day).length;

  return {
    team: { id: team.id, name: team.name, ref: team.external_ref },
    day,
    participation: { expected, submitted: submitted.length, skipped, rate: expected > 0 ? submitted.length / expected : null },
    blockers,
    people: submitted
      .map((c) => ({
        person_id: c.person_id,
        name: name(c.person_id),
        today: c.answers.today,
        yesterday: c.answers.yesterday,
        tasks: db.checkin_tasks.filter((t) => t.checkin_id === c.id && t.kind === "today").map((t) => t.title_snapshot),
        extra: c.answers.extra
          .map((e) => ({ label: sched.questions.find((q) => q.id === e.question_id)?.label ?? "", answer: e.answer }))
          .filter((e) => e.label && e.answer),
        edited: c.edited_after_lock,
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    mood,
    resolvedToday,
  };
}

export function participationLine(d: Digest): string {
  const base = `${d.participation.submitted} of ${d.participation.expected} checked in`;
  const away = d.participation.skipped.map((s) => `${s.name.split(" ")[0]} ${s.reason.toLowerCase().startsWith("holiday") ? "on holiday" : s.reason === "Off today" ? "off today" : "on leave"}`);
  return [base, ...away].join(" · ");
}

export function digestMarkdown(d: Digest): string {
  const lines: string[] = [];
  lines.push(`# ${d.team.name} · ${formatDay(d.day, { weekday: "long", day: "numeric", month: "long" })}`);
  lines.push(participationLine(d));
  lines.push("");
  lines.push(`## Blockers (${d.blockers.length})`);
  if (!d.blockers.length) lines.push("- Nothing blocked.");
  for (const b of d.blockers) {
    lines.push(`- **${b.raised_by}**: ${b.text} · ${b.severity === "blocked" ? "fully blocked" : "slowing down"} · since ${formatDay(b.since)}${b.unblocker ? ` · unblocker: ${b.unblocker}` : ""}`);
  }
  lines.push("");
  lines.push("## Today's plan");
  for (const p of d.people) lines.push(`- **${p.name}**: ${p.today.split("\n")[0] || "—"}${p.tasks.length ? ` (${p.tasks.length} task${p.tasks.length > 1 ? "s" : ""})` : ""}`);
  lines.push("");
  lines.push("## Done yesterday");
  for (const p of d.people.filter((x) => x.yesterday)) lines.push(`- **${p.name}**: ${p.yesterday.split("\n")[0]}`);
  if (d.mood) lines.push("", `Team mood: ${d.mood.average} / 5 (${d.mood.answers} answers)`);
  return lines.join("\n");
}
