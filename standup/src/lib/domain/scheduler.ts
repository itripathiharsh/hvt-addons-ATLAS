import type { DB } from "../types";
import { uid } from "../crypto";
import { localParts, parseHHMM, weekdayOf, formatDay } from "../time";
import { describeSkip, skipReason } from "./calendar";
import { ensureCheckin, findCheckin, issueToken, membersOf, scheduleFor, teamTz } from "./checkins";
import { buildDigest, digestMarkdown, participationLine } from "./digest";
import { emit } from "./events";

/** Prompts go out from prompt_time until this many minutes later (catch-up if a cron run is missed), never outside it. */
export const PROMPT_WINDOW_MIN = 4 * 60;

export interface TickReport {
  at: string;
  prompted: { team: string; person: string; day: string; local: string }[];
  skipped: { team: string; person: string; day: string; reason: string }[];
  summaries: { team: string; day: string }[];
}

export interface TickOptions {
  baseUrl: string; // for answer links in emails
}

/**
 * The scheduler. Safe to run every 15 minutes, or any number of times: the (team, person, day)
 * check-in row and the (team, day) summary row are created at most once, and prompts are only
 * sent when the row is first created.
 */
export function runTick(db: DB, now: Date, opts: TickOptions): TickReport {
  const report: TickReport = { at: now.toISOString(), prompted: [], skipped: [], summaries: [] };

  for (const team of db.teams) {
    const sched = scheduleFor(db, team.id);
    const promptMin = parseHHMM(sched.prompt_time);

    for (const person of membersOf(db, team.id)) {
      const lp = localParts(now, person.timezone);
      if (!sched.weekdays.includes(lp.weekday)) continue; // weekend / not a standup day: nothing to do
      if (lp.minutes < promptMin || lp.minutes >= promptMin + PROMPT_WINDOW_MIN) continue; // outside the local window
      // Idempotency: one row per (team, person, day). A row that is already submitted, skipped or prompted is done.
      // A pending row nobody was prompted for (opened in-app, or leave cancelled after the morning run) still gets its prompt.
      const existing = findCheckin(db, team.id, person.id, lp.day);
      if (existing && (existing.status !== "pending" || existing.prompted_at)) continue;

      const reason = skipReason(db, person, sched, lp.day);
      const { checkin } = ensureCheckin(db, team.id, person.id, lp.day, now);
      if (reason) {
        checkin.status = "skipped";
        checkin.skip_reason = describeSkip(reason);
        report.skipped.push({ team: team.name, person: person.name, day: lp.day, reason: checkin.skip_reason });
        continue;
      }

      checkin.prompted_at = now.toISOString();
      const token = issueToken(db, person.id, team.id, lp.day, now);
      const link = `${opts.baseUrl}/a/${token}`;
      db.outbox.push({
        id: uid(),
        kind: "prompt",
        to: person.email,
        to_person_id: person.id,
        subject: `${team.name} standup · 60 seconds`,
        body: `Morning ${person.name.split(" ")[0]}. What did you do yesterday, what's on today, anything blocking you?\n\nAnswer here (no login needed). The link works once, for today only.`,
        link,
        created_at: now.toISOString(),
      });
      report.prompted.push({ team: team.name, person: person.name, day: lp.day, local: lp.hhmm });
    }

    // Summary at summary_time in the lead's timezone, once per team per day.
    const tz = teamTz(db, team);
    const lp = localParts(now, tz);
    if (!sched.weekdays.includes(weekdayOf(lp.day))) continue;
    if (lp.minutes < parseHHMM(sched.summary_time)) continue;
    if (db.summaries.some((s) => s.team_id === team.id && s.day === lp.day)) continue;
    const anyone = db.checkins.some((c) => c.team_id === team.id && c.day === lp.day && c.status !== "skipped");
    if (!anyone) continue; // whole team away (holiday): no digest

    const digest = buildDigest(db, team, lp.day);
    const body = digestMarkdown(digest);
    db.summaries.push({ id: uid(), team_id: team.id, day: lp.day, body_md: body, ai_body: null, sent_at: now.toISOString() });
    const recipients = team.summary_recipients === "team" ? membersOf(db, team.id) : db.people.filter((p) => p.id === team.lead_id);
    for (const r of recipients) {
      db.outbox.push({
        id: uid(),
        kind: "summary",
        to: r.email,
        to_person_id: r.id,
        subject: `${team.name} · ${formatDay(lp.day)} · ${digest.blockers.length ? `${digest.blockers.length} blocker${digest.blockers.length > 1 ? "s" : ""}` : "no blockers"}`,
        body: `${participationLine(digest)}\n\n${body}`,
        link: `/app/summary?team=${team.id}&day=${lp.day}`,
        created_at: now.toISOString(),
      });
    }
    emit(db, team.org_id, "summary.ready", { team: { id: team.id, ref: team.external_ref, name: team.name }, day: lp.day, participation: digest.participation, blockers: digest.blockers.length }, now);
    report.summaries.push({ team: team.name, day: lp.day });
  }
  return report;
}
