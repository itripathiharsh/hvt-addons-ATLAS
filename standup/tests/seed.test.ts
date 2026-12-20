import { describe, expect, it } from "vitest";
import { seedDB } from "@/lib/seed/seed";
import { runTick } from "@/lib/domain/scheduler";
import { localParts } from "@/lib/time";

describe("demo seed", () => {
  it("has two teams, ~10 people, history, open blockers and one person on leave today", () => {
    const now = new Date("2026-12-16T03:00:00Z");
    const db = seedDB(now);
    expect(db.teams.map((t) => t.name)).toEqual(["Payroll squad", "Mobile app"]);
    expect(db.people.length).toBeGreaterThanOrEqual(10);
    expect(db.checkins.filter((c) => c.status === "submitted").length).toBeGreaterThan(50);
    expect(db.blockers.filter((b) => b.status === "open")).toHaveLength(2);
    expect(db.absences.filter((a) => a.day === localParts(now).day)).toHaveLength(1);
    expect(db.holidays.every((h) => h.verify)).toBe(true);
    const ids = db.checkins.map((c) => `${c.team_id}|${c.person_id}|${c.day}`);
    expect(new Set(ids).size).toBe(ids.length);
    // Morning tick: Rohan is skipped (leave), Ananya and Kavya already answered in-app.
    const r = runTick(db, new Date("2026-12-16T04:05:00Z"), { baseUrl: "" });
    expect(r.skipped.map((s) => s.person)).toContain("Rohan Kulkarni");
    expect(r.prompted.map((p) => p.person)).toContain("Arjun Shetty");
    expect(r.prompted.filter((p) => p.team === "Payroll squad").map((p) => p.person)).not.toContain("Ananya Rao");
  });
});
