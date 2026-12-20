import { ApiError, apiWrite, isDay, str } from "@/lib/server/api";
import { uid } from "@/lib/crypto";

/**
 * Approved leave from Atlas. Body: { person_ref, days: ['2026-12-24'], source?: 'atlas_leave', note?, remove?: boolean }
 * Idempotent: the same day is stored once. remove: true deletes those days (leave cancelled).
 */
export async function PUT(req: Request) {
  return apiWrite(req, ({ db, orgId }, body) => {
    const ref = str(body.person_ref, "person_ref", { required: true })!;
    const p = db.people.find((x) => x.org_id === orgId && x.external_ref === ref);
    if (!p) throw new ApiError(404, `No person with external_ref ${ref}`);
    if (!Array.isArray(body.days) || !body.days.length || body.days.length > 366) throw new ApiError(422, "days must be a non-empty array of YYYY-MM-DD");
    const days = [...new Set(body.days as unknown[])];
    for (const d of days) if (typeof d !== "string" || !isDay(d)) throw new ApiError(422, `Invalid day: ${String(d)}`);
    const source = body.source === "manual" ? "manual" : "atlas_leave";
    const note = str(body.note, "note", { max: 200 });
    const added: string[] = [];
    const removed: string[] = [];
    for (const day of days as string[]) {
      const idx = db.absences.findIndex((a) => a.person_id === p.id && a.day === day && a.source === source);
      if (body.remove === true) {
        if (idx >= 0) { db.absences.splice(idx, 1); removed.push(day); }
        for (const c of db.checkins) if (c.person_id === p.id && c.day === day && c.status === "skipped" && c.skip_reason === (source === "atlas_leave" ? "On leave" : "Off today")) { c.status = "pending"; c.skip_reason = null; }
      } else {
        if (idx < 0) { db.absences.push({ id: uid(), person_id: p.id, day, source, note }); added.push(day); }
        // Leave approved after the prompt went out: take them off today's list.
        for (const c of db.checkins) if (c.person_id === p.id && c.day === day && c.status === "pending") { c.status = "skipped"; c.skip_reason = source === "atlas_leave" ? "On leave" : "Off today"; }
      }
    }
    return { person_ref: ref, added, removed, total: db.absences.filter((a) => a.person_id === p.id).length };
  });
}
