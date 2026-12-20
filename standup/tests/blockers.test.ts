import { describe, expect, it } from "vitest";
import { runTick } from "@/lib/domain/scheduler";
import { submitCheckin, findCheckin, isLocked, lookupToken } from "@/lib/domain/checkins";
import { buildDigest } from "@/lib/domain/digest";
import { carryOver } from "@/lib/domain/blockers";
import { fixture, OPTS, utc } from "./fixture";

const answer = (db: ReturnType<typeof fixture>, personId: string, day: string, at: Date, blocker?: string, stillBlocked: Record<string, boolean> = {}) => {
  const c = findCheckin(db, "t1", personId, day)!;
  return submitCheckin(db, c.id, {
    answers: { yesterday: "y", today: "t", extra: [] },
    mood: 4,
    todayTasks: [],
    yesterdayTasks: [],
    newBlocker: blocker ? { text: blocker, severity: "blocked", unblocker_id: "lead", project_ref: "PRJ-1" } : null,
    stillBlocked,
  }, at);
};

describe("blocker carry-over", () => {
  it("carries an open blocker into the next standup day, once", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    answer(db, "tn", "2026-12-16", utc("2026-12-16T04:10:00"), "Bank file format unknown");
    const b = db.blockers[0];
    expect(b.status).toBe("open");
    expect(b.carried_days).toBe(0);

    runTick(db, utc("2026-12-17T04:00:00"), OPTS);
    runTick(db, utc("2026-12-17T04:15:00"), OPTS); // re-run must not double count
    expect(b.carried_days).toBe(1);
    expect(b.last_carried_on).toBe("2026-12-17");

    // Friday, then skip the weekend, then Monday.
    runTick(db, utc("2026-12-18T04:00:00"), OPTS);
    runTick(db, utc("2026-12-19T04:00:00"), OPTS);
    runTick(db, utc("2026-12-20T04:00:00"), OPTS);
    runTick(db, utc("2026-12-21T04:00:00"), OPTS);
    expect(b.carried_days).toBe(3);
  });

  it("stops carrying once resolved via 'still blocked?' and fires blocker.resolved", () => {
    const db = fixture();
    db.webhook_endpoints.push({ id: "w1", org_id: "o1", url: "http://hook", secret: "s", events: ["blocker.opened", "blocker.resolved"], active: true, created_at: "" });
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    answer(db, "tn", "2026-12-16", utc("2026-12-16T04:10:00"), "Waiting on access");
    const b = db.blockers[0];
    runTick(db, utc("2026-12-17T04:00:00"), OPTS);
    answer(db, "tn", "2026-12-17", utc("2026-12-17T04:10:00"), undefined, { [b.id]: false });
    expect(b.status).toBe("resolved");
    runTick(db, utc("2026-12-18T04:00:00"), OPTS);
    expect(b.carried_days).toBe(1);
    expect(db.webhook_deliveries.map((d) => d.event)).toEqual(["blocker.opened", "blocker.resolved"]);
  });

  it("carryOver ignores blockers raised today and other people's blockers", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    answer(db, "tn", "2026-12-16", utc("2026-12-16T04:10:00"), "x");
    expect(carryOver(db, "t1", "tn", "2026-12-16")).toHaveLength(0);
    expect(carryOver(db, "t1", "lead", "2026-12-17")).toHaveLength(0);
    expect(carryOver(db, "t1", "tn", "2026-12-17")).toHaveLength(1);
  });

  it("puts open blockers first in the digest, fully-blocked before slowing", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    answer(db, "tn", "2026-12-16", utc("2026-12-16T04:10:00"), "fully blocked one");
    const c = findCheckin(db, "t1", "lead", "2026-12-16")!;
    submitCheckin(db, c.id, { answers: { yesterday: "", today: "t", extra: [] }, mood: 3, todayTasks: [], yesterdayTasks: [], newBlocker: { text: "slow one", severity: "slow", unblocker_id: null, project_ref: null }, stillBlocked: {} }, utc("2026-12-16T04:20:00"));
    const d = buildDigest(db, db.teams[0], "2026-12-16");
    expect(d.blockers.map((b) => b.text)).toEqual(["fully blocked one", "slow one"]);
    expect(d.participation.submitted).toBe(2);
    expect(d.mood).toBeNull(); // fewer than 3 answers: hidden
  });
});

describe("answer links and locking", () => {
  it("links are single-use and answers are marked edited after the lock", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    const link = db.outbox.find((m) => m.to_person_id === "tn")!.link!;
    const token = link.split("/a/")[1];
    expect(lookupToken(db, token, utc("2026-12-16T04:01:00")).state).toBe("ok");
    const r1 = answer(db, "tn", "2026-12-16", utc("2026-12-16T04:10:00"));
    expect(r1.checkin.edited_after_lock).toBe(false);
    expect(lookupToken(db, token, utc("2026-12-16T04:11:00")).state).toBe("used");
    expect(isLocked(db, db.teams[0], "2026-12-16", utc("2026-12-16T05:29:00"))).toBe(false);
    expect(isLocked(db, db.teams[0], "2026-12-16", utc("2026-12-16T05:30:00"))).toBe(true);
    const r2 = answer(db, "tn", "2026-12-16", utc("2026-12-16T06:00:00"));
    expect(r2.checkin.edited_after_lock).toBe(true);
    expect(lookupToken(db, "nope", utc("2026-12-16T06:00:00")).state).toBe("invalid");
  });
});
