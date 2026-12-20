/**
 * Pure booking rules. The local store calls these inside a write transaction;
 * in Supabase the same rules are enforced by the unique index and EXCLUDE
 * constraint in supabase/migrations (these functions mirror them).
 */
import type { DB, DeskBooking, Half, RoomBooking, Visitor } from "./types";
import { addDays, endOfIstDay, fmtDay, istDay, istInstant } from "./time";

export class DomainError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}

export const ACTIVE_DESK = new Set(["booked", "checked_in"]);
export const ACTIVE_ROOM = new Set(["booked", "checked_in"]);

export function halvesOverlap(a: Half, b: Half): boolean {
  return a === "full" || b === "full" || a === b;
}

/** An active booking that already holds this desk for this day/half. */
export function findDeskConflict(
  bookings: DeskBooking[],
  deskId: string,
  day: string,
  half: Half = "full",
): DeskBooking | undefined {
  return bookings.find(
    (b) => b.desk_id === deskId && b.day === day && ACTIVE_DESK.has(b.status) && halvesOverlap(b.half, half),
  );
}

/** A person can hold only one desk for a given day/half. */
export function findPersonConflict(
  bookings: DeskBooking[],
  personId: string,
  day: string,
  half: Half = "full",
): DeskBooking | undefined {
  return bookings.find(
    (b) => b.person_id === personId && b.day === day && ACTIVE_DESK.has(b.status) && halvesOverlap(b.half, half),
  );
}

/** Half-open ranges [start, end): back-to-back bookings do not overlap. */
export function rangesOverlap(aStart: string | Date, aEnd: string | Date, bStart: string | Date, bEnd: string | Date) {
  const as = new Date(aStart).getTime();
  const ae = new Date(aEnd).getTime();
  const bs = new Date(bStart).getTime();
  const be = new Date(bEnd).getTime();
  return as < be && bs < ae;
}

export function findRoomConflict(
  bookings: RoomBooking[],
  roomId: string,
  startsAt: string,
  endsAt: string,
  ignoreId?: string,
): RoomBooking | undefined {
  return bookings.find(
    (b) =>
      b.room_id === roomId &&
      b.id !== ignoreId &&
      ACTIVE_ROOM.has(b.status) &&
      rangesOverlap(b.starts_at, b.ends_at, startsAt, endsAt),
  );
}

export function validateRoomSlot(startsAt: string, endsAt: string) {
  const s = new Date(startsAt).getTime();
  const e = new Date(endsAt).getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e)) throw new DomainError("invalid_time", "Start and end must be valid times.", 400);
  if (e <= s) throw new DomainError("invalid_time", "The booking must end after it starts.", 400);
  if (e - s > 12 * 3_600_000) throw new DomainError("invalid_time", "A room can be booked for at most 12 hours at a time.", 400);
}

/** The instant after which an unchecked desk booking for `day` is a no-show. */
export function noShowCutoff(day: string, cutoff = "11:00"): Date {
  return istInstant(day, cutoff);
}

export function isPastCutoff(day: string, now: Date, cutoff = "11:00"): boolean {
  return now.getTime() >= noShowCutoff(day, cutoff).getTime();
}

export function isWithinCheckinWindow(day: string, now: Date, opens = "08:00", cutoff = "11:00") {
  return istDay(now) === day && now >= istInstant(day, opens) && now < istInstant(day, cutoff);
}

/**
 * Release desk bookings nobody checked in to by the office cutoff (IST).
 * Mutates `db` and returns the released bookings.
 */
export function releaseNoShows(db: Pick<DB, "desk_bookings" | "desks" | "floors" | "offices">, now: Date): DeskBooking[] {
  const officeOfDesk = new Map<string, string>();
  const floorOffice = new Map(db.floors.map((f) => [f.id, f.office_id]));
  for (const d of db.desks) officeOfDesk.set(d.id, floorOffice.get(d.floor_id) ?? "");
  const cutoffOf = new Map(db.offices.map((o) => [o.id, o.checkin_cutoff]));
  const released: DeskBooking[] = [];
  for (const b of db.desk_bookings) {
    if (b.status !== "booked") continue;
    const cutoff = cutoffOf.get(officeOfDesk.get(b.desk_id) ?? "") ?? "11:00";
    // PM-only bookings get their cutoff 4 hours later.
    const effective = b.half === "pm" ? shiftTime(cutoff, 4 * 60) : cutoff;
    if (isPastCutoff(b.day, now, effective)) {
      b.status = "no_show";
      released.push(b);
    }
  }
  return released;
}

function shiftTime(t: string, mins: number) {
  const [h, m] = t.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export const ROOM_CHECKIN_GRACE_MIN = 10;

/** Free rooms nobody checked in to within 10 minutes of the start. */
export function releaseUnusedRooms(db: Pick<DB, "room_bookings">, now: Date, graceMin = ROOM_CHECKIN_GRACE_MIN): RoomBooking[] {
  const released: RoomBooking[] = [];
  for (const b of db.room_bookings) {
    if (b.status !== "booked") continue;
    if (now.getTime() >= new Date(b.starts_at).getTime() + graceMin * 60_000) {
      b.status = "released";
      released.push(b);
    }
  }
  return released;
}

/** A visitor pass is valid until the end of the visit day (IST). */
export function passExpiresAt(expectedAt: string): Date {
  return endOfIstDay(istDay(expectedAt));
}

export function isPassUsable(v: Pick<Visitor, "expected_at" | "status">, now: Date): { ok: boolean; reason?: string } {
  if (v.status === "cancelled") return { ok: false, reason: "This pass was cancelled by the host." };
  if (v.status === "denied") return { ok: false, reason: "This visit was not approved." };
  if (v.status === "checked_out") return { ok: false, reason: "This pass has already been used and checked out." };
  if (now.getTime() > passExpiresAt(v.expected_at).getTime()) return { ok: false, reason: "This pass expired at the end of the visit day." };
  if (now.getTime() < istInstant(istDay(v.expected_at)).getTime()) return { ok: false, reason: `This pass is for ${fmtDay(istDay(v.expected_at))}. It works from midnight that day.` };
  return { ok: true };
}

export function visitorDeleteAfter(expectedAt: string, retentionDays: number): string {
  return addDays(istDay(expectedAt), retentionDays);
}

/** Strip personal data from visitors past their retention date, including matching outbox and webhook PII. Returns those purged. */
export function purgeExpiredVisitors(
  db: Pick<DB, "visitors"> & Partial<Pick<DB, "outbox" | "webhook_events">>,
  now: Date,
): Visitor[] {
  const today = istDay(now);
  const purged: Visitor[] = [];
  for (const v of db.visitors) {
    if (v.personal_data_deleted_at) continue;
    if (v.delete_after <= today) {
      const oldEmail = v.email?.toLowerCase() ?? null;
      const oldName = v.name && v.name !== "Deleted visitor" ? v.name : null;
      const oldCompany = v.company ?? null;
      const oldPhone = v.phone ?? null;
      const expectedAt = v.expected_at;

      v.name = "Deleted visitor";
      v.email = null;
      v.phone = null;
      v.company = null;
      v.purpose = null;
      v.personal_data_deleted_at = now.toISOString();
      purged.push(v);

      if (db.outbox) {
        for (const m of db.outbox) {
          const emailHit = oldEmail && m.to_email?.toLowerCase() === oldEmail;
          const bodyHit =
            (oldEmail && m.body?.toLowerCase().includes(oldEmail)) ||
            (oldName && (m.subject?.includes(oldName) || m.body?.includes(oldName)) && m.kind?.startsWith("visitor."));
          if (emailHit || bodyHit) {
            m.to_email = m.to_email && oldEmail && m.to_email.toLowerCase() === oldEmail ? null : m.to_email;
            m.subject = "Deleted visitor notification";
            m.body = "[Redacted after visitor retention period]";
            m.link = null;
          }
        }
      }
      if (db.webhook_events) {
        for (const ev of db.webhook_events) {
          if (ev.type !== "visitor.arrived") continue;
          const payload = ev.payload as Record<string, unknown> | null;
          if (!payload) continue;
          const nameMatch = oldName && payload.visitor_name === oldName;
          const companyMatch = !oldCompany || payload.company === oldCompany;
          const timeMatch = !expectedAt || (typeof payload.at === "string" && istDay(payload.at) === istDay(expectedAt));
          if (nameMatch && companyMatch && timeMatch) {
            payload.visitor_name = "Deleted visitor";
            payload.company = null;
            if (oldPhone && payload.phone === oldPhone) payload.phone = null;
          }
        }
      }
    }
  }
  return purged;
}
