import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Point the local store at a throwaway folder before it loads.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deskly-test-"));
process.env.DESKLY_DATA_DIR = dir;

type Local = typeof import("@/lib/data/local");
let L: Local;
let T: typeof import("@/lib/time");

// A fixed Wednesday, 09:00 IST.
const NOW = new Date("2026-12-16T03:30:00.000Z");

beforeAll(async () => {
  L = await import("@/lib/data/local");
  T = await import("@/lib/time");
  const store = await import("@/lib/data/store");
  store.resetDb(NOW);
});

/** Hot desks nobody holds on that day. */
function freeDesks(day: string): string[] {
  const m = L.dayMap("off_blr", day);
  const taken = new Set(m.bookings.map((b) => b.desk_id));
  return m.desks.filter((d) => d.kind === "hot" && d.zone_id !== "z_design" && d.zone_id !== "z_sales" && !taken.has(d.id)).map((d) => d.id);
}

describe("local store enforces no double booking", () => {
  it("rejects a second person booking the same desk on the same day", () => {
    const day = T.addDays(T.istDay(NOW), 1);
    const [deskId] = freeDesks(day);
    L.bookDesk({ personId: "p_kabir", deskId, day }, NOW);
    const other = ["p_rohan", "p_naveen", "p_farah", "p_aditya"].find((p) => !L.myBookings(p, day, day).some((b) => b.status === "booked" || b.status === "checked_in"))!;
    expect(() => L.bookDesk({ personId: other, deskId, day }, NOW)).toThrowError(/already booked/);
  });

  it("rejects one person holding two desks on the same day", () => {
    const day = T.addDays(T.istDay(NOW), 2);
    const [a, b] = freeDesks(day);
    L.bookDesk({ personId: "p_kabir", deskId: a, day }, NOW);
    expect(() => L.bookDesk({ personId: "p_kabir", deskId: b, day }, NOW)).toThrowError(/already have/);
  });

  it("rejects an overlapping room booking and accepts a back-to-back one", () => {
    const day = T.addDays(T.istDay(NOW), 1);
    const at = (t: string) => T.istInstant(day, t).toISOString();
    L.bookRoom({ roomId: "r_coorg", personId: "p_kabir", title: "Design sync", startsAt: at("12:00"), endsAt: at("13:00") }, NOW);
    expect(() => L.bookRoom({ roomId: "r_coorg", personId: "p_meera", title: "Clash", startsAt: at("12:30"), endsAt: at("13:30") }, NOW)).toThrowError(/is booked/);
    expect(L.bookRoom({ roomId: "r_coorg", personId: "p_meera", title: "Next", startsAt: at("13:00"), endsAt: at("13:30") }, NOW).status).toBe("booked");
  });

  it("releases an unchecked desk at 11:00 IST via the job", () => {
    const today = T.istDay(NOW);
    const b = L.bookDesk({ personId: "p_kabir", deskId: freeDesks(today)[0], day: today }, NOW);
    expect(b.status).toBe("booked");
    L.runJobs(T.istInstant(today, "10:59"));
    expect(L.myBookings("p_kabir", today, today)[0].status).toBe("booked");
    L.runJobs(T.istInstant(today, "11:00"));
    expect(L.myBookings("p_kabir", today, today)[0].status).toBe("no_show");
  });

  it("checks a visitor in once with the pass code and tells the host", () => {
    const { code } = L.inviteVisitor({ hostId: "p_kabir", officeId: "off_blr", name: "Test Guest", company: "Example Co", expectedAt: T.istInstant(T.istDay(NOW), "15:00").toISOString() }, NOW);
    const desk = L.getPerson("p_lakshmi")!;
    L.checkInVisitor(code.toLowerCase().replace(/-/g, " "), desk, {}, NOW);
    expect(L.notificationsFor("p_kabir")[0].subject).toBe("Test Guest from Example Co is at reception");
    expect(() => L.checkInVisitor(code, desk, {}, NOW)).toThrowError(/checked in/);
  });

  it("stores API keys hashed and verifies them", () => {
    const admin = L.getPerson("p_priya")!;
    const { key } = L.createApiKey("Atlas", admin, NOW);
    expect(key).toMatch(/^dk_live_[A-Za-z0-9]{32}$/);
    expect(fs.readFileSync(path.join(dir, "db.json"), "utf8")).not.toContain(key);
    expect(L.verifyApiKey(key, NOW)?.org.name).toBe("Neelgiri Labs");
    expect(L.verifyApiKey(key.slice(0, -1) + "x", NOW)).toBeNull();
  });
});
