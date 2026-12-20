import { describe, expect, it } from "vitest";
import { findDeskConflict, findRoomConflict, isPassUsable, isPastCutoff, noShowCutoff, passExpiresAt, rangesOverlap, releaseNoShows, releaseUnusedRooms } from "@/lib/domain";
import { istDay, istInstant } from "@/lib/time";
import type { DeskBooking, RoomBooking } from "@/lib/types";

const desk = (over: Partial<DeskBooking>): DeskBooking => ({
  id: Math.random().toString(36),
  desk_id: "d1",
  person_id: "p1",
  day: "2026-12-16",
  half: "full",
  status: "booked",
  checked_in_at: null,
  source: "web",
  recurring_id: null,
  created_at: "2026-12-10T00:00:00Z",
  ...over,
});

const room = (over: Partial<RoomBooking>): RoomBooking => ({
  id: Math.random().toString(36),
  room_id: "r1",
  person_id: "p1",
  title: "Standup",
  starts_at: "2026-12-16T04:30:00.000Z", // 10:00 IST
  ends_at: "2026-12-16T05:30:00.000Z", // 11:00 IST
  attendees: [],
  status: "booked",
  checked_in_at: null,
  external_ref: null,
  created_at: "2026-12-10T00:00:00Z",
  ...over,
});

describe("IST time helpers", () => {
  it("maps instants to the IST calendar day", () => {
    expect(istDay("2026-12-15T18:29:59Z")).toBe("2026-12-15"); // 23:59:59 IST
    expect(istDay("2026-12-15T18:30:00Z")).toBe("2026-12-16"); // 00:00 IST next day
  });
  it("builds IST wall-clock instants", () => {
    expect(istInstant("2026-12-16", "11:00").toISOString()).toBe("2026-12-16T05:30:00.000Z");
  });
});

describe("desk double-booking (desk + day)", () => {
  it("rejects a second active booking of the same desk on the same day", () => {
    const existing = [desk({})];
    expect(findDeskConflict(existing, "d1", "2026-12-16")).toBeDefined();
  });
  it("allows the same desk on another day, or another desk the same day", () => {
    const existing = [desk({})];
    expect(findDeskConflict(existing, "d1", "2026-12-17")).toBeUndefined();
    expect(findDeskConflict(existing, "d2", "2026-12-16")).toBeUndefined();
  });
  it("ignores cancelled, released and no-show bookings", () => {
    for (const status of ["cancelled", "released", "no_show"] as const) {
      expect(findDeskConflict([desk({ status })], "d1", "2026-12-16")).toBeUndefined();
    }
  });
  it("treats a checked-in booking as holding the desk", () => {
    expect(findDeskConflict([desk({ status: "checked_in" })], "d1", "2026-12-16")).toBeDefined();
  });
  it("handles half days: AM and PM can share a desk, a full day blocks both", () => {
    expect(findDeskConflict([desk({ half: "am" })], "d1", "2026-12-16", "pm")).toBeUndefined();
    expect(findDeskConflict([desk({ half: "am" })], "d1", "2026-12-16", "am")).toBeDefined();
    expect(findDeskConflict([desk({ half: "full" })], "d1", "2026-12-16", "pm")).toBeDefined();
    expect(findDeskConflict([desk({ half: "pm" })], "d1", "2026-12-16", "full")).toBeDefined();
  });
});

describe("room double-booking (time overlap)", () => {
  it("rejects an overlapping slot in the same room", () => {
    const existing = [room({})];
    // 10:30–11:30 IST overlaps 10:00–11:00
    expect(findRoomConflict(existing, "r1", "2026-12-16T05:00:00.000Z", "2026-12-16T06:00:00.000Z")).toBeDefined();
    // fully inside
    expect(findRoomConflict(existing, "r1", "2026-12-16T04:45:00.000Z", "2026-12-16T05:00:00.000Z")).toBeDefined();
    // fully covering
    expect(findRoomConflict(existing, "r1", "2026-12-16T04:00:00.000Z", "2026-12-16T06:00:00.000Z")).toBeDefined();
  });
  it("allows back-to-back bookings (half-open ranges)", () => {
    const existing = [room({})];
    expect(findRoomConflict(existing, "r1", "2026-12-16T05:30:00.000Z", "2026-12-16T06:00:00.000Z")).toBeUndefined();
    expect(findRoomConflict(existing, "r1", "2026-12-16T04:00:00.000Z", "2026-12-16T04:30:00.000Z")).toBeUndefined();
  });
  it("allows the same time in another room, and ignores released or cancelled bookings", () => {
    expect(findRoomConflict([room({})], "r2", "2026-12-16T04:30:00.000Z", "2026-12-16T05:30:00.000Z")).toBeUndefined();
    expect(findRoomConflict([room({ status: "cancelled" })], "r1", "2026-12-16T04:30:00.000Z", "2026-12-16T05:30:00.000Z")).toBeUndefined();
    expect(findRoomConflict([room({ status: "released" })], "r1", "2026-12-16T04:30:00.000Z", "2026-12-16T05:30:00.000Z")).toBeUndefined();
  });
  it("lets a booking be moved over its own old slot", () => {
    const b = room({ id: "self" });
    expect(findRoomConflict([b], "r1", "2026-12-16T05:00:00.000Z", "2026-12-16T06:00:00.000Z", "self")).toBeUndefined();
  });
  it("rangesOverlap is symmetric", () => {
    expect(rangesOverlap("2026-01-01T10:00Z", "2026-01-01T11:00Z", "2026-01-01T10:59Z", "2026-01-01T12:00Z")).toBe(true);
    expect(rangesOverlap("2026-01-01T10:59Z", "2026-01-01T12:00Z", "2026-01-01T10:00Z", "2026-01-01T11:00Z")).toBe(true);
  });
});

describe("no-show release at the cutoff (11:00 IST)", () => {
  const office = { offices: [{ id: "o1", checkin_cutoff: "11:00" }], floors: [{ id: "f1", office_id: "o1" }], desks: [{ id: "d1", floor_id: "f1" }] } as never;
  const at = (iso: string) => new Date(iso);

  it("computes the cutoff as 11:00 Asia/Kolkata = 05:30 UTC", () => {
    expect(noShowCutoff("2026-12-16").toISOString()).toBe("2026-12-16T05:30:00.000Z");
  });
  it("does not release at 10:59 IST", () => {
    const db = { ...(office as object), desk_bookings: [desk({})] } as never;
    expect(releaseNoShows(db, at("2026-12-16T05:29:59Z"))).toHaveLength(0);
  });
  it("releases an unchecked booking at 11:00 IST exactly", () => {
    const b = desk({});
    const db = { ...(office as object), desk_bookings: [b] } as never;
    expect(releaseNoShows(db, at("2026-12-16T05:30:00Z"))).toHaveLength(1);
    expect(b.status).toBe("no_show");
  });
  it("does not touch checked-in bookings or tomorrow's bookings", () => {
    const checked = desk({ status: "checked_in" });
    const tomorrow = desk({ day: "2026-12-17", desk_id: "d1" });
    const db = { ...(office as object), desk_bookings: [checked, tomorrow] } as never;
    releaseNoShows(db, at("2026-12-16T06:00:00Z"));
    expect(checked.status).toBe("checked_in");
    expect(tomorrow.status).toBe("booked");
  });
  it("uses IST, not UTC, for the day boundary", () => {
    // 23:00 UTC on the 15th is 04:30 IST on the 16th: before the 16th's cutoff.
    expect(isPastCutoff("2026-12-16", at("2026-12-15T23:00:00Z"))).toBe(false);
    // 06:00 UTC on the 16th is 11:30 IST: past it.
    expect(isPastCutoff("2026-12-16", at("2026-12-16T06:00:00Z"))).toBe(true);
  });
  it("respects a configured office cutoff", () => {
    const b = desk({});
    const db = { offices: [{ id: "o1", checkin_cutoff: "10:00" }], floors: [{ id: "f1", office_id: "o1" }], desks: [{ id: "d1", floor_id: "f1" }], desk_bookings: [b] } as never;
    expect(releaseNoShows(db, at("2026-12-16T04:30:00Z"))).toHaveLength(1); // 10:00 IST
  });
});

describe("room auto-release after 10 minutes without check-in", () => {
  it("releases at start + 10 min, not before", () => {
    const b = room({});
    expect(releaseUnusedRooms({ room_bookings: [b] }, new Date("2026-12-16T04:39:59Z"))).toHaveLength(0);
    expect(releaseUnusedRooms({ room_bookings: [b] }, new Date("2026-12-16T04:40:00Z"))).toHaveLength(1);
    expect(b.status).toBe("released");
  });
});

describe("visitor pass expiry", () => {
  const visit = { expected_at: "2026-12-16T09:30:00.000Z", status: "expected" as const }; // 15:00 IST

  it("expires at the end of the visit day in IST", () => {
    expect(passExpiresAt(visit.expected_at).toISOString()).toBe("2026-12-16T18:29:59.999Z");
  });
  it("is usable any time on the visit day", () => {
    expect(isPassUsable(visit, new Date("2026-12-15T18:30:00Z")).ok).toBe(true); // 00:00 IST
    expect(isPassUsable(visit, new Date("2026-12-16T18:29:59Z")).ok).toBe(true); // 23:59:59 IST
  });
  it("is refused after midnight IST", () => {
    const r = isPassUsable(visit, new Date("2026-12-16T18:30:00Z"));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/expired/);
  });
  it("is refused the day before", () => {
    expect(isPassUsable(visit, new Date("2026-12-15T18:29:00Z")).ok).toBe(false);
  });
  it("is refused once cancelled or checked out", () => {
    const now = new Date("2026-12-16T10:00:00Z");
    expect(isPassUsable({ ...visit, status: "cancelled" }, now).ok).toBe(false);
    expect(isPassUsable({ ...visit, status: "checked_out" }, now).ok).toBe(false);
  });
});
