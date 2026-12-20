/**
 * In-app JSON API used by Deskly's own pages (demo-session cookie auth).
 * The external, API-key API for Atlas lives under /api/v1.
 */
import type { NextRequest } from "next/server";
import { data } from "@/lib/data";
import { DomainError } from "@/lib/domain";
import { body, json, route, sessionOrThrow, baseUrl } from "@/lib/http";
import { ADMIN_ROLES, FRONT_DESK_ROLES, MANAGER_ROLES } from "@/lib/session";
import { addDays, istDay, weekStart } from "@/lib/time";
import type { Person } from "@/lib/types";

type Ctx = { params: Promise<{ path: string[] }> };
type H = (req: NextRequest, args: string[], me: Person) => Promise<Response>;

const q = (req: NextRequest, k: string) => req.nextUrl.searchParams.get(k);
const officeOf = async (req: NextRequest) => q(req, "office") ?? (await data.listOffices())[0].id;
const assertOfficeAccess = (me: Person, officeId: string) => {
  if (["office_manager", "front_desk"].includes(me.role) && me.office_id && me.office_id !== officeId) {
    throw new DomainError("forbidden", "You can only access your assigned office.", 403);
  }
};

const GET: Record<string, H> = {
  async version() {
    return json({ version: await data.storeVersion() });
  },
  async map(req) {
    const day = q(req, "day") ?? istDay();
    return json(await data.dayMap(await officeOf(req), day));
  },
  async week(req, _a, me) {
    const from = q(req, "from") ?? weekStart(istDay());
    const rawDays = Number(q(req, "days") ?? 14);
    const days = Math.max(1, Math.min(60, Number.isFinite(rawDays) ? Math.floor(rawDays) : 14));
    const to = addDays(from, days - 1);
    const office = await officeOf(req);
    const [mine, summary, bundle] = await Promise.all([data.myBookings(me.id, from, to), data.weekSummary(office, from, days), data.getOfficeBundle(office)]);
    return json({ from, to, today: istDay(), mine, summary, policy: bundle.policy, office: bundle.office });
  },
  async team(req, _a, me) {
    const day = q(req, "day") ?? istDay();
    return json(await data.sitWithTeam(me.id, await officeOf(req), day, 3));
  },
  async recurring(_req, _a, me) {
    return json(await data.listRecurring(me.id));
  },
  async rooms(req, args, me) {
    if (args[0] === "available") {
      const minutes = Math.max(15, Math.min(240, Number(q(req, "minutes") ?? 30) || 30));
      const start = new Date(Math.floor(Date.now() / 60_000) * 60_000);
      const end = new Date(start.getTime() + minutes * 60_000);
      const rooms = await data.availableRooms(await officeOf(req), start.toISOString(), end.toISOString(), Number(q(req, "capacity") ?? 1));
      return json({ starts_at: start.toISOString(), ends_at: end.toISOString(), rooms });
    }
    const day = q(req, "day") ?? istDay();
    const office = await officeOf(req);
    const [r, mine] = await Promise.all([data.roomDay(office, day), data.myRoomBookings(me.id)]);
    // Kiosk links are credentials: only managers get them.
    const display_tokens = MANAGER_ROLES.includes(me.role) ? await data.roomDisplayTokens(office) : {};
    return json({ day, ...r, mine, display_tokens, now: new Date().toISOString() });
  },
  async visitors(req, _a, me) {
    const scope = q(req, "scope") ?? "mine";
    const office = await officeOf(req);
    if (scope === "mine") return json(await data.listVisitors({ hostId: me.id }));
    await sessionOrThrow(FRONT_DESK_ROLES);
    assertOfficeAccess(me, office);
    if (scope === "today") return json(await data.listVisitors({ officeId: office, day: q(req, "day") ?? istDay() }));
    if (scope === "inside") return json(await data.listVisitors({ officeId: office, insideOnly: true }));
    return json(await data.listVisitors({ officeId: office, q: q(req, "q") ?? undefined }));
  },
  async notifications(_req, _a, me) {
    return json(await data.notificationsFor(me.id));
  },
  async "api-keys"() {
    await sessionOrThrow(ADMIN_ROLES);
    return json(await data.listApiKeys());
  },
  async analytics(req, _a, me) {
    await sessionOrThrow(MANAGER_ROLES);
    const office = await officeOf(req);
    assertOfficeAccess(me, office);
    return json(await data.analytics(office));
  },
  async today(req) {
    return json(await data.officeToday(await officeOf(req)));
  },
  async outbox(req, _a, me) {
    // The local "email" outbox + webhook log. In production these are real emails and HTTP deliveries.
    if (MANAGER_ROLES.includes(me.role)) {
      const [emails, webhooks, audit] = await Promise.all([data.listOutbox(100), data.listWebhookEvents(50), data.listAudit(60)]);
      return json({ emails, webhooks, audit });
    }
    const emails = (await data.listOutbox(200)).filter((m) => m.to_person_id === me.id || m.to_email?.toLowerCase() === me.email.toLowerCase());
    return json({ emails, webhooks: [], audit: [] });
  },
  async settings(req, _a, me) {
    await sessionOrThrow(MANAGER_ROLES);
    const office = await officeOf(req);
    assertOfficeAccess(me, office);
    const [bundle, org] = await Promise.all([data.getOfficeBundle(office), data.getOrg()]);
    return json({ office: bundle.office, policy: bundle.policy, capacity: bundle.capacity, desks: bundle.desks.filter((d) => d.active).length, org });
  },
  async floors(req, args, me) {
    await sessionOrThrow(MANAGER_ROLES);
    const office = await officeOf(req);
    assertOfficeAccess(me, office);
    const b = await data.getOfficeBundle(office);
    const floors = args[0] ? b.floors.filter((f) => f.id === args[0]) : b.floors;
    if (args[0] && !floors.length) throw new DomainError("not_found", "Floor not found.", 404);
    return json({ floors, zones: b.zones, desks: b.desks.filter((d) => d.active), rooms: b.rooms.filter((r) => r.active).map(({ display_token: _t, ...r }) => r) });
  },
  async people() {
    const people = await data.listPeople();
    return json(people.map((p) => ({ id: p.id, name: p.name, team: p.team, hue: p.hue })));
  },
};

const POST: Record<string, H> = {
  async "desk-bookings"(req, args, me) {
    const b = await body<{ day?: string; deskId?: string | null; replace?: boolean; days?: string[]; office?: string }>(req);
    const office = b.office ?? (await data.listOffices())[0].id;
    if (args[0] === "week") {
      // Book several days at once, auto-picking a desk near teammates for each (inside one write).
      if (!Array.isArray(b.days) || b.days.length === 0) throw new DomainError("invalid", "Pick at least one day.", 400);
      if (b.days.length > 31) throw new DomainError("invalid", "Book at most 31 days at once.", 400);
      return json({ results: await data.bookWeek(me.id, office, b.days) });
    }
    if (!b.day) throw new DomainError("invalid", "day is required.", 400);
    const deskId = b.deskId ?? (await data.pickDesk(me.id, office, b.day));
    if (!deskId) throw new DomainError("office_full", "There's no free desk left that day.", 422);
    return json(await data.bookDesk({ personId: me.id, deskId, day: b.day, replace: b.replace }), 201);
  },
  async checkin(req, _a, me) {
    const b = await body<{ deskId?: string | null }>(req);
    return json(await data.checkInDesk(me.id, b.deskId ?? null));
  },
  async recurring(req, _a, me) {
    const b = await body<{ deskId?: string | null; zoneId?: string | null; weekdays: number[]; until?: string | null }>(req);
    return json(await data.createRecurring({ personId: me.id, deskId: b.deskId ?? null, zoneId: b.zoneId ?? null, weekdays: b.weekdays ?? [], from: istDay(), until: b.until ?? null }), 201);
  },
  async "room-bookings"(req, args, me) {
    if (args[1] === "checkin") return json(await data.checkInRoom(args[0], me));
    const b = await body<{ roomId: string; title: string; startsAt: string; endsAt: string }>(req);
    return json(await data.bookRoom({ roomId: b.roomId, personId: me.id, title: b.title, startsAt: b.startsAt, endsAt: b.endsAt }), 201);
  },
  async visitors(req, args, me) {
    if (args[0]) {
      const { action } = await body<{ action: string }>(req);
      if (action === "checkout") return json(await data.checkOutVisitor(args[0], me));
      if (action === "reissue") {
        const r = await data.reissuePass(args[0], me);
        return json({ visitor: { ...r.visitor, pass_token_hash: undefined }, code: r.code, pass_url: `${baseUrl(req)}/pass/${r.code}` });
      }
      if (action === "cancel" || action === "approve" || action === "deny") return json(await data.setVisitorStatus(args[0], me, action));
      throw new DomainError("invalid", "Unknown action.", 400);
    }
    const b = await body<{ name: string; email?: string; phone?: string; company?: string; purpose?: string; expectedAt: string; hostId?: string; walkIn?: boolean; office?: string }>(req);
    let hostId = me.id;
    let walkIn = !!b.walkIn;
    if (b.walkIn || (b.hostId && b.hostId !== me.id)) {
      await sessionOrThrow(FRONT_DESK_ROLES);
      if (!b.hostId) throw new DomainError("invalid", "Pick the host.", 400);
      hostId = b.hostId;
      // Front desk registering someone else's guest must always require host approval.
      if (me.role === "front_desk" && hostId !== me.id) walkIn = true;
    }
    const officeId = b.office ?? (await data.listOffices())[0].id;
    assertOfficeAccess(me, officeId);
    const r = await data.inviteVisitor({ ...b, hostId, officeId, walkIn });
    return json({ visitor: { ...r.visitor, pass_token_hash: undefined }, code: r.code, pass_url: `${baseUrl(req)}/pass/${r.code}` }, 201);
  },
  async frontdesk(req, args, me) {
    await sessionOrThrow(FRONT_DESK_ROLES);
    const b = await body<{ code: string; ndaAccepted?: boolean }>(req);
    if (args[0] === "lookup") {
      const r = await data.lookupPass(b.code ?? "");
      if (!r) throw new DomainError("invalid_pass", "No pass matches that code. Check the letters, or register them as a walk-in.", 404);
      return json({ ...r, visitor: { ...r.visitor, pass_token_hash: undefined }, nda: { required: r.org.nda_required, text: r.org.nda_text } });
    }
    if (args[0] === "checkin") return json(await data.checkInVisitor(b.code ?? "", me, { ndaAccepted: b.ndaAccepted }));
    throw new DomainError("not_found", "Unknown front-desk action.", 404);
  },
  async notifications(_req, _a, me) {
    return json(await data.markNotificationsRead(me.id));
  },
  async "api-keys"(req, _a, me) {
    await sessionOrThrow(ADMIN_ROLES);
    const b = await body<{ name: string }>(req);
    return json(await data.createApiKey(b.name ?? "Atlas", me), 201);
  },
  async floors(req, _a, me) {
    await sessionOrThrow(MANAGER_ROLES);
    const b = await body<{ name: string; office?: string }>(req);
    const officeId = b.office ?? (await data.listOffices())[0].id;
    assertOfficeAccess(me, officeId);
    return json(await data.addFloor(officeId, b.name ?? "", me), 201);
  },
  async jobs() {
    await sessionOrThrow(MANAGER_ROLES);
    return json(await data.runJobs());
  },
  async demo(_req, args, me) {
    await sessionOrThrow(ADMIN_ROLES);
    if (args[0] !== "reset") throw new DomainError("not_found", "Unknown.", 404);
    await data.resetDemo();
    return json({ ok: true, by: me.id });
  },
  async rooms(_req, args) {
    await sessionOrThrow(MANAGER_ROLES);
    if (args[1] === "rotate-display") return json(await data.rotateDisplayToken(args[0]));
    throw new DomainError("not_found", "Unknown.", 404);
  },
};

const PUT: Record<string, H> = {
  async floors(req, args, me) {
    await sessionOrThrow(MANAGER_ROLES);
    return json(await data.saveFloorLayout(args[0], await body(req), me));
  },
};

const PATCH: Record<string, H> = {
  async office(req, _a, me) {
    await sessionOrThrow(MANAGER_ROLES);
    const officeId = q(req, "office") ?? (await data.listOffices())[0].id;
    assertOfficeAccess(me, officeId);
    return json(await data.updateOfficeSettings(officeId, await body(req), me));
  },
  async org(req, _a, me) {
    await sessionOrThrow(ADMIN_ROLES);
    return json(await data.updateOrgSettings(await body(req), me));
  },
  async zones(req, args, me) {
    await sessionOrThrow(MANAGER_ROLES);
    return json(await data.updateZone(args[0], await body(req), me));
  },
};

const DELETE: Record<string, H> = {
  async "desk-bookings"(_req, args, me) {
    return json(await data.cancelDeskBooking(args[0], me));
  },
  async "room-bookings"(_req, args, me) {
    return json(await data.cancelRoomBooking(args[0], me));
  },
  async recurring(_req, args, me) {
    return json(await data.deleteRecurring(args[0], me));
  },
  async "api-keys"(_req, args, me) {
    await sessionOrThrow(ADMIN_ROLES);
    return json(await data.revokeApiKey(args[0], me));
  },
};

function dispatch(table: Record<string, H>) {
  return route<Ctx>(async (req, ctx) => {
    const [name, ...args] = (await ctx.params).path;
    const h = table[name];
    if (!h) throw new DomainError("not_found", "No such endpoint.", 404);
    const me = await sessionOrThrow();
    return h(req, args, me);
  });
}

const get = dispatch(GET);
const post = dispatch(POST);
const put = dispatch(PUT);
const patch = dispatch(PATCH);
const del = dispatch(DELETE);
export { get as GET, post as POST, put as PUT, patch as PATCH, del as DELETE };
export const dynamic = "force-dynamic";
