import { ApiError, apiWrite, str } from "@/lib/server/api";
import { uid } from "@/lib/crypto";
import { DEFAULT_SCHEDULE } from "@/lib/domain/checkins";
import { audit } from "@/lib/domain/events";

/** Atlas team (or project) → Standup team. Body: { name, lead_ref?, member_refs[] } */
export async function PUT(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  return apiWrite(req, ({ db, orgId, now }, body) => {
    const name = str(body.name, "name", { required: true, max: 120 })!;
    const refs = body.member_refs;
    if (!Array.isArray(refs) || refs.some((r) => typeof r !== "string")) throw new ApiError(422, "member_refs must be an array of person refs");
    const byRef = (r: string) => db.people.find((p) => p.org_id === orgId && p.external_ref === r);
    const missing = (refs as string[]).filter((r) => !byRef(r));
    const leadRef = str(body.lead_ref, "lead_ref");
    if (leadRef && !byRef(leadRef)) missing.push(leadRef);
    if (missing.length) throw new ApiError(422, `Unknown person refs: ${[...new Set(missing)].join(", ")}. Sync them with PUT /api/v1/people/:ref first.`);

    let team = db.teams.find((t) => t.org_id === orgId && t.external_ref === ref);
    const created = !team;
    if (!team) {
      team = { id: uid(), org_id: orgId, external_ref: ref, name, lead_id: null, visibility: "team", summary_recipients: "lead" };
      db.teams.push(team);
      db.schedules.push(DEFAULT_SCHEDULE(team.id));
    }
    team.name = name;
    if (leadRef !== null) team.lead_id = byRef(leadRef)!.id;
    const ids = new Set((refs as string[]).map((r) => byRef(r)!.id));
    if (team.lead_id) ids.add(team.lead_id);
    const tid = team.id;
    db.team_members = db.team_members.filter((m) => m.team_id !== tid).concat([...ids].map((person_id) => ({ team_id: tid, person_id })));
    audit(db, orgId, "api", created ? "team.created" : "team.updated", ref, now);
    return { team: { id: team.id, external_ref: ref, name: team.name, lead_ref: leadRef, members: ids.size }, created };
  });
}
