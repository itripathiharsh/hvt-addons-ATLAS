import { ApiError, apiWrite, str } from "@/lib/server/api";
import { uid } from "@/lib/crypto";
import { audit } from "@/lib/domain/events";

/** Roster sync from Atlas. Upserts by external_ref. Body: { email, name, state_code?, timezone?, title?, city?, active? } */
export async function PUT(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  return apiWrite(req, ({ db, orgId, now }, body) => {
    const email = str(body.email, "email", { required: true, max: 200 })!.toLowerCase();
    const name = str(body.name, "name", { required: true, max: 120 })!;
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new ApiError(422, "email is not valid");
    const state = str(body.state_code, "state_code", { max: 4 })?.toUpperCase() ?? null;
    const tz = str(body.timezone, "timezone", { max: 60 });
    if (tz) {
      try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { throw new ApiError(422, "timezone must be an IANA zone, e.g. Asia/Kolkata"); }
    }
    let p = db.people.find((x) => x.org_id === orgId && x.external_ref === ref);
    const created = !p;
    if (!p) {
      p = { id: uid(), org_id: orgId, external_ref: ref, email, name, title: "", city: "", timezone: "Asia/Kolkata", state_code: null, active: true };
      db.people.push(p);
      db.memberships.push({ org_id: orgId, person_id: p.id, role: "member" });
    }
    p.email = email;
    p.name = name;
    if ("state_code" in body) p.state_code = state;
    if (tz) p.timezone = tz;
    if (typeof body.title === "string") p.title = body.title.slice(0, 120);
    if (typeof body.city === "string") p.city = body.city.slice(0, 80);
    if (typeof body.active === "boolean") p.active = body.active;
    audit(db, orgId, "api", created ? "person.created" : "person.updated", ref, now);
    return { person: { id: p.id, external_ref: p.external_ref, email: p.email, name: p.name, state_code: p.state_code, timezone: p.timezone, active: p.active }, created };
  });
}
