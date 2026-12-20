import { ApiError, apiRead, isDay } from "@/lib/server/api";
import { buildDigest, participationLine } from "@/lib/domain/digest";
import { teamToday } from "@/lib/domain/checkins";

/** GET /api/v1/summary?team=<ref>&day=YYYY-MM-DD → { participation, blockers[], people: [{ name, today, yesterday }] } */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ref = url.searchParams.get("team");
  const dayParam = url.searchParams.get("day");
  return apiRead(req, ({ db, orgId, now }) => {
    if (!ref) throw new ApiError(422, "team query parameter is required");
    const team = db.teams.find((t) => t.org_id === orgId && (t.external_ref === ref || t.id === ref));
    if (!team) throw new ApiError(404, `No team with ref ${ref}`);
    if (dayParam && !isDay(dayParam)) throw new ApiError(422, "day must be YYYY-MM-DD");
    const day = dayParam ?? teamToday(db, team, now);
    const d = buildDigest(db, team, day);
    const ref_ = (id: string) => db.people.find((p) => p.id === id)?.external_ref ?? null;
    return {
      team: d.team,
      day,
      line: participationLine(d),
      participation: d.participation,
      blockers: d.blockers.map(({ raised_by_id, ...b }) => ({ ...b, raised_by_ref: ref_(raised_by_id) })),
      people: d.people.map((p) => ({ name: p.name, ref: db.people.find((x) => x.id === p.person_id)?.external_ref ?? null, today: p.today, yesterday: p.yesterday, tasks: p.tasks, edited_after_lock: p.edited })),
      mood: d.mood,
      summary_sent_at: db.summaries.find((s) => s.team_id === team.id && s.day === day)?.sent_at ?? null,
    };
  });
}
