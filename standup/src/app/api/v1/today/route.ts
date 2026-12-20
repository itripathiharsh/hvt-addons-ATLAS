import { ApiError, apiWrite } from "@/lib/server/api";
import { baseUrl } from "@/lib/server/session";
import { findCheckin, issueToken, teamsOf } from "@/lib/domain/checkins";
import { localParts } from "@/lib/time";

/**
 * For the Atlas My Work card. GET /api/v1/today?person=<ref>
 * → { day, pending: [{ team, answer_url }], submitted: [{ team, submitted_at, today }], skipped: [...] }
 * Each call mints a fresh single-use answer link for pending check-ins (links are stored hashed, so old ones can't be re-shown).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ref = url.searchParams.get("person");
  const origin = await baseUrl();
  return apiWrite(req, ({ db, orgId, now }) => {
    if (!ref) throw new ApiError(422, "person query parameter is required");
    const p = db.people.find((x) => x.org_id === orgId && x.external_ref === ref);
    if (!p) throw new ApiError(404, `No person with external_ref ${ref}`);
    const day = localParts(now, p.timezone).day;
    const out = { person_ref: ref, day, pending: [] as unknown[], submitted: [] as unknown[], skipped: [] as unknown[] };
    for (const t of teamsOf(db, p.id)) {
      const c = findCheckin(db, t.id, p.id, day);
      const team = { ref: t.external_ref, name: t.name };
      if (!c) continue; // not prompted yet today
      if (c.status === "submitted") out.submitted.push({ team, submitted_at: c.submitted_at, today: c.answers.today, edited_after_lock: c.edited_after_lock });
      else if (c.status === "skipped") out.skipped.push({ team, reason: c.skip_reason });
      else out.pending.push({ team, answer_url: `${origin}/a/${issueToken(db, p.id, t.id, day, now)}` });
    }
    return out;
  });
}
