import type { Blocker, DB, Severity } from "../types";
import { uid } from "../crypto";
import { daysBetween } from "../time";
import { emit } from "./events";

export function personRef(db: DB, id: string | null) {
  if (!id) return null;
  const p = db.people.find((x) => x.id === id);
  return p ? { id: p.id, ref: p.external_ref, name: p.name } : null;
}

function teamOrg(db: DB, teamId: string) {
  return db.teams.find((t) => t.id === teamId)?.org_id ?? "";
}

export function blockerPayload(db: DB, b: Blocker) {
  const team = db.teams.find((t) => t.id === b.team_id);
  return {
    blocker_id: b.id,
    team: team ? { id: team.id, ref: team.external_ref, name: team.name } : null,
    text: b.text,
    severity: b.severity,
    status: b.status,
    raised_by: personRef(db, b.raised_by),
    unblocker: personRef(db, b.unblocker_id),
    project_ref: b.project_ref,
    opened_on: b.opened_on,
    resolved_at: b.resolved_at,
    carried_days: b.carried_days,
  };
}

export function openBlocker(
  db: DB,
  input: { team_id: string; raised_by: string; text: string; severity: Severity; unblocker_id: string | null; project_ref: string | null; checkin_id: string | null; day: string },
  now: Date,
): Blocker {
  const b: Blocker = {
    id: uid(),
    team_id: input.team_id,
    checkin_id: input.checkin_id,
    raised_by: input.raised_by,
    text: input.text.trim(),
    unblocker_id: input.unblocker_id,
    severity: input.severity,
    status: "open",
    opened_on: input.day,
    created_at: now.toISOString(),
    acknowledged_at: null,
    resolved_at: null,
    resolved_by: null,
    resolution_note: null,
    project_ref: input.project_ref,
    carried_days: 0,
    last_carried_on: input.day,
  };
  db.blockers.push(b);
  emit(db, teamOrg(db, b.team_id), "blocker.opened", blockerPayload(db, b), now);
  if (b.unblocker_id) {
    const u = db.people.find((p) => p.id === b.unblocker_id);
    const raiser = db.people.find((p) => p.id === b.raised_by);
    if (u) {
      db.outbox.push({
        id: uid(),
        kind: "blocker",
        to: u.email,
        to_person_id: u.id,
        subject: `${raiser?.name ?? "Someone"} needs you to unblock them`,
        body: `"${b.text}"\n\nSeverity: ${b.severity === "blocked" ? "fully blocked" : "slowing me down"}. You can acknowledge or resolve it on the blocker board.`,
        link: `/app/blockers?team=${b.team_id}`,
        created_at: now.toISOString(),
      });
    }
  }
  return b;
}

export function acknowledgeBlocker(db: DB, id: string, now: Date) {
  const b = db.blockers.find((x) => x.id === id);
  if (!b || b.status !== "open") return b;
  b.status = "acknowledged";
  b.acknowledged_at = now.toISOString();
  return b;
}

export function resolveBlocker(db: DB, id: string, by: string | null, note: string | null, now: Date) {
  const b = db.blockers.find((x) => x.id === id);
  if (!b || b.status === "resolved") return b;
  b.status = "resolved";
  b.resolved_at = now.toISOString();
  b.resolved_by = by;
  b.resolution_note = note?.trim() || null;
  emit(db, teamOrg(db, b.team_id), "blocker.resolved", blockerPayload(db, b), now);
  return b;
}

/**
 * Carries a person's unresolved blockers into a new standup day. Idempotent: a blocker
 * is carried at most once per day, so re-running the scheduler never double-counts.
 */
export function carryOver(db: DB, teamId: string, personId: string, day: string): Blocker[] {
  const carried: Blocker[] = [];
  for (const b of db.blockers) {
    if (b.team_id !== teamId || b.raised_by !== personId || b.status === "resolved") continue;
    if (b.opened_on >= day) continue;
    if (b.last_carried_on !== null && b.last_carried_on >= day) continue;
    b.carried_days += 1;
    b.last_carried_on = day;
    carried.push(b);
  }
  return carried;
}

export function blockerAgeDays(b: Blocker, today: string) {
  return Math.max(0, daysBetween(b.opened_on, today));
}

/** Open first, oldest first. */
export function sortBoard(list: Blocker[]) {
  const rank = { open: 0, acknowledged: 1, resolved: 2 } as const;
  return [...list].sort((a, b) => rank[a.status] - rank[b.status] || a.created_at.localeCompare(b.created_at));
}
