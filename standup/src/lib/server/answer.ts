import type { Checkin, DB } from "../types";
import type { AnswerFormProps } from "@/components/answer-form";
import { isLocked, lockAt, membersOf, prefill, scheduleFor, teamTz } from "../domain/checkins";
import { blockerAgeDays } from "../domain/blockers";
import { formatDay, formatTime } from "../time";

export function answerProps(db: DB, c: Checkin, now: Date, opts: { token?: string; doneHref: string }): AnswerFormProps {
  const team = db.teams.find((t) => t.id === c.team_id)!;
  const person = db.people.find((p) => p.id === c.person_id)!;
  const sched = scheduleFor(db, team.id);
  const pre = prefill(db, c);
  const submitted = c.status === "submitted";
  const tasks = db.person_tasks.filter((t) => t.person_id === person.id);
  const myTaskRows = db.checkin_tasks.filter((t) => t.checkin_id === c.id);
  const existing = db.blockers.find((b) => b.checkin_id === c.id && b.status !== "resolved");
  const name = (id: string | null) => db.people.find((p) => p.id === id)?.name ?? null;
  const carried = db.blockers.filter((b) => b.team_id === team.id && b.raised_by === person.id && b.status !== "resolved" && b.opened_on < c.day);

  return {
    checkinId: c.id,
    token: opts.token,
    personFirst: person.name.split(" ")[0],
    teamName: team.name,
    dayLabel: formatDay(c.day, { weekday: "long", day: "numeric", month: "short" }),
    lockLabel: formatTime(lockAt(db, team, c.day).toISOString(), person.timezone),
    locked: isLocked(db, team, c.day, now),
    alreadySubmitted: submitted,
    questions: sched.questions.map((q) => ({ id: q.id, label: q.label })),
    moodEnabled: sched.mood_enabled,
    initial: {
      yesterday: submitted ? c.answers.yesterday : pre.yesterday,
      today: c.answers.today,
      extra: Object.fromEntries(c.answers.extra.map((e) => [e.question_id, e.answer])),
      mood: c.mood,
      todayTasks: myTaskRows.filter((t) => t.kind === "today").map((t) => t.task_ref),
      yesterdayTasks: submitted ? myTaskRows.filter((t) => t.kind === "yesterday").map((t) => t.task_ref) : [],
    },
    prefilledFrom: !submitted && pre.prevDay && pre.yesterday ? formatDay(pre.prevDay, { weekday: "short", day: "numeric", month: "short" }) : null,
    tasks: tasks.map((t) => ({ ref: t.task_ref, title: t.title, project_ref: t.project_ref, project_name: t.project_name })),
    yesterdayOptions: pre.yesterdayTasks.map((t) => ({ ref: t.task_ref, title: t.title_snapshot })),
    carried: carried.map((b) => ({ id: b.id, text: b.text, severity: b.severity, age: blockerAgeDays(b, c.day), unblocker: name(b.unblocker_id) })),
    teammates: membersOf(db, team.id).filter((m) => m.id !== person.id).map((m) => ({ id: m.id, name: m.name })),
    blocker: existing ? { text: existing.text, severity: existing.severity, unblocker: existing.unblocker_id ?? "", project: existing.project_ref ?? "" } : null,
    doneHref: opts.doneHref,
  };
}

