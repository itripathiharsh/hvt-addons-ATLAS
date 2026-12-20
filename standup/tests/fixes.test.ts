// Regression tests for bugs found while checking the prototype end to end.
import { describe, expect, it } from "vitest";
import { runTick } from "@/lib/domain/scheduler";
import { findCheckin, setOffToday, submitCheckin, visibleTeams } from "@/lib/domain/checkins";
import { buildDigest } from "@/lib/domain/digest";
import { resolveBlocker } from "@/lib/domain/blockers";
import { seedDB } from "@/lib/seed/seed";
import { latestWeekday, localParts, nextWeekday } from "@/lib/time";
import { fixture, OPTS, prompts, utc } from "./fixture";

const submit = (db: ReturnType<typeof fixture>, personId: string, day: string, at: Date, blocker?: string) => {
  const c = findCheckin(db, "t1", personId, day)!;
  return submitCheckin(db, c.id, {
    answers: { yesterday: "y", today: "t", extra: [] },
    mood: null,
    todayTasks: [],
    yesterdayTasks: [],
    newBlocker: blocker ? { text: blocker, severity: "blocked", unblocker_id: "lead", project_ref: null } : null,
    stillBlocked: {},
  }, at);
};

describe("digest blockers by day", () => {
  it("a blocker resolved today drops off today's digest but still shows on the days it was open", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    const { blocker } = submit(db, "tn", "2026-12-16", utc("2026-12-16T04:10:00"), "Waiting on the bank file");
    runTick(db, utc("2026-12-17T04:00:00"), OPTS);
    expect(buildDigest(db, db.teams[0], "2026-12-17").blockers).toHaveLength(1);
    resolveBlocker(db, blocker!.id, "lead", "Format confirmed", utc("2026-12-17T06:00:00"));
    const today = buildDigest(db, db.teams[0], "2026-12-17");
    expect(today.blockers).toHaveLength(0);
    expect(today.resolvedToday).toBe(1);
    // Yesterday's digest is history: the blocker was open then.
    const yesterday = buildDigest(db, db.teams[0], "2026-12-16");
    expect(yesterday.blockers.map((b) => b.text)).toEqual(["Waiting on the bank file"]);
    expect(yesterday.blockers[0].raised_by_id).toBe("tn");
  });
});

describe("prompting a pending row nobody was prompted for", () => {
  it("prompts someone whose leave was cancelled after the morning run, exactly once", () => {
    const db = fixture();
    db.absences.push({ id: "a1", person_id: "tn", day: "2026-12-16", source: "manual", note: null });
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    expect(findCheckin(db, "t1", "tn", "2026-12-16")!.status).toBe("skipped");
    setOffToday(db, "tn", "2026-12-16", false); // "I'm working after all"
    runTick(db, utc("2026-12-16T04:15:00"), OPTS);
    runTick(db, utc("2026-12-16T04:30:00"), OPTS);
    expect(prompts(db).filter((m) => m.to_person_id === "tn")).toHaveLength(1);
  });

  it("does not re-prompt someone already prompted or already submitted", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    submit(db, "tn", "2026-12-16", utc("2026-12-16T04:05:00"));
    runTick(db, utc("2026-12-16T04:15:00"), OPTS);
    expect(prompts(db).filter((m) => m.to_person_id === "tn")).toHaveLength(1);
    expect(prompts(db).filter((m) => m.to_person_id === "lead")).toHaveLength(1);
  });
});

describe("team visibility", () => {
  it("members see their own teams plus teams shared with the whole org; admins and viewers see all", () => {
    const db = fixture();
    db.teams.push({ id: "t2", org_id: "o1", external_ref: null, name: "Other", lead_id: null, visibility: "team", summary_recipients: "lead" });
    const tn = db.people.find((p) => p.id === "tn")!;
    expect(visibleTeams(db, tn, "member").map((t) => t.id)).toEqual(["t1"]);
    db.teams[1].visibility = "org";
    expect(visibleTeams(db, tn, "member").map((t) => t.id)).toEqual(["t1", "t2"]);
    db.teams[1].visibility = "team";
    expect(visibleTeams(db, tn, "viewer").map((t) => t.id)).toEqual(["t1", "t2"]);
    expect(visibleTeams(db, tn, "admin").map((t) => t.id)).toEqual(["t1", "t2"]);
  });
});

describe("demo seed on a weekend", () => {
  it("opens on the last working day with the demo clock set, so the morning run has prompts to send", () => {
    const saturday = new Date("2026-12-19T06:00:00Z");
    const db = seedDB(saturday);
    expect(db.meta.demo_clock).not.toBeNull();
    const sim = new Date(db.meta.demo_clock!.sim_ms);
    expect(localParts(sim).day).toBe("2026-12-18");
    expect(localParts(sim).hhmm).toBe("09:20");
    expect(db.absences.some((a) => a.person_id === "p-rohan" && a.day === "2026-12-18")).toBe(true);
    const r = runTick(db, new Date("2026-12-18T04:05:00Z"), { baseUrl: "" }); // 09:35 IST Friday
    expect(r.prompted.map((p) => p.person).sort()).toEqual(["Arjun Shetty", "Divya Subramanian"]); // Rohan on leave; Ananya, Kavya answered in-app
  });

  it("weekday helpers", () => {
    expect(latestWeekday("2026-12-19")).toBe("2026-12-18");
    expect(latestWeekday("2026-12-20")).toBe("2026-12-18");
    expect(latestWeekday("2026-12-16")).toBe("2026-12-16");
    expect(nextWeekday("2026-12-18")).toBe("2026-12-21");
    expect(nextWeekday("2026-12-16")).toBe("2026-12-17");
  });

  it("on a weekday the seed runs on real time", () => {
    expect(seedDB(new Date("2026-12-16T03:00:00Z")).meta.demo_clock).toBeNull();
  });
});

describe("participation before the morning run", () => {
  it("counts someone on approved leave as away, not as still to come, before any prompt has gone out", () => {
    const db = fixture();
    db.absences.push({ id: "a1", person_id: "tn", day: "2026-12-16", source: "atlas_leave", note: null });
    const d = buildDigest(db, db.teams[0], "2026-12-16"); // no check-in rows yet
    expect(d.participation.expected).toBe(2);
    expect(d.participation.skipped).toEqual([{ name: "TN", reason: "On leave" }]);
    runTick(db, utc("2026-12-16T04:00:00"), OPTS); // after the run the row exists; still counted once
    expect(buildDigest(db, db.teams[0], "2026-12-16").participation.skipped).toHaveLength(1);
  });
});

describe("closed days", () => {
  it("adding someone to the team later doesn't change a past day's participation", () => {
    const db = fixture();
    runTick(db, utc("2026-12-16T04:00:00"), OPTS);
    runTick(db, utc("2026-12-16T05:31:00"), OPTS); // 11:01 IST: digest sent, day closed (Dubai not yet prompted)
    const before = buildDigest(db, db.teams[0], "2026-12-16").participation.expected;
    db.people.push({ ...db.people[1], id: "new", name: "NEW", external_ref: "ref_new" });
    db.team_members.push({ team_id: "t1", person_id: "new" });
    expect(buildDigest(db, db.teams[0], "2026-12-16").participation.expected).toBe(before);
  });
});
