import { data } from "@/lib/data";
import { apiKeyOrThrow, body, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ external_ref: string }> };

/** Atlas syncs its roster: upsert one person by their Atlas profile id. */
export const PUT = route<Ctx>(async (req, ctx) => {
  await apiKeyOrThrow(req);
  const { external_ref } = await ctx.params;
  const b = await body<{ email?: string; name?: string; team?: string; photo_url?: string | null; active?: boolean }>(req);
  const { person, created } = await data.upsertPersonByRef(decodeURIComponent(external_ref), b);
  return json({ person: { external_ref: person.external_ref, email: person.email, name: person.name, team: person.team, active: person.active }, created }, created ? 201 : 200);
});
