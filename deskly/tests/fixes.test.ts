/**
 * Regression tests for logic bugs found while checking the prototype end to end.
 * Each test names the bug it guards against.
 */
import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deskly-fixes-"));
process.env.DESKLY_DATA_DIR = dir;

type Local = typeof import("@/lib/data/local");
let L: Local;
let T: typeof import("@/lib/time");
let store: typeof import("@/lib/data/store");

// Wednesday 16 Dec 2026, 09:00 IST.
const NOW = new Date("2026-12-16T03:30:00.000Z");

beforeEach(async () => {
  L ??= await import("@/lib/data/local");
  T ??= await import("@/lib/time");
  store ??= await import("@/lib/data/store");
  store.resetDb(NOW);
});

/** Hot desks in the open Engineering pod nobody holds that day. */
function freeEngDesks(day: string): string[] {
  const m = L.dayMap("off_blr", day);
  const taken = new Set(m.bookings.map((b) => b.desk_id));
  return m.desks.filter((d) => d.kind === "hot" && d.zone_id === "z_eng" && d.active && !taken.has(d.id)).map((d) => d.id);
}

/** People with no active booking that day. */
function freePeople(day: string, team?: string): string[] {
  return L.listPeople()
    .filter((p) => !team || p.team === team)
    .filter((p) => !L.myBookings(p.id, day, day).some((b) => b.status === "booked" || b.status === "checked_in"))
    .map((p) => p.id);
}

describe("bug: check-in was accepted after the 11:00 IST cutoff if the release job hadn't run yet", () => {
  it("refuses a late check-in and leaves the booking for the job to release", () => {
    const today = T.istDay(NOW);
    const desk = freeEngDesks(today)[0];
    L.bookDesk({ personId: "p_kabir", deskId: desk, day: today }, NOW);
    expect(() => L.checkInDesk("p_kabir", null, T.istInstant(today, "11:05"))).toThrowError(/closed at 11:00/);
    expect(L.checkInDesk("p_kabir", null, T.istInstant(today, "10:55")).booking.status).toBe("checked_in");
  });

  it("still lets you scan a free desk after the cutoff: that books and checks you in at once", () => {
    const today = T.istDay(NOW);
    const desk = freeEngDesks(today)[0];
    const r = L.checkInDesk("p_kabir", desk, T.istInstant(today, "13:00"));
    expect(r.booking.status).toBe("checked_in");
    expect(r.already).toBe(false); // was reported as "already checked in"
  });
});

describe("bug: week booking picked desks outside the write, so two people could be handed the same desk", () => {
  it("gives two people booking the same day different desks, both succeed", () => {
    const day = T.addDays(T.istDay(NOW), 7);
    const [a, b] = freePeople(day, "Engineering");
    const ra = L.bookWeek(a, "off_blr", [day], NOW);
    const rb = L.bookWeek(b, "off_blr", [day], NOW);
    expect(ra[0].ok && rb[0].ok).toBe(true);
    expect(ra[0].booking!.desk_id).not.toBe(rb[0].booking!.desk_id);
  });

  it("is idempotent for a day you already hold, and enforces the weekly limit server-side", () => {
    const mon = T.addDays(T.weekStart(T.istDay(NOW)), 14);
    const days = [0, 1, 2, 3, 4].map((i) => T.addDays(mon, i));
    L.updateOfficeSettings("off_blr", { max_bookings_per_week: 3, max_days_ahead: 30 }, L.getPerson("p_priya")!, NOW);
    const first = L.bookWeek("p_kabir", "off_blr", days, NOW);
    expect(first.filter((r) => r.ok)).toHaveLength(3);
    expect(first.filter((r) => !r.ok).every((r) => /3 desk days per week/.test(r.message ?? ""))).toBe(true);
    const again = L.bookWeek("p_kabir", "off_blr", days.slice(0, 3), NOW);
    expect(again.every((r) => r.ok)).toBe(true);
    expect(L.myBookings("p_kabir", mon, T.addDays(mon, 6)).filter((b) => b.status === "booked")).toHaveLength(3);
  });
});

describe("bug: kiosk display tokens (a booking credential) leaked to every signed-in user and the public landing page", () => {
  it("strips display_token from the map, the room timeline and room search", () => {
    const day = T.istDay(NOW);
    const m = L.dayMap("off_blr", day);
    const r = L.roomDay("off_blr", day);
    const a = L.availableRooms("off_blr", T.istInstant(day, "19:00").toISOString(), T.istInstant(day, "19:30").toISOString());
    for (const room of [...m.rooms, ...r.rooms, ...a]) expect(room).not.toHaveProperty("display_token");
    expect(Object.keys(L.roomDisplayTokens("off_blr")).length).toBeGreaterThan(0);
  });
});

describe("bug: removing a desk from the floor plan left its future bookings active", () => {
  it("cancels future bookings on a desk taken off the plan", () => {
    const day = T.addDays(T.istDay(NOW), 1);
    const desk = freeEngDesks(day)[0];
    L.bookDesk({ personId: "p_kabir", deskId: desk, day }, NOW);
    const bundle = L.getOfficeBundle("off_blr");
    const floor = bundle.floors.find((f) => f.id === "fl_3")!;
    L.saveFloorLayout(
      floor.id,
      {
        name: floor.name,
        width: floor.width,
        height: floor.height,
        plan_image: null,
        zones: bundle.zones.filter((z) => z.floor_id === floor.id),
        desks: bundle.desks.filter((d) => d.floor_id === floor.id && d.id !== desk),
        rooms: bundle.rooms.filter((r) => r.floor_id === floor.id),
      },
      L.getPerson("p_arjun")!,
      NOW,
    );
    const b = store.readDb().desk_bookings.find((x) => x.person_id === "p_kabir" && x.day === day && x.desk_id === desk);
    expect(b?.status).toBe("cancelled");
  });

  it("saves moved desk positions", () => {
    const bundle = L.getOfficeBundle("off_blr");
    const floor = bundle.floors[0];
    const desks = bundle.desks.filter((d) => d.floor_id === floor.id).map((d, i) => (i === 0 ? { ...d, x: 333.4, y: 222.6 } : d));
    L.saveFloorLayout(floor.id, { name: floor.name, width: floor.width, height: floor.height, plan_image: null, zones: bundle.zones.filter((z) => z.floor_id === floor.id), desks, rooms: bundle.rooms.filter((r) => r.floor_id === floor.id) }, L.getPerson("p_arjun")!, NOW);
    const moved = L.getOfficeBundle("off_blr").desks.find((d) => d.id === desks[0].id)!;
    expect([moved.x, moved.y]).toEqual([333, 223]);
  });
});

describe("bug: recurring bookings accepted nonsense weekdays", () => {
  it("rejects weekdays outside 0–6", () => {
    expect(() => L.createRecurring({ personId: "p_kabir", deskId: null, zoneId: "z_eng", weekdays: [9], from: T.istDay(NOW), until: null }, NOW)).toThrowError(/Weekdays/);
  });
  it("books the matching weekdays over the horizon and the job keeps it topped up", () => {
    const r = L.createRecurring({ personId: "p_kabir", deskId: null, zoneId: "z_eng", weekdays: [2, 4], from: T.istDay(NOW), until: null }, NOW);
    expect(r.booked).toBeGreaterThan(0);
    const later = new Date(NOW.getTime() + 7 * 86_400_000);
    const before = L.myBookings("p_kabir", T.istDay(NOW), T.addDays(T.istDay(NOW), 40)).filter((b) => b.source === "recurring").length;
    L.runJobs(later);
    const after = L.myBookings("p_kabir", T.istDay(NOW), T.addDays(T.istDay(NOW), 40)).filter((b) => b.source === "recurring").length;
    expect(after).toBeGreaterThan(before);
  });
});

describe("visitor passes and retention, end to end in the store", () => {
  it("rejects yesterday's pass at the front desk", () => {
    const { code } = L.inviteVisitor({ hostId: "p_kabir", officeId: "off_blr", name: "Late Guest", expectedAt: T.istInstant(T.istDay(NOW), "16:00").toISOString() }, NOW);
    const tomorrow = T.istInstant(T.addDays(T.istDay(NOW), 1), "09:00");
    expect(() => L.checkInVisitor(code, L.getPerson("p_lakshmi")!, {}, tomorrow)).toThrowError(/expired/);
  });

  it("deletes personal data after the retention period and redacts the host's arrival email", () => {
    const org = L.getOrg();
    const { code, visitor } = L.inviteVisitor({ hostId: "p_kabir", officeId: "off_blr", name: "Retention Guest", email: "ret@example.com", company: "Ret Co", expectedAt: T.istInstant(T.istDay(NOW), "15:00").toISOString() }, NOW);
    L.checkInVisitor(code, L.getPerson("p_lakshmi")!, {}, T.istInstant(T.istDay(NOW), "15:05"));
    const after = T.istInstant(T.addDays(T.istDay(NOW), org.visitor_retention_days), "00:30");
    const res = L.runJobs(after);
    expect(res.visitors_purged).toBeGreaterThanOrEqual(1);
    const v = L.listVisitors({ hostId: "p_kabir" }).find((x) => x.id === visitor.id)!;
    expect(v.name).toBe("Deleted visitor");
    expect(v.email).toBeNull();
    expect(L.lookupPass(code)).toBeNull();
    expect(JSON.stringify(L.listOutbox(500))).not.toContain("ret@example.com");
    expect(L.listAudit(20).some((a) => a.action === "visitor.personal_data_deleted")).toBe(true);
  });
});
