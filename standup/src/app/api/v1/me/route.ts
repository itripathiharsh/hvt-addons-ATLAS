import { apiRead } from "@/lib/server/api";
import { isSupabaseConfigured } from "@/lib/store";

export async function GET(req: Request) {
  return apiRead(req, ({ db, key, orgId }) => {
    const org = db.organisations.find((o) => o.id === orgId);
    return {
      product: "standup",
      api_version: "v1",
      mode: isSupabaseConfigured() ? "supabase" : "local",
      organisation: org ? { id: org.id, name: org.name, slug: org.slug } : null,
      key: { id: key.id, name: key.name, prefix: key.prefix, created_at: key.created_at },
      counts: {
        people: db.people.filter((p) => p.org_id === orgId && p.active).length,
        teams: db.teams.filter((t) => t.org_id === orgId).length,
        open_blockers: db.blockers.filter((b) => b.status !== "resolved" && db.teams.some((t) => t.id === b.team_id && t.org_id === orgId)).length,
      },
    };
  });
}
