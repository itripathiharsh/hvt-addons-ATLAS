import { describe, expect, it } from "vitest";
import { runTick } from "@/lib/domain/scheduler";
import { fixture, OPTS, prompts, utc } from "./fixture";

// 2026-12-16 is a Wednesday. 09:30 IST = 04:00 UTC. 09:30 Dubai (GST, UTC+4) = 05:30 UTC.

describe("scheduler idempotency", () => {
  it("never prompts the same person, team and day twice, however often it runs", () => {
    const db = fixture();
    const at = utc("2026-12-16T04:05:00");
    runTick(db, at, OPTS);
    runTick(db, at, OPTS);
    runTick(db, new Date(at.getTime() + 15 * 60000), OPTS);
    runTick(db, new Date(at.getTime() + 30 * 60000), OPTS);
    const ist = prompts(db).filter((m) => m.to_person_id !== "dxb");
    expect(ist).toHaveLength(2);
    expect(new Set(ist.map((m) => m.to_person_id))).toEqual(new Set(["lead", "tn"]));
    const rows = db.checkins.filter((c) => c.day === "2026-12-16");
    const keys = rows.map((c) => `${c.team_id}|${c.person_id}|${c.day}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(db.prompt_tokens.filter((t) => t.person_id === "lead")).toHaveLength(1);
  });

  it("sends the summary once per team per day", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    runTick(db, utc("2026-12-16T05:31:00"), OPTS); // 11:01 IST
    runTick(db, utc("2026-12-16T05:46:00"), OPTS);
    expect(db.summaries).toHaveLength(1);
    expect(db.outbox.filter((m) => m.kind === "summary")).toHaveLength(1);
  });

  it("prompts again on the next working day", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    runTick(db, utc("2026-12-17T04:00:00"), OPTS);
    expect(prompts(db).filter((m) => m.to_person_id === "tn")).toHaveLength(2);
  });
});

describe("skip rules", () => {
  it("does not prompt on weekends", () => {
    const db = fixture();
    runTick(db, utc("2026-12-19T04:30:00"), OPTS); // Saturday
    runTick(db, utc("2026-12-20T04:30:00"), OPTS); // Sunday
    expect(prompts(db)).toHaveLength(0);
    expect(db.checkins).toHaveLength(0);
  });

  it("skips national holidays for everyone in India", () => {
    const db = fixture();
    runTick(db, utc("2026-12-25T04:30:00"), OPTS); // Christmas (Friday)
    expect(prompts(db).filter((m) => m.to_person_id !== "dxb")).toHaveLength(0);
    expect(db.checkins.find((c) => c.person_id === "lead")?.status).toBe("skipped");
    expect(db.checkins.find((c) => c.person_id === "lead")?.skip_reason).toMatch(/Christmas/);
  });

  it("skips a state holiday only for people in that state", () => {
    const db = fixture();
    runTick(db, utc("2026-11-09T04:30:00"), OPTS); // Monday: Deepavali holiday in KA, not TN
    const to = prompts(db).map((m) => m.to_person_id);
    expect(to).toContain("tn");
    expect(to).not.toContain("lead");
    expect(db.checkins.find((c) => c.person_id === "lead")?.skip_reason).toMatch(/Deepavali/);
  });

  it("skips approved leave and the personal 'off today' toggle", () => {
    const db = fixture();
    db.absences.push({ id: "a1", person_id: "tn", day: "2026-12-16", source: "atlas_leave", note: null });
    db.absences.push({ id: "a2", person_id: "lead", day: "2026-12-16", source: "manual", note: null });
    runTick(db, utc("2026-12-16T04:30:00"), OPTS);
    expect(prompts(db).map((m) => m.to_person_id)).not.toContain("tn");
    expect(prompts(db).map((m) => m.to_person_id)).not.toContain("lead");
    expect(db.checkins.find((c) => c.person_id === "tn")?.skip_reason).toBe("On leave");
    expect(db.checkins.find((c) => c.person_id === "lead")?.skip_reason).toBe("Off today");
  });

  it("sends no digest when the whole team is away", () => {
    const db = fixture();
    db.people = db.people.filter((p) => p.id !== "dxb");
    runTick(db, utc("2026-12-25T04:30:00"), OPTS);
    runTick(db, utc("2026-12-25T06:00:00"), OPTS);
    expect(db.summaries).toHaveLength(0);
  });
});

describe("local-time prompt windows", () => {
  it("prompts an IST person at 09:30 IST and not before", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T03:59:00"), OPTS); // 09:29 IST
    expect(prompts(db)).toHaveLength(0);
    runTick(db, utc("2026-12-16T04:00:00"), OPTS); // 09:30 IST
    expect(prompts(db).map((m) => m.to_person_id).sort()).toEqual(["lead", "tn"]);
  });

  it("prompts a Dubai person at 09:30 Dubai time, 90 minutes after IST", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS); // 09:30 IST = 08:00 Dubai
    expect(prompts(db).map((m) => m.to_person_id)).not.toContain("dxb");
    runTick(db, utc("2026-12-16T05:29:00"), OPTS); // 09:29 Dubai
    expect(prompts(db).map((m) => m.to_person_id)).not.toContain("dxb");
    runTick(db, utc("2026-12-16T05:30:00"), OPTS); // 09:30 Dubai
    expect(prompts(db).filter((m) => m.to_person_id === "dxb")).toHaveLength(1);
    expect(db.checkins.find((c) => c.person_id === "dxb")?.day).toBe("2026-12-16");
  });

  it("uses each person's local date, not the server's", () => {
    const db = fixture();
    // 2026-12-15T22:00Z is already 03:30 on the 16th in IST: too early, nothing for the 15th either.
    runTick(db, utc("2026-12-15T22:00:00"), OPTS);
    expect(db.checkins).toHaveLength(0);
  });

  it("does not send stale prompts after the window closes", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T12:00:00"), OPTS); // 17:30 IST: window (4h) is over
    expect(prompts(db).filter((m) => m.to_person_id !== "dxb")).toHaveLength(0);
  });
});
