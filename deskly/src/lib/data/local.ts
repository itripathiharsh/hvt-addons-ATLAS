/**
 * The full Deskly data layer over the local JSON store.
 * Every write goes through mutate(), which is atomic in-process.
 */
import type {
  DB,
  Desk,
  DeskBooking,
  Floor,
  Half,
  Office,
  OutboxMessage,
  Person,
  Policy,
  Room,
  RoomBooking,
  Visitor,
  WebhookEvent,
  Zone,
} from "../types";
import { mutate, readDb, resetDb } from "./store";
import {
  ACTIVE_DESK,
  ACTIVE_ROOM,
  DomainError,
  findDeskConflict,
  findPersonConflict,
  findRoomConflict,
  isPassUsable,
  isPastCutoff,
  passExpiresAt,
  purgeExpiredVisitors,
  rangesOverlap,
  releaseNoShows,
  releaseUnusedRooms,
  validateRoomSlot,
  visitorDeleteAfter,
} from "../domain";
import { addDays, daysBetween, fmtDay, fmtTime, istDay, istInstant, weekStart, weekday } from "../time";
import { hashPassCode, newApiKey, newDisplayToken, newPassCode, safeEqualHex, sha256, uid } from "../crypto";

// ---------------------------------------------------------------- helpers

function shiftTime(t: string, mins: number) {
  const [h, m] = t.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Rooms as everyone may see them: the kiosk display token is a credential, so it's stripped. */
export type PublicRoom = Omit<Room, "display_token">;
const publicRoom = ({ display_token: _t, ...r }: Room): PublicRoom => r;

const nowIso = (now: Date) => now.toISOString();

function audit(db: DB, actor: string, action: string, detail: string, now: Date) {
  db.audit_log.push({ id: uid(), actor, action, detail, at: nowIso(now) });
  if (db.audit_log.length > 2000) db.audit_log.splice(0, db.audit_log.length - 2000);
}

function emit(db: DB, type: WebhookEvent["type"], payload: Record<string, unknown>, now: Date) {
  db.webhook_events.push({ id: uid(), type, payload, created_at: nowIso(now) });
  if (db.webhook_events.length > 1000) db.webhook_events.splice(0, db.webhook_events.length - 1000);
}

function send(db: DB, msg: Omit<OutboxMessage, "id" | "created_at" | "read_at">, now: Date) {
  db.outbox.push({ ...msg, id: uid(), created_at: nowIso(now), read_at: null });
}

function must<T>(v: T | undefined | null, what: string): T {
  if (!v) throw new DomainError("not_found", `${what} not found.`, 404);
  return v;
}

function officeOfFloor(db: DB, floorId: string): Office {
  const floor = must(db.floors.find((f) => f.id === floorId), "Floor");
  return must(db.offices.find((o) => o.id === floor.office_id), "Office");
}

function policyFor(db: DB, officeId: string): Policy {
  return db.policies.find((p) => p.office_id === officeId) ?? { office_id: officeId, max_days_ahead: 14, max_bookings_per_week: 5, office_days_target: 3 };
}

function officeDesks(db: DB, officeId: string): Desk[] {
  const floorIds = new Set(db.floors.filter((f) => f.office_id === officeId).map((f) => f.id));
  return db.desks.filter((d) => floorIds.has(d.floor_id) && d.active);
}

function officeRooms(db: DB, officeId: string): Room[] {
  const floorIds = new Set(db.floors.filter((f) => f.office_id === officeId).map((f) => f.id));
  return db.rooms.filter((r) => floorIds.has(r.floor_id) && r.active);
}

export function capacityCount(db: DB, officeId: string): number {
  const office = must(db.offices.find((o) => o.id === officeId), "Office");
  return Math.floor((officeDesks(db, officeId).length * office.capacity_pct) / 100);
}

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

export type PublicPerson = Pick<Person, "id" | "name" | "team" | "hue" | "photo_url">;
const pub = (p: Person | undefined): PublicPerson | null => (p ? { id: p.id, name: p.name, team: p.team, hue: p.hue, photo_url: p.photo_url } : null);

// ---------------------------------------------------------------- reads

export function storeVersion() {
  return readDb().version;
}

export function getOrg() {
  return readDb().organisations[0];
}

export function getPerson(id: string): Person | undefined {
  return readDb().people.find((p) => p.id === id);
}

export function listPeople(): Person[] {
  return readDb().people.filter((p) => p.active);
}

export function listOffices(): Office[] {
  return readDb().offices;
}

export function getOfficeBundle(officeId?: string) {
  const db = readDb();
  const office = officeId ? db.offices.find((o) => o.id === officeId) : db.offices[0];
  const o = must(office, "Office");
  const floors = db.floors.filter((f) => f.office_id === o.id).sort((a, b) => a.sort - b.sort);
  const floorIds = new Set(floors.map((f) => f.id));
  return {
    office: o,
    policy: policyFor(db, o.id),
    floors,
    zones: db.zones.filter((z) => floorIds.has(z.floor_id)),
    desks: db.desks.filter((d) => floorIds.has(d.floor_id)),
    rooms: db.rooms.filter((r) => floorIds.has(r.floor_id)),
    capacity: capacityCount(db, o.id),
  };
}

/** Everything the live floor map needs for one day. */
export function dayMap(officeId: string, day: string) {
  const db = readDb();
  const bundle = getOfficeBundle(officeId);
  const deskIds = new Set(bundle.desks.map((d) => d.id));
  const people = new Map(db.people.map((p) => [p.id, p]));
  const bookings = db.desk_bookings
    .filter((b) => b.day === day && deskIds.has(b.desk_id) && ACTIVE_DESK.has(b.status))
    .map((b) => ({ id: b.id, desk_id: b.desk_id, status: b.status, half: b.half, checked_in_at: b.checked_in_at, person: pub(people.get(b.person_id)) }));
  const now = new Date();
  const isToday = day === istDay(now);
  const room_status: Record<string, { busy: boolean; label: string }> = {};
  for (const r of bundle.rooms) {
    const list = db.room_bookings
      .filter((b) => b.room_id === r.id && ACTIVE_ROOM.has(b.status) && istDay(b.starts_at) === day)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    if (!isToday) {
      room_status[r.id] = { busy: false, label: list.length ? `${list.length} booking${list.length === 1 ? "" : "s"}` : "Free all day" };
      continue;
    }
    const cur = list.find((b) => new Date(b.starts_at) <= now && new Date(b.ends_at) > now);
    const next = list.find((b) => new Date(b.starts_at) > now);
    room_status[r.id] = cur
      ? { busy: true, label: `Busy · ${cur.title}` }
      : { busy: false, label: next ? `Free until ${fmtTime(next.starts_at)}` : "Free" };
  }
  return { ...bundle, rooms: bundle.rooms.map(publicRoom), day, bookings, room_status };
}

export function myBookings(personId: string, from: string, to: string) {
  const db = readDb();
  const desks = new Map(db.desks.map((d) => [d.id, d]));
  return db.desk_bookings
    .filter((b) => b.person_id === personId && b.day >= from && b.day <= to && b.status !== "cancelled")
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((b) => ({ ...b, desk: desks.get(b.desk_id) }));
}

export function weekSummary(officeId: string, from: string, days: number) {
  const db = readDb();
  const deskIds = new Set(officeDesks(db, officeId).map((d) => d.id));
  const cap = capacityCount(db, officeId);
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    const booked = db.desk_bookings.filter((b) => b.day === day && deskIds.has(b.desk_id) && ACTIVE_DESK.has(b.status)).length;
    return { day, booked, capacity: cap };
  });
}

export function teammatesOn(personId: string, day: string) {
  return teammatesInDb(readDb(), personId, day);
}

export function teammatesInDb(db: DB, personId: string, day: string) {
  const me = must(db.people.find((p) => p.id === personId), "Person");
  const desks = new Map(db.desks.map((d) => [d.id, d]));
  return db.desk_bookings
    .filter((b) => b.day === day && ACTIVE_DESK.has(b.status) && b.person_id !== personId)
    .map((b) => ({ b, p: db.people.find((p) => p.id === b.person_id)! }))
    .filter(({ p }) => p && p.team === me.team)
    .map(({ b, p }) => ({ person: pub(p)!, desk: desks.get(b.desk_id)! }));
}

/** Free desks nearest to teammates who are in that day. */
export function sitWithTeam(personId: string, officeId: string, day: string, limit = 3) {
  return sitWithTeamInDb(readDb(), personId, officeId, day, limit);
}

export function sitWithTeamInDb(db: DB, personId: string, officeId: string, day: string, limit = 3) {
  const mates = teammatesInDb(db, personId, day).filter((m) => m.desk);
  const me = must(db.people.find((p) => p.id === personId), "Person");
  const desks = officeDesks(db, officeId);
  const takenIds = new Set(db.desk_bookings.filter((b) => b.day === day && ACTIVE_DESK.has(b.status)).map((b) => b.desk_id));
  const zones = new Map(db.zones.map((z) => [z.id, z]));
  const wd = weekday(day);
  const free = desks.filter((d) => {
    if (takenIds.has(d.id)) return false;
    if (d.kind === "assigned" && d.assigned_person_id !== personId) return false;
    const z = d.zone_id ? zones.get(d.zone_id) : undefined;
    if (z?.reserved_team && z.reserved_days.includes(wd) && z.reserved_team !== me.team) return false;
    return true;
  });
  if (mates.length === 0) return { mates, suggestions: [] as { desk: Desk; near: PublicPerson; distance: number }[] };
  const suggestions = free
    .map((d) => {
      let best = { distance: Infinity, near: mates[0].person };
      for (const m of mates) {
        if (m.desk.floor_id !== d.floor_id) continue;
        const dist = Math.hypot(m.desk.x - d.x, m.desk.y - d.y);
        if (dist < best.distance) best = { distance: dist, near: m.person };
      }
      return { desk: d, ...best };
    })
    .filter((s) => Number.isFinite(s.distance))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
  return { mates, suggestions };
}

// ---------------------------------------------------------------- desk writes

export interface BookDeskInput {
  personId: string;
  deskId: string;
  day: string;
  half?: Half;
  source?: DeskBooking["source"];
  recurringId?: string | null;
  /** Move an existing booking that day to this desk instead of failing. */
  replace?: boolean;
}

export function bookDeskInDb(db: DB, input: BookDeskInput, now: Date): DeskBooking {
  const half = input.half ?? "full";
  if (!isDay(input.day)) throw new DomainError("invalid_day", "Day must be YYYY-MM-DD.", 400);
  const person = must(db.people.find((p) => p.id === input.personId && p.active), "Person");
  const desk = must(db.desks.find((d) => d.id === input.deskId), "Desk");
  if (!desk.active) throw new DomainError("desk_inactive", `Desk ${desk.code} is not in use.`);
  const office = officeOfFloor(db, desk.floor_id);
  const policy = policyFor(db, office.id);
  const today = istDay(now);
  if (input.day < today) throw new DomainError("past_day", "You can't book a day that has already gone.", 400);
  if (daysBetween(today, input.day) > policy.max_days_ahead)
    throw new DomainError("too_far_ahead", `Desks can be booked up to ${policy.max_days_ahead} days ahead.`, 422);
  if (desk.kind === "assigned" && desk.assigned_person_id !== person.id)
    throw new DomainError("desk_assigned", `${desk.code} is a permanent desk for someone else.`);
  const zone = desk.zone_id ? db.zones.find((z) => z.id === desk.zone_id) : undefined;
  if (zone?.reserved_team && zone.reserved_days.includes(weekday(input.day)) && zone.reserved_team !== person.team)
    throw new DomainError("zone_reserved", `${zone.name} is reserved for ${zone.reserved_team} on ${fmtDay(input.day).split(" ")[0]}s.`);

  const clash = findDeskConflict(db.desk_bookings, desk.id, input.day, half);
  if (clash) {
    if (clash.person_id === person.id) return clash;
    const who = db.people.find((p) => p.id === clash.person_id)?.name ?? "someone";
    throw new DomainError("desk_taken", `${desk.code} is already booked by ${who} on ${fmtDay(input.day)}.`);
  }
  const mine = findPersonConflict(db.desk_bookings, person.id, input.day, half);
  if (mine) {
    if (!input.replace) {
      const code = db.desks.find((d) => d.id === mine.desk_id)?.code;
      throw new DomainError("already_booked", `You already have ${code} on ${fmtDay(input.day)}.`);
    }
    if (mine.status === "checked_in") throw new DomainError("already_checked_in", "You've already checked in today; ask the office manager to move you.");
    mine.status = "cancelled";
  }

  // Policy: bookings per IST week (Mon–Sun) and the office capacity cap.
  const ws = weekStart(input.day);
  const we = addDays(ws, 6);
  const weekCount = db.desk_bookings.filter(
    (b) => b.person_id === person.id && b.day >= ws && b.day <= we && ACTIVE_DESK.has(b.status),
  ).length;
  if (weekCount >= policy.max_bookings_per_week)
    throw new DomainError("week_limit", `The office policy allows ${policy.max_bookings_per_week} desk days per week.`, 422);
  const deskIds = new Set(officeDesks(db, office.id).map((d) => d.id));
  const dayCount = db.desk_bookings.filter((b) => b.day === input.day && deskIds.has(b.desk_id) && ACTIVE_DESK.has(b.status)).length;
  if (dayCount >= capacityCount(db, office.id))
    throw new DomainError("office_full", `${office.name} is at its ${office.capacity_pct}% capacity cap on ${fmtDay(input.day)}.`, 422);

  // Booking today after the cutoff means you're here: it counts as checked in.
  const lateToday = input.day === today && isPastCutoff(today, now, office.checkin_cutoff);
  const b: DeskBooking = {
    id: uid(),
    desk_id: desk.id,
    person_id: person.id,
    day: input.day,
    half,
    status: lateToday ? "checked_in" : "booked",
    checked_in_at: lateToday ? nowIso(now) : null,
    source: input.source ?? "web",
    recurring_id: input.recurringId ?? null,
    created_at: nowIso(now),
  };
  db.desk_bookings.push(b);
  if (lateToday) emit(db, "desk.checked_in", deskEventPayload(db, b, office), now);
  return b;
}

function deskEventPayload(db: DB, b: DeskBooking, office: Office) {
  const p = db.people.find((x) => x.id === b.person_id);
  const d = db.desks.find((x) => x.id === b.desk_id);
  return { person_ref: p?.external_ref ?? null, person_email: p?.email, office_id: office.id, office_name: office.name, desk: d?.code, day: b.day, at: b.checked_in_at };
}

export function bookDesk(input: BookDeskInput, now = new Date()) {
  return mutate((db) => {
    const b = bookDeskInDb(db, input, now);
    audit(db, input.personId, "desk.booked", `${db.desks.find((d) => d.id === b.desk_id)?.code} on ${b.day}`, now);
    return b;
  });
}

/** Book several days in one go; returns per-day results instead of failing all. */
export function bookDays(personId: string, deskByDay: Record<string, string>, now = new Date()) {
  return mutate((db) => {
    const results: { day: string; ok: boolean; message?: string; booking?: DeskBooking }[] = [];
    for (const [day, deskId] of Object.entries(deskByDay)) {
      try {
        const booking = bookDeskInDb(db, { personId, deskId, day }, now);
        results.push({ day, ok: true, booking });
      } catch (e) {
        results.push({ day, ok: false, message: e instanceof Error ? e.message : String(e) });
      }
    }
    audit(db, personId, "desk.booked_week", results.filter((r) => r.ok).map((r) => r.day).join(", "), now);
    return results;
  });
}

/**
 * Book several days, picking a desk near teammates for each, inside ONE write.
 * Picking inside the mutation means two people booking at the same moment can
 * never be handed the same desk (the second simply gets the next best one).
 */
export function bookWeek(personId: string, officeId: string, days: string[], now = new Date()) {
  return mutate((db) => {
    const results: { day: string; ok: boolean; message?: string; booking?: DeskBooking }[] = [];
    for (const day of [...new Set(days)].sort()) {
      try {
        const existing = findPersonConflict(db.desk_bookings, personId, day);
        if (existing) {
          results.push({ day, ok: true, booking: existing });
          continue;
        }
        const deskId = pickDeskInDb(db, personId, officeId, day);
        if (!deskId) throw new DomainError("office_full", "No free desk left that day.", 422);
        results.push({ day, ok: true, booking: bookDeskInDb(db, { personId, deskId, day }, now) });
      } catch (e) {
        results.push({ day, ok: false, message: e instanceof Error ? e.message : String(e) });
      }
    }
    audit(db, personId, "desk.booked_week", results.filter((r) => r.ok).map((r) => r.day).join(", "), now);
    return results;
  });
}

/** The best free desk for a person on a day: their usual zone, near teammates. */
export function pickDesk(personId: string, officeId: string, day: string): string | null {
  return pickDeskInDb(readDb(), personId, officeId, day);
}

export function pickDeskInDb(db: DB, personId: string, officeId: string, day: string): string | null {
  const s = sitWithTeamInDb(db, personId, officeId, day, 1);
  if (s.suggestions[0]) return s.suggestions[0].desk.id;
  const me = db.people.find((p) => p.id === personId);
  const taken = new Set(db.desk_bookings.filter((b) => b.day === day && ACTIVE_DESK.has(b.status)).map((b) => b.desk_id));
  const wd = weekday(day);
  const zones = new Map(db.zones.map((z) => [z.id, z]));
  const own = officeDesks(db, officeId).find((d) => d.assigned_person_id === personId);
  if (own && !taken.has(own.id)) return own.id;
  const free = officeDesks(db, officeId).filter((d) => {
    if (taken.has(d.id) || d.kind === "assigned") return false;
    const z = d.zone_id ? zones.get(d.zone_id) : undefined;
    return !(z?.reserved_team && z.reserved_days.includes(wd) && z.reserved_team !== me?.team);
  });
  return free[0]?.id ?? null;
}

export function cancelDeskBooking(bookingId: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const b = must(db.desk_bookings.find((x) => x.id === bookingId), "Booking");
    const canManage = ["owner", "admin", "office_manager"].includes(actor.role);
    if (b.person_id !== actor.id && !canManage) throw new DomainError("forbidden", "You can only cancel your own bookings.", 403);
    if (!ACTIVE_DESK.has(b.status)) throw new DomainError("not_active", "That booking is no longer active.");
    if (b.day < istDay(now)) throw new DomainError("past_day", "Past bookings can't be cancelled.", 400);
    b.status = "cancelled";
    audit(db, actor.id, "desk.cancelled", `${b.day}`, now);
    return b;
  });
}

/**
 * Check in at a desk: from the "Check in" button (no deskId) or by scanning the
 * desk's QR sticker (deskId). Scanning a free desk with no booking books it.
 */
export function checkInDesk(personId: string, deskId: string | null, now = new Date()) {
  return mutate((db) => {
    const today = istDay(now);
    let b = db.desk_bookings.find((x) => x.person_id === personId && x.day === today && ACTIVE_DESK.has(x.status));
    if (deskId && b && b.desk_id !== deskId) {
      const code = db.desks.find((d) => d.id === b!.desk_id)?.code;
      throw new DomainError("other_desk", `Your booking today is ${code}. Scan that desk, or change your booking first.`);
    }
    let fresh = false;
    if (!b && deskId) {
      b = bookDeskInDb(db, { personId, deskId, day: today }, now);
      fresh = true;
    }
    if (!b) throw new DomainError("no_booking", "You don't have a desk booked today.", 404);
    const desk = must(db.desks.find((d) => d.id === b!.desk_id), "Desk");
    const office = officeOfFloor(db, desk.floor_id);
    if (b.status === "checked_in") return { booking: b, desk, already: !fresh };
    if (now < istInstant(today, office.checkin_opens))
      throw new DomainError("too_early", `Check-in opens at ${office.checkin_opens} IST.`, 422);
    // Past the cutoff the booking is a no-show, even if the release job hasn't run yet.
    const cutoff = b.half === "pm" ? shiftTime(office.checkin_cutoff, 240) : office.checkin_cutoff;
    if (isPastCutoff(today, now, cutoff))
      throw new DomainError("too_late", `Check-in closed at ${cutoff} IST and ${desk.code} was released. Book again if it's still free.`, 422);
    b.status = "checked_in";
    b.checked_in_at = nowIso(now);
    emit(db, "desk.checked_in", deskEventPayload(db, b, office), now);
    audit(db, personId, "desk.checked_in", desk.code, now);
    return { booking: b, desk, already: false };
  });
}

export function listRecurring(personId: string) {
  const db = readDb();
  return db.recurring_bookings.filter((r) => r.person_id === personId);
}

export function createRecurring(
  input: { personId: string; deskId: string | null; zoneId: string | null; weekdays: number[]; from: string; until: string | null },
  now = new Date(),
) {
  if (!Array.isArray(input.weekdays) || !input.weekdays.length) throw new DomainError("invalid", "Pick at least one weekday.", 400);
  if (input.weekdays.some((w) => !Number.isInteger(w) || w < 0 || w > 6)) throw new DomainError("invalid", "Weekdays are 0 (Sun) to 6 (Sat).", 400);
  if (input.until && (!isDay(input.until) || input.until < input.from)) throw new DomainError("invalid", "The end date must be YYYY-MM-DD and after the start.", 400);
  if (!input.deskId && !input.zoneId) throw new DomainError("invalid", "Pick a desk or a zone.", 400);
  return mutate((db) => {
    const r = {
      id: uid(),
      person_id: input.personId,
      desk_id: input.deskId,
      zone_id: input.zoneId,
      weekdays: [...new Set(input.weekdays)].sort((a, b) => a - b),
      from_day: input.from,
      until_day: input.until,
      created_at: nowIso(now),
    };
    db.recurring_bookings.push(r);
    const made = materializeRecurringInDb(db, now);
    audit(db, input.personId, "recurring.created", `${r.weekdays.join(",")} (${made} days booked)`, now);
    return { recurring: r, booked: made };
  });
}

export function deleteRecurring(id: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const r = must(db.recurring_bookings.find((x) => x.id === id), "Recurring booking");
    if (r.person_id !== actor.id && !["owner", "admin", "office_manager"].includes(actor.role))
      throw new DomainError("forbidden", "Not yours.", 403);
    db.recurring_bookings = db.recurring_bookings.filter((x) => x.id !== id);
    const today = istDay(now);
    for (const b of db.desk_bookings) if (b.recurring_id === id && b.day >= today && b.status === "booked") b.status = "cancelled";
    return { ok: true };
  });
}

/** Turn recurring rules into real bookings over the booking horizon. Returns how many were made. */
export function materializeRecurringInDb(db: DB, now: Date): number {
  let made = 0;
  const today = istDay(now);
  for (const r of db.recurring_bookings) {
    const person = db.people.find((p) => p.id === r.person_id);
    if (!person?.active) continue;
    const anyDesk = r.desk_id ? db.desks.find((d) => d.id === r.desk_id) : undefined;
    const zoneFloor = r.zone_id ? db.zones.find((z) => z.id === r.zone_id)?.floor_id : anyDesk?.floor_id;
    if (!zoneFloor) continue;
    const office = officeOfFloor(db, zoneFloor);
    const horizon = policyFor(db, office.id).max_days_ahead;
    for (let i = 0; i <= horizon; i++) {
      const day = addDays(today, i);
      if (day < r.from_day || (r.until_day && day > r.until_day)) continue;
      if (!r.weekdays.includes(weekday(day))) continue;
      if (findPersonConflict(db.desk_bookings, r.person_id, day)) continue;
      if (db.desk_bookings.some((b) => b.recurring_id === r.id && b.day === day)) continue; // cancelled once: respect it
      const candidates = r.desk_id
        ? [r.desk_id, ...db.desks.filter((d) => d.zone_id === anyDesk?.zone_id && d.id !== r.desk_id).map((d) => d.id)]
        : db.desks.filter((d) => d.zone_id === r.zone_id && d.active).map((d) => d.id);
      for (const deskId of candidates) {
        try {
          bookDeskInDb(db, { personId: r.person_id, deskId, day, source: "recurring", recurringId: r.id }, now);
          made++;
          break;
        } catch {
          /* try the next desk */
        }
      }
    }
  }
  return made;
}

// ---------------------------------------------------------------- rooms

export interface BookRoomInput {
  roomId: string;
  personId: string;
  title: string;
  startsAt: string;
  endsAt: string;
  attendees?: string[];
  externalRef?: string | null;
  checkInNow?: boolean;
}

export function bookRoomInDb(db: DB, input: BookRoomInput, now: Date): RoomBooking {
  validateRoomSlot(input.startsAt, input.endsAt);
  const room = must(db.rooms.find((r) => r.id === input.roomId && r.active), "Room");
  const person = must(db.people.find((p) => p.id === input.personId && p.active), "Person");
  if (room.bookable_by?.teams?.length && !room.bookable_by.teams.includes(person.team))
    throw new DomainError("room_restricted", `${room.name} can only be booked by ${room.bookable_by.teams.join(", ")}.`, 403);
  const startsAt = new Date(input.startsAt).toISOString();
  const endsAt = new Date(input.endsAt).toISOString();
  if (new Date(startsAt).getTime() < now.getTime() - 10 * 60_000) throw new DomainError("past_time", "That slot has already started more than 10 minutes ago.", 400);
  if (new Date(endsAt) <= now) throw new DomainError("past_time", "That slot has already ended.", 400);

  const existing = input.externalRef
    ? db.room_bookings.find((b) => b.external_ref === input.externalRef && ACTIVE_ROOM.has(b.status))
    : undefined;
  const clash = findRoomConflict(db.room_bookings, room.id, startsAt, endsAt, existing?.id);
  if (clash) {
    throw new DomainError(
      "room_taken",
      `${room.name} is booked ${fmtTime(clash.starts_at)}–${fmtTime(clash.ends_at)} for "${clash.title}". Pick another time or room.`,
    );
  }
  if (existing) {
    // Atlas edited the meeting: move the booking, reset check-in status, and notify.
    const moved = existing.starts_at !== startsAt || existing.ends_at !== endsAt || existing.room_id !== room.id;
    Object.assign(existing, {
      room_id: room.id,
      title: input.title || existing.title,
      starts_at: startsAt,
      ends_at: endsAt,
      attendees: input.attendees ?? existing.attendees,
      ...(moved ? { status: input.checkInNow ? "checked_in" : "booked", checked_in_at: input.checkInNow ? nowIso(now) : null } : {}),
    });
    if (moved) emit(db, "room.booked", { room: room.name, room_id: room.id, starts_at: startsAt, ends_at: endsAt, external_ref: existing.external_ref, organiser_ref: person.external_ref }, now);
    return existing;
  }
  const b: RoomBooking = {
    id: uid(),
    room_id: room.id,
    person_id: person.id,
    title: input.title?.trim() || `${person.name.split(" ")[0]}'s booking`,
    starts_at: startsAt,
    ends_at: endsAt,
    attendees: input.attendees ?? [],
    status: input.checkInNow ? "checked_in" : "booked",
    checked_in_at: input.checkInNow ? nowIso(now) : null,
    external_ref: input.externalRef ?? null,
    created_at: nowIso(now),
  };
  db.room_bookings.push(b);
  emit(db, "room.booked", { room: room.name, room_id: room.id, starts_at: startsAt, ends_at: endsAt, external_ref: b.external_ref, organiser_ref: person.external_ref }, now);
  return b;
}

export function bookRoom(input: BookRoomInput, now = new Date()) {
  return mutate((db) => {
    const b = bookRoomInDb(db, input, now);
    audit(db, input.personId, "room.booked", `${db.rooms.find((r) => r.id === b.room_id)?.name} ${b.starts_at}`, now);
    return b;
  });
}

export function roomDay(officeId: string, day: string) {
  const db = readDb();
  const rooms = officeRooms(db, officeId);
  const ids = new Set(rooms.map((r) => r.id));
  const from = istInstant(day).toISOString();
  const to = istInstant(addDays(day, 1)).toISOString();
  const people = new Map(db.people.map((p) => [p.id, p]));
  const bookings = db.room_bookings
    .filter((b) => ids.has(b.room_id) && ACTIVE_ROOM.has(b.status) && rangesOverlap(b.starts_at, b.ends_at, from, to))
    .map((b) => ({ ...b, person: pub(people.get(b.person_id)) }));
  return { rooms: rooms.map(publicRoom), bookings, floors: db.floors.filter((f) => f.office_id === officeId) };
}

export function availableRooms(officeId: string, startsAt: string, endsAt: string, minCapacity = 1) {
  validateRoomSlot(startsAt, endsAt);
  const db = readDb();
  return officeRooms(db, officeId)
    .filter((r) => r.capacity >= minCapacity && !findRoomConflict(db.room_bookings, r.id, startsAt, endsAt))
    .sort((a, b) => a.capacity - b.capacity)
    .map(publicRoom);
}

export function myRoomBookings(personId: string, now = new Date()) {
  const db = readDb();
  const rooms = new Map(db.rooms.map((r) => [r.id, r]));
  return db.room_bookings
    .filter((b) => b.person_id === personId && ACTIVE_ROOM.has(b.status) && new Date(b.ends_at) > now)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .map((b) => {
      const r = rooms.get(b.room_id);
      return { ...b, room: r ? publicRoom(r) : undefined };
    });
}

export function cancelRoomBooking(id: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const b = must(db.room_bookings.find((x) => x.id === id), "Room booking");
    if (b.person_id !== actor.id && !["owner", "admin", "office_manager"].includes(actor.role))
      throw new DomainError("forbidden", "You can only cancel your own bookings.", 403);
    if (!ACTIVE_ROOM.has(b.status)) throw new DomainError("not_active", "That booking is no longer active.");
    b.status = "cancelled";
    emit(db, "room.released", { room_id: b.room_id, external_ref: b.external_ref, reason: "cancelled" }, now);
    return b;
  });
}

export function roomBookingByRef(ref: string) {
  return readDb().room_bookings.find((b) => b.external_ref === ref && ACTIVE_ROOM.has(b.status));
}

export function cancelRoomByExternalRef(ref: string, now = new Date()) {
  return mutate((db) => {
    const list = db.room_bookings.filter((b) => b.external_ref === ref && ACTIVE_ROOM.has(b.status));
    if (!list.length) throw new DomainError("not_found", "No active room booking with that external_ref.", 404);
    for (const b of list) {
      b.status = "cancelled";
      emit(db, "room.released", { room_id: b.room_id, external_ref: ref, reason: "cancelled_by_atlas" }, now);
    }
    audit(db, "api", "room.cancelled_by_ref", ref, now);
    return list;
  });
}

export function checkInRoom(bookingId: string, actor?: Person, now = new Date()) {
  return mutate((db) => {
    const b = must(db.room_bookings.find((x) => x.id === bookingId), "Room booking");
    if (actor) {
      const isAllowed =
        b.person_id === actor.id ||
        b.attendees.includes(actor.id) ||
        ["owner", "admin", "office_manager"].includes(actor.role);
      if (!isAllowed) throw new DomainError("forbidden", "Only the organiser, an attendee, or an office manager can check this room in.", 403);
    }
    if (b.status === "checked_in") return b;
    if (b.status !== "booked") throw new DomainError("not_active", "That booking was released or cancelled.");
    const start = new Date(b.starts_at).getTime();
    if (now.getTime() < start - 15 * 60_000) throw new DomainError("too_early", "Check-in opens 15 minutes before the start.", 422);
    b.status = "checked_in";
    b.checked_in_at = nowIso(now);
    return b;
  });
}

/** What the kiosk outside a room shows. */
export function roomDisplay(token: string, now = new Date()) {
  const db = readDb();
  const room = must(db.rooms.find((r) => r.display_token === token), "Room display");
  const floor = db.floors.find((f) => f.id === room.floor_id);
  const today = istDay(now);
  const list = db.room_bookings
    .filter((b) => b.room_id === room.id && ACTIVE_ROOM.has(b.status) && new Date(b.ends_at) > now && istDay(b.starts_at) === today)
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const current = list.find((b) => new Date(b.starts_at) <= now);
  const next = list.find((b) => new Date(b.starts_at) > now);
  const people = new Map(db.people.map((p) => [p.id, p]));
  const withP = (b?: RoomBooking) => (b ? { ...b, organiser: people.get(b.person_id)?.name ?? "" } : null);
  return { room: { id: room.id, name: room.name, capacity: room.capacity, amenities: room.amenities }, floor: floor?.name ?? "", current: withP(current), next: withP(next), upcoming: list.slice(0, 5).map(withP), now: nowIso(now) };
}

/** "Book 30 min" from the kiosk: books for the room's front-desk/office manager identity. */
export function kioskBook(token: string, minutes: number, now = new Date()) {
  return mutate((db) => {
    const room = must(db.rooms.find((r) => r.display_token === token), "Room display");
    const office = officeOfFloor(db, room.floor_id);
    const owner = db.people.find((p) => p.role === "office_manager" && p.office_id === office.id) ?? db.people.find((p) => p.role === "admin")!;
    const start = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
    const b = bookRoomInDb(db, { roomId: room.id, personId: owner.id, title: "Walk-in (booked at the room)", startsAt: start.toISOString(), endsAt: new Date(start.getTime() + minutes * 60_000).toISOString(), checkInNow: true }, now);
    audit(db, "kiosk", "room.kiosk_booked", room.name, now);
    return b;
  });
}

export function kioskCheckIn(token: string, now = new Date()) {
  const d = roomDisplay(token, now);
  const target = d.current ?? (d.next && new Date(d.next.starts_at).getTime() - now.getTime() <= 15 * 60_000 ? d.next : null);
  if (!target) throw new DomainError("no_booking", "There's no booking to check in to right now.", 404);
  return checkInRoom(target.id, undefined, now);
}

/** Kiosk links for managers only: room id → display token. */
export function roomDisplayTokens(officeId: string): Record<string, string> {
  const db = readDb();
  return Object.fromEntries(officeRooms(db, officeId).map((r) => [r.id, r.display_token]));
}

export function rotateDisplayToken(roomId: string) {
  return mutate((db) => {
    const r = must(db.rooms.find((x) => x.id === roomId), "Room");
    r.display_token = newDisplayToken();
    return r;
  });
}

// ---------------------------------------------------------------- visitors

export interface InviteInput {
  hostId: string;
  officeId: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  purpose?: string | null;
  expectedAt: string;
  walkIn?: boolean;
}

export function inviteVisitor(input: InviteInput, now = new Date()) {
  const name = input.name?.trim();
  if (!name) throw new DomainError("invalid", "The guest's name is required.", 400);
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) throw new DomainError("invalid", "That email doesn't look right.", 400);
  const expected = new Date(input.expectedAt);
  if (!Number.isFinite(expected.getTime())) throw new DomainError("invalid", "Pick a date and time for the visit.", 400);
  if (istDay(expected) < istDay(now)) throw new DomainError("invalid", "The visit date has already passed.", 400);
  return mutate((db) => {
    const org = db.organisations[0];
    const host = must(db.people.find((p) => p.id === input.hostId && p.active), "Host");
    const office = must(db.offices.find((o) => o.id === input.officeId), "Office");
    const { code, hash } = newPassCode();
    const v: Visitor = {
      id: uid(),
      org_id: org.id,
      office_id: office.id,
      host_person_id: host.id,
      name,
      email: input.email?.trim() || null,
      phone: input.phone?.trim() || null,
      company: input.company?.trim() || null,
      purpose: input.purpose?.trim() || null,
      expected_at: expected.toISOString(),
      pass_token_hash: hash,
      status: "expected",
      walk_in: !!input.walkIn,
      walk_in_approval: input.walkIn ? "pending" : null,
      checked_in_at: null,
      checked_out_at: null,
      nda_accepted_at: null,
      delete_after: visitorDeleteAfter(expected.toISOString(), org.visitor_retention_days),
      personal_data_deleted_at: null,
      created_at: nowIso(now),
    };
    db.visitors.push(v);
    const from = v.company ? `${name} from ${v.company}` : name;
    if (input.walkIn) {
      send(db, { channel: "in_app", to_person_id: host.id, to_email: null, subject: `${from} is at reception and asked for you`, body: "Approve the visit so the front desk can check them in.", link: "/app/visitors", kind: "visitor.walk_in" }, now);
      send(db, { channel: "email", to_person_id: host.id, to_email: host.email, subject: `Walk-in visitor: ${from}`, body: `${from} is at reception at ${office.name} and asked for you. Approve or decline in Deskly.`, link: "/app/visitors", kind: "visitor.walk_in" }, now);
    } else if (v.email) {
      send(db, {
        channel: "email",
        to_person_id: null,
        to_email: v.email,
        subject: `Your visitor pass for ${org.name}, ${fmtDay(istDay(expected))}`,
        body: `Hi ${name.split(" ")[0]}, ${host.name} has invited you to ${org.name}, ${office.address}, on ${fmtDay(istDay(expected))} at ${fmtTime(expected)}. Show the QR pass at reception. Pass code: ${code}. Map: ${office.map_url}`,
        link: `/pass/${code}`,
        kind: "visitor.invited",
      }, now);
    }
    audit(db, host.id, input.walkIn ? "visitor.walk_in" : "visitor.invited", v.id, now);
    return { visitor: v, code };
  });
}

export function reissuePass(visitorId: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const v = must(db.visitors.find((x) => x.id === visitorId), "Visitor");
    assertVisitorAccess(v, actor);
    if (v.status !== "expected") throw new DomainError("not_active", "Only an upcoming visit can get a new pass.");
    const { code, hash } = newPassCode();
    v.pass_token_hash = hash;
    if (v.email) {
      send(db, { channel: "email", to_person_id: null, to_email: v.email, subject: "Your updated visitor pass", body: `Your earlier pass no longer works. New pass code: ${code}`, link: `/pass/${code}`, kind: "visitor.invited" }, now);
    }
    audit(db, actor.id, "visitor.pass_reissued", v.id, now);
    return { visitor: v, code };
  });
}

function assertVisitorAccess(v: Visitor, actor: Person, forApproval = false) {
  if (v.host_person_id === actor.id) return;
  if (forApproval) {
    if (["owner", "admin"].includes(actor.role)) return;
    throw new DomainError("forbidden", "Only the host can approve or deny a walk-in visitor.", 403);
  }
  if (["owner", "admin", "office_manager", "front_desk"].includes(actor.role)) {
    if (["office_manager", "front_desk"].includes(actor.role) && actor.office_id && actor.office_id !== v.office_id) {
      throw new DomainError("forbidden", "That visitor is for another office.", 403);
    }
    return;
  }
  throw new DomainError("forbidden", "Only the host or the front desk can do that.", 403);
}

function findByCode(db: DB, code: string) {
  const hash = hashPassCode(code);
  return db.visitors.find((v) => safeEqualHex(v.pass_token_hash, hash));
}

/** Public pass page + front-desk lookup. */
export function lookupPass(code: string, now = new Date()) {
  const db = readDb();
  const v = findByCode(db, code);
  if (!v || v.personal_data_deleted_at) return null;
  const host = db.people.find((p) => p.id === v.host_person_id);
  const office = db.offices.find((o) => o.id === v.office_id);
  return {
    visitor: v,
    host: host ? { name: host.name, team: host.team } : null,
    office,
    org: db.organisations[0],
    validity: isPassUsable(v, now),
    expires_at: passExpiresAt(v.expected_at).toISOString(),
  };
}

export function checkInVisitor(code: string, actor: Person, opts: { ndaAccepted?: boolean } = {}, now = new Date()) {
  return mutate((db) => {
    const v = findByCode(db, code);
    if (!v || v.personal_data_deleted_at) throw new DomainError("invalid_pass", "No pass matches that code. Check the letters, or register them as a walk-in.", 404);
    const ok = isPassUsable(v, now);
    if (!ok.ok) throw new DomainError("pass_unusable", ok.reason!, 422);
    if (v.status === "checked_in") throw new DomainError("already_in", `${v.name} checked in at ${fmtTime(v.checked_in_at!)}.`);
    if (v.walk_in_approval === "pending") throw new DomainError("awaiting_host", "Waiting for the host to approve this walk-in.", 422);
    const org = db.organisations[0];
    if (org.nda_required && !opts.ndaAccepted) throw new DomainError("nda_required", "The visitor needs to accept the office rules first.", 422);
    v.status = "checked_in";
    v.checked_in_at = nowIso(now);
    if (opts.ndaAccepted) v.nda_accepted_at = nowIso(now);
    const host = db.people.find((p) => p.id === v.host_person_id);
    const office = db.offices.find((o) => o.id === v.office_id);
    const who = v.company ? `${v.name} from ${v.company}` : v.name;
    if (host) {
      send(db, { channel: "in_app", to_person_id: host.id, to_email: null, subject: `${who} is at reception`, body: `Checked in at ${fmtTime(now)} at ${office?.name}.`, link: "/app/visitors", kind: "visitor.arrived" }, now);
      send(db, { channel: "email", to_person_id: host.id, to_email: host.email, subject: `${who} is at reception`, body: `Your guest checked in at ${office?.name} at ${fmtTime(now)} IST.`, link: null, kind: "visitor.arrived" }, now);
    }
    emit(db, "visitor.arrived", { host_ref: host?.external_ref ?? null, host_email: host?.email, visitor_name: v.name, company: v.company, office_id: v.office_id, at: v.checked_in_at }, now);
    audit(db, actor.id, "visitor.checked_in", v.id, now);
    return { visitor: v, host: host ? { name: host.name } : null };
  });
}

export function checkOutVisitor(visitorId: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const v = must(db.visitors.find((x) => x.id === visitorId), "Visitor");
    assertVisitorAccess(v, actor);
    if (v.status !== "checked_in") throw new DomainError("not_inside", "That visitor isn't checked in.");
    v.status = "checked_out";
    v.checked_out_at = nowIso(now);
    audit(db, actor.id, "visitor.checked_out", v.id, now);
    return v;
  });
}

export function setVisitorStatus(visitorId: string, actor: Person, action: "cancel" | "approve" | "deny", now = new Date()) {
  return mutate((db) => {
    const v = must(db.visitors.find((x) => x.id === visitorId), "Visitor");
    assertVisitorAccess(v, actor, action === "approve" || action === "deny");
    if (v.status !== "expected") throw new DomainError("not_active", "That visit isn't pending.");
    if (action === "cancel") v.status = "cancelled";
    if (action === "approve") v.walk_in_approval = "approved";
    if (action === "deny") v.status = "denied";
    audit(db, actor.id, `visitor.${action}`, v.id, now);
    return v;
  });
}

export function listVisitors(filter: { officeId?: string; day?: string; hostId?: string; insideOnly?: boolean; q?: string }) {
  const db = readDb();
  const people = new Map(db.people.map((p) => [p.id, p]));
  const q = filter.q?.toLowerCase();
  return db.visitors
    .filter((v) => !filter.officeId || v.office_id === filter.officeId)
    .filter((v) => !filter.day || istDay(v.expected_at) === filter.day || (filter.insideOnly && v.status === "checked_in"))
    .filter((v) => !filter.hostId || v.host_person_id === filter.hostId)
    .filter((v) => !filter.insideOnly || v.status === "checked_in")
    .filter((v) => !q || `${v.name} ${v.company ?? ""} ${people.get(v.host_person_id)?.name ?? ""}`.toLowerCase().includes(q))
    .sort((a, b) => b.expected_at.localeCompare(a.expected_at))
    .map((v) => ({ ...v, pass_token_hash: undefined, host: pub(people.get(v.host_person_id)) }));
}

// ---------------------------------------------------------------- floor plan admin

export interface FloorLayout {
  name: string;
  width: number;
  height: number;
  plan_image: string | null;
  zones: Zone[];
  desks: Desk[];
  rooms: Room[];
}

export function saveFloorLayout(floorId: string, layout: FloorLayout, actor: Person, now = new Date()) {
  if (layout.plan_image && layout.plan_image.length > 3_000_000) throw new DomainError("too_large", "Keep the floor image under about 2 MB.", 413);
  return mutate((db) => {
    const floor = must(db.floors.find((f) => f.id === floorId), "Floor");
    Object.assign(floor, { name: layout.name.trim() || floor.name, width: clamp(layout.width, 400, 4000), height: clamp(layout.height, 300, 3000), plan_image: layout.plan_image });
    const codes = new Set<string>();
    for (const d of layout.desks) {
      if (!d.code.trim()) throw new DomainError("invalid", "Every desk needs a code.", 400);
      if (codes.has(d.code)) throw new DomainError("invalid", `Desk code ${d.code} is used twice.`, 400);
      codes.add(d.code);
    }
    const otherDeskCodes = new Set(db.desks.filter((d) => d.floor_id !== floorId && officeOfFloor(db, d.floor_id).id === floor.office_id).map((d) => d.code));
    for (const c of codes) if (otherDeskCodes.has(c)) throw new DomainError("invalid", `Desk code ${c} already exists on another floor.`, 400);

    db.zones = [...db.zones.filter((z) => z.floor_id !== floorId), ...layout.zones.map((z) => ({ ...z, id: z.id || uid(), floor_id: floorId }))];
    const keepDesk = new Set(layout.desks.map((d) => d.id));
    const booked = new Set(db.desk_bookings.map((b) => b.desk_id));
    const today = istDay(now);
    const removedDesks = new Set(db.desks.filter((d) => d.floor_id === floorId && !keepDesk.has(d.id)).map((d) => d.id));
    // A desk taken off the plan can't keep future bookings: cancel them so nobody turns up to a desk that's gone.
    for (const b of db.desk_bookings) if (removedDesks.has(b.desk_id) && b.day >= today && ACTIVE_DESK.has(b.status)) b.status = "cancelled";
    db.desks = db.desks.flatMap((d) => {
      if (d.floor_id !== floorId || keepDesk.has(d.id)) return [d];
      return booked.has(d.id) ? [{ ...d, active: false }] : []; // keep history for desks with bookings
    });
    for (const d of layout.desks) {
      const i = db.desks.findIndex((x) => x.id === d.id);
      if (i >= 0 && db.desks[i].floor_id !== floorId) throw new DomainError("forbidden", "Cannot move a desk from another floor.", 403);
      const clean: Desk = { ...d, id: d.id || uid(), floor_id: floorId, x: Math.round(d.x), y: Math.round(d.y) };
      if (i >= 0) db.desks[i] = clean;
      else db.desks.push(clean);
    }
    const keepRoom = new Set(layout.rooms.map((r) => r.id));
    const bookedRooms = new Set(db.room_bookings.map((b) => b.room_id));
    const removedRooms = new Set(db.rooms.filter((r) => r.floor_id === floorId && !keepRoom.has(r.id)).map((r) => r.id));
    for (const b of db.room_bookings) {
      if (removedRooms.has(b.room_id) && new Date(b.ends_at) > now && ACTIVE_ROOM.has(b.status)) {
        b.status = "cancelled";
        emit(db, "room.released", { room_id: b.room_id, external_ref: b.external_ref, reason: "room_removed" }, now);
      }
    }
    db.rooms = db.rooms.flatMap((r) => {
      if (r.floor_id !== floorId || keepRoom.has(r.id)) return [r];
      return bookedRooms.has(r.id) ? [{ ...r, active: false }] : [];
    });
    for (const r of layout.rooms) {
      const i = db.rooms.findIndex((x) => x.id === r.id);
      if (i >= 0 && db.rooms[i].floor_id !== floorId) throw new DomainError("forbidden", "Cannot move a room from another floor.", 403);
      const prev = i >= 0 ? db.rooms[i] : undefined;
      const clean: Room = { ...r, id: r.id || uid(), floor_id: floorId, display_token: prev?.display_token || r.display_token || newDisplayToken() };
      if (i >= 0) db.rooms[i] = clean;
      else db.rooms.push(clean);
    }
    audit(db, actor.id, "floor.saved", `${floor.name}: ${layout.desks.length} desks, ${layout.rooms.length} rooms`, now);
    return floor;
  });
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(n) || lo));

export function addFloor(officeId: string, name: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    must(db.offices.find((o) => o.id === officeId), "Office");
    const floors = db.floors.filter((f) => f.office_id === officeId);
    const f: Floor = { id: uid(), office_id: officeId, name: name.trim() || `Floor ${floors.length + 1}`, plan_image: null, width: 1200, height: 720, sort: floors.length + 1 };
    db.floors.push(f);
    audit(db, actor.id, "floor.added", f.name, now);
    return f;
  });
}

export function updateOfficeSettings(
  officeId: string,
  patch: Partial<Pick<Office, "name" | "address" | "map_url" | "checkin_opens" | "checkin_cutoff" | "capacity_pct">> & Partial<Omit<Policy, "office_id">>,
  actor: Person,
  now = new Date(),
) {
  return mutate((db) => {
    const o = must(db.offices.find((x) => x.id === officeId), "Office");
    const t = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (patch.checkin_opens && !t.test(patch.checkin_opens)) throw new DomainError("invalid", "Times are HH:MM.", 400);
    if (patch.checkin_cutoff && !t.test(patch.checkin_cutoff)) throw new DomainError("invalid", "Times are HH:MM.", 400);
    if (patch.map_url !== undefined && patch.map_url !== "") {
      try {
        const u = new URL(String(patch.map_url));
        if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
      } catch {
        throw new DomainError("invalid", "Map URL must start with http:// or https://.", 400);
      }
    }
    for (const k of ["name", "address", "map_url", "checkin_opens", "checkin_cutoff"] as const) if (patch[k] !== undefined) o[k] = String(patch[k]);
    if (patch.capacity_pct !== undefined) o.capacity_pct = clamp(patch.capacity_pct, 10, 100);
    let p = db.policies.find((x) => x.office_id === officeId);
    if (!p) db.policies.push((p = policyFor(db, officeId)));
    if (patch.max_days_ahead !== undefined) p.max_days_ahead = clamp(patch.max_days_ahead, 1, 60);
    if (patch.max_bookings_per_week !== undefined) p.max_bookings_per_week = clamp(patch.max_bookings_per_week, 1, 7);
    if (patch.office_days_target !== undefined) p.office_days_target = clamp(patch.office_days_target, 1, 7);
    audit(db, actor.id, "office.updated", o.name, now);
    return { office: o, policy: p };
  });
}

export function updateOrgSettings(patch: { visitor_retention_days?: number; nda_required?: boolean; nda_text?: string }, actor: Person, now = new Date()) {
  return mutate((db) => {
    const org = db.organisations[0];
    if (patch.visitor_retention_days !== undefined) org.visitor_retention_days = clamp(patch.visitor_retention_days, 1, 365);
    if (patch.nda_required !== undefined) org.nda_required = patch.nda_required;
    if (patch.nda_text !== undefined) org.nda_text = patch.nda_text.slice(0, 2000);
    audit(db, actor.id, "org.updated", JSON.stringify(patch).slice(0, 200), now);
    return org;
  });
}

export function updateZone(zoneId: string, patch: Partial<Pick<Zone, "reserved_team" | "reserved_days" | "name" | "color">>, actor: Person, now = new Date()) {
  return mutate((db) => {
    const z = must(db.zones.find((x) => x.id === zoneId), "Zone");
    if (patch.name !== undefined) z.name = String(patch.name).trim().slice(0, 80) || z.name;
    if (patch.color !== undefined) {
      const c = String(patch.color).trim();
      if (/^#[0-9a-fA-F]{3,8}$/.test(c)) z.color = c;
    }
    if (patch.reserved_team !== undefined) {
      z.reserved_team = patch.reserved_team ? String(patch.reserved_team).trim().slice(0, 80) : null;
    }
    if (patch.reserved_days !== undefined) {
      if (!Array.isArray(patch.reserved_days)) throw new DomainError("invalid", "reserved_days must be an array of weekdays (0–6).", 400);
      z.reserved_days = [...new Set(patch.reserved_days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
    }
    if (!Array.isArray(z.reserved_days)) z.reserved_days = [];
    audit(db, actor.id, "zone.updated", z.name, now);
    return z;
  });
}

// ---------------------------------------------------------------- notifications

export function notificationsFor(personId: string) {
  const db = readDb();
  return db.outbox.filter((m) => m.to_person_id === personId && m.channel === "in_app").sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30);
}

export function markNotificationsRead(personId: string, now = new Date()) {
  return mutate((db) => {
    for (const m of db.outbox) if (m.to_person_id === personId && !m.read_at) m.read_at = nowIso(now);
    return { ok: true };
  });
}

export function listOutbox(limit = 100) {
  return readDb().outbox.filter((m) => m.channel === "email").sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
}

export function listWebhookEvents(limit = 50) {
  return [...readDb().webhook_events].reverse().slice(0, limit);
}

export function listAudit(limit = 60) {
  return [...readDb().audit_log].reverse().slice(0, limit);
}

// ---------------------------------------------------------------- API keys

export function listApiKeys() {
  return readDb().api_keys.map(({ key_hash: _h, ...k }) => k);
}

export function createApiKey(name: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const { key, prefix, hash } = newApiKey();
    const rec = { id: uid(), org_id: db.organisations[0].id, name: name.trim() || "Atlas", prefix, key_hash: hash, created_by: actor.id, created_at: nowIso(now), last_used_at: null, revoked_at: null };
    db.api_keys.push(rec);
    audit(db, actor.id, "api_key.created", `${rec.name} (${prefix}…)`, now);
    const { key_hash: _h, ...safe } = rec;
    return { key, record: safe };
  });
}

export function revokeApiKey(id: string, actor: Person, now = new Date()) {
  return mutate((db) => {
    const k = must(db.api_keys.find((x) => x.id === id), "API key");
    k.revoked_at = nowIso(now);
    audit(db, actor.id, "api_key.revoked", `${k.name} (${k.prefix}…)`, now);
    return { ok: true };
  });
}

const keyTouch = new Map<string, number>();
export function verifyApiKey(raw: string, now = new Date()) {
  if (!raw.startsWith("dk_live_")) return null;
  const db = readDb();
  const hash = sha256(raw);
  const k = db.api_keys.find((x) => !x.revoked_at && safeEqualHex(x.key_hash, hash));
  if (!k) return null;
  // Record last use at most once a minute, so reads don't rewrite the store constantly.
  if ((keyTouch.get(k.id) ?? 0) < now.getTime() - 60_000) {
    keyTouch.set(k.id, now.getTime());
    mutate((d) => {
      const x = d.api_keys.find((y) => y.id === k.id);
      if (x) x.last_used_at = nowIso(now);
    });
  }
  return { key: { id: k.id, name: k.name, prefix: k.prefix, created_at: k.created_at }, org: db.organisations.find((o) => o.id === k.org_id)! };
}

// ---------------------------------------------------------------- Atlas-facing reads/writes

export function upsertPersonByRef(ref: string, body: { email?: string; name?: string; team?: string; photo_url?: string | null; active?: boolean }, now = new Date()) {
  if (!ref.trim()) throw new DomainError("invalid", "external_ref is required.", 400);
  return mutate((db) => {
    let p = db.people.find((x) => x.external_ref === ref);
    const created = !p;
    if (!p) {
      if (!body.email || !body.name) throw new DomainError("invalid", "email and name are required for a new person.", 400);
      const byEmail = db.people.find((x) => x.email.toLowerCase() === body.email!.toLowerCase());
      if (byEmail) {
        p = byEmail;
        p.external_ref = ref;
      } else {
        p = { id: uid(), org_id: db.organisations[0].id, external_ref: ref, email: body.email, name: body.name, team: body.team ?? "General", photo_url: body.photo_url ?? null, role: "employee", office_id: null, active: true, hue: Math.floor(Math.random() * 360) };
        db.people.push(p);
      }
    }
    if (body.email) p.email = body.email;
    if (body.name) p.name = body.name;
    if (body.team) p.team = body.team;
    if (body.photo_url !== undefined) p.photo_url = body.photo_url;
    if (body.active !== undefined) {
      p.active = body.active;
      if (!body.active) {
        const today = istDay(now);
        for (const b of db.desk_bookings) if (b.person_id === p.id && b.day >= today && b.status === "booked") b.status = "cancelled";
      }
    }
    audit(db, "api", created ? "person.created" : "person.updated", ref, now);
    return { person: p, created };
  });
}

export function personByRef(ref: string) {
  return readDb().people.find((p) => p.external_ref === ref);
}

export function bookingsForRef(ref: string, from: string, to: string) {
  const db = readDb();
  const p = db.people.find((x) => x.external_ref === ref);
  if (!p) throw new DomainError("not_found", "No person with that external_ref. Sync the roster first.", 404);
  const desks = new Map(db.desks.map((d) => [d.id, d]));
  return db.desk_bookings
    .filter((b) => b.person_id === p.id && b.day >= from && b.day <= to && b.status !== "cancelled")
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((b) => {
      const d = desks.get(b.desk_id);
      const o = d ? officeOfFloor(db, d.floor_id) : undefined;
      return { day: b.day, half: b.half, status: b.status, desk: d?.code ?? null, office_id: o?.id ?? null, office_name: o?.name ?? null, city: o?.city ?? null, checked_in_at: b.checked_in_at };
    });
}

export function officeToday(officeId: string | undefined, now = new Date()) {
  const db = readDb();
  const office = must(officeId ? db.offices.find((o) => o.id === officeId) : db.offices[0], "Office");
  const day = istDay(now);
  const deskIds = new Set(officeDesks(db, office.id).map((d) => d.id));
  const todays = db.desk_bookings.filter((b) => b.day === day && deskIds.has(b.desk_id));
  const visitors = db.visitors.filter((v) => v.office_id === office.id);
  return {
    office_id: office.id,
    office_name: office.name,
    city: office.city,
    day,
    desks_total: deskIds.size,
    capacity: capacityCount(db, office.id),
    booked: todays.filter((b) => ACTIVE_DESK.has(b.status)).length,
    checked_in: todays.filter((b) => b.status === "checked_in").length,
    no_shows: todays.filter((b) => b.status === "no_show").length,
    visitors_expected: visitors.filter((v) => v.status === "expected" && istDay(v.expected_at) === day).length,
    visitors_inside: visitors.filter((v) => v.status === "checked_in").length,
    checkin_cutoff: office.checkin_cutoff,
  };
}

// ---------------------------------------------------------------- analytics (team-level only)

export function analytics(officeId: string, now = new Date()) {
  const db = readDb();
  const today = istDay(now);
  const from = addDays(weekStart(today), -21);
  const deskIds = new Set(officeDesks(db, officeId).map((d) => d.id));
  const inRange = db.desk_bookings.filter((b) => deskIds.has(b.desk_id) && b.day >= from && b.day <= today);
  const byWeekday = [1, 2, 3, 4, 5].map((wd) => {
    const rows = inRange.filter((b) => weekday(b.day) === wd);
    const dayCount = new Set(rows.map((b) => b.day)).size || 1;
    return { weekday: wd, avg_booked: Math.round((rows.filter((b) => b.status !== "cancelled").length / dayCount) * 10) / 10, avg_used: Math.round((rows.filter((b) => b.status === "checked_in").length / dayCount) * 10) / 10 };
  });
  const decided = inRange.filter((b) => b.day < today && (b.status === "checked_in" || b.status === "no_show"));
  const noShowRate = decided.length ? decided.filter((b) => b.status === "no_show").length / decided.length : 0;
  const people = new Map(db.people.map((p) => [p.id, p]));
  const teams = new Map<string, { members: number; days: number }>();
  for (const p of db.people.filter((x) => x.active)) {
    const t = teams.get(p.team) ?? { members: 0, days: 0 };
    t.members++;
    teams.set(p.team, t);
  }
  const weeks = Math.max(1, Math.ceil((daysBetween(from, today) + 1) / 7));
  for (const b of inRange.filter((x) => x.status === "checked_in")) {
    const t = teams.get(people.get(b.person_id)?.team ?? "");
    if (t) t.days++;
  }
  const rooms = officeRooms(db, officeId);
  const roomIds = new Set(rooms.map((r) => r.id));
  const rbs = db.room_bookings.filter((b) => roomIds.has(b.room_id) && istDay(b.starts_at) >= from && istDay(b.starts_at) <= today);
  const hours = (b: RoomBooking) => (new Date(b.ends_at).getTime() - new Date(b.starts_at).getTime()) / 3_600_000;
  const visitors = db.visitors.filter((v) => v.office_id === officeId && istDay(v.expected_at) >= from && istDay(v.expected_at) <= today);
  const hostCounts = new Map<string, number>();
  for (const v of visitors) hostCounts.set(v.host_person_id, (hostCounts.get(v.host_person_id) ?? 0) + 1);
  return {
    from,
    to: today,
    by_weekday: byWeekday,
    no_show_rate: noShowRate,
    teams: [...teams.entries()].map(([team, t]) => ({ team, members: t.members, avg_days_per_week: Math.round((t.days / t.members / weeks) * 10) / 10 })),
    target: policyFor(db, officeId).office_days_target,
    rooms: {
      booked_hours: Math.round(rbs.filter((b) => b.status !== "cancelled").reduce((s, b) => s + hours(b), 0) * 10) / 10,
      used_hours: Math.round(rbs.filter((b) => b.status === "checked_in").reduce((s, b) => s + hours(b), 0) * 10) / 10,
    },
    visitors: { total: visitors.length, top_hosts: [...hostCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ name: people.get(id)?.name ?? "—", visits: n })) },
  };
}

// ---------------------------------------------------------------- jobs

export interface JobResult {
  ran_at: string;
  recurring_booked: number;
  desks_released: number;
  rooms_released: number;
  visitors_purged: number;
}

/** No-show release (11:00 IST by default), room auto-release, recurring bookings and visitor retention. */
export function runJobs(now = new Date()): JobResult {
  return mutate((db) => {
    const recurring = materializeRecurringInDb(db, now);
    const desks = releaseNoShows(db, now);
    for (const b of desks) {
      const desk = db.desks.find((d) => d.id === b.desk_id);
      const office = desk ? officeOfFloor(db, desk.floor_id) : db.offices[0];
      emit(db, "desk.no_show", deskEventPayload(db, b, office), now);
    }
    const rooms = releaseUnusedRooms(db, now);
    for (const r of rooms) emit(db, "room.released", { room_id: r.room_id, external_ref: r.external_ref, reason: "no_check_in" }, now);
    const purged = purgeExpiredVisitors(db, now);
    for (const v of purged) audit(db, "system", "visitor.personal_data_deleted", `visitor ${v.id} (retention ended ${v.delete_after})`, now);
    if (desks.length) audit(db, "system", "desk.no_show_released", `${desks.length} desk(s)`, now);
    if (rooms.length) audit(db, "system", "room.auto_released", `${rooms.length} room booking(s)`, now);
    db.last_jobs_at = nowIso(now);
    return { ran_at: nowIso(now), recurring_booked: recurring, desks_released: desks.length, rooms_released: rooms.length, visitors_purged: purged.length };
  });
}

const g = globalThis as unknown as { __desklyJobsAt?: number };
/** Local mode has no cron: run the jobs lazily, at most once a minute, when pages read data. */
export function tickJobs(now = new Date()) {
  if ((g.__desklyJobsAt ?? 0) > now.getTime() - 60_000) return;
  g.__desklyJobsAt = now.getTime();
  const probe = structuredClone(readDb());
  const pending =
    releaseNoShows(probe, now).length + releaseUnusedRooms(probe, now).length + purgeExpiredVisitors(probe, now).length + materializeRecurringInDb(probe, now);
  if (pending > 0) runJobs(now);
}

export function resetDemo() {
  g.__desklyJobsAt = 0;
  return resetDb();
}

export { DomainError };
