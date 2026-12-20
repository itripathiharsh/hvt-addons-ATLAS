import { ApiError, apiRead } from "@/lib/server/api";
import { blockerPayload, sortBoard } from "@/lib/domain/blockers";

/** GET /api/v1/blockers?status=open|acknowledged|resolved|unresolved&project_ref=&team= — feeds Atlas project health. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? "unresolved";
  const project = url.searchParams.get("project_ref");
  const teamRef = url.searchParams.get("team");
  return apiRead(req, ({ db, orgId }) => {
    if (!["open", "acknowledged", "resolved", "unresolved", "all"].includes(status)) throw new ApiError(422, "status must be open, acknowledged, resolved, unresolved or all");
    const teams = new Set(db.teams.filter((t) => t.org_id === orgId && (!teamRef || t.external_ref === teamRef || t.id === teamRef)).map((t) => t.id));
    const list = db.blockers.filter(
      (b) =>
        teams.has(b.team_id) &&
        (status === "all" || (status === "unresolved" ? b.status !== "resolved" : b.status === status)) &&
        (!project || b.project_ref === project),
    );
    return { count: list.length, blockers: sortBoard(list).map((b) => blockerPayload(db, b)) };
  });
}
