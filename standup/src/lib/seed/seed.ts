// Demo data for a fictional company. No real customers or people.
import type { DB, Person, PersonTask } from "../types";
import { addDays, latestWeekday, localParts, zonedToUtc } from "../time";
import { skipReason } from "../domain/calendar";
import { scheduleFor } from "../domain/checkins";
import { holidayLibrary } from "./holidays";

export const ORG_ID = "org-kaveri";
export const DEMO_PEOPLE = {
  admin: "p-meera",
  lead: "p-ananya",
  member: "p-arjun",
  viewer: "p-nikhil",
} as const;

export function emptyDB(): DB {
  return {
    meta: { seeded_at: new Date().toISOString(), demo_clock: null },
    organisations: [],
    memberships: [],
    people: [],
    teams: [],
    team_members: [],
    schedules: [],
    holidays: [],
    absences: [],
    checkins: [],
    checkin_tasks: [],
    person_tasks: [],
    blockers: [],
    prompt_tokens: [],
    summaries: [],
    outbox: [],
    api_keys: [],
    webhook_endpoints: [],
    webhook_deliveries: [],
    audit_log: [],
  };
}

const P = (id: string, name: string, title: string, city: string, state: string | null, tz = "Asia/Kolkata"): Person => ({
  id,
  org_id: ORG_ID,
  external_ref: `atlas_${id.slice(2)}`,
  email: `${id.slice(2)}@kaveri.example`,
  name,
  title,
  city,
  timezone: tz,
  state_code: state,
  active: true,
});

// Tiny deterministic PRNG so the seed reads the same every time.
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const WORK: Record<string, string[]> = {
  "p-ananya": ["Reviewed the payroll v3 rollout plan with finance", "Paired with Arjun on the arrears calculation", "Triaged payroll support tickets", "Wrote the cut-over checklist for March payroll", "Sprint planning for payroll v3"],
  "p-rohan": ["Fixed rounding in the PF wage ceiling calc", "Migrated salary structures to the new schema", "Wrote tests for LOP proration", "Optimised the payslip PDF job", "Reviewed the TDS projection PR"],
  "p-divya": ["Regression run on payslip generation", "Wrote test cases for the HDFC bulk payout file", "Verified PT slabs for Karnataka and Maharashtra", "Logged three bugs in the arrears flow", "Exploratory testing on the reimbursements form"],
  "p-arjun": ["Built the arrears calculation endpoint", "Hooked payslip preview to the new engine", "Fixed the invoice bug on the bonus run", "Added an audit trail to salary revisions", "Cleaned up the payroll run status page"],
  "p-kavya": ["Shipped the DPDP consent banner copy", "Drafted the data-retention settings page", "Built the consent log export", "Synced with legal on DPDP notice wording", "Fixed the dark mode contrast on payslips"],
  "p-vikram": ["Planned the 2.0 release train", "Reviewed the offline sync design", "Unblocked the CI signing step", "1:1s with the mobile team", "Wrote the release notes draft"],
  "p-sneha": ["Built the leave request screen on Android", "Fixed the attendance widget crash", "Added pull-to-refresh on My Work", "Wired push notifications for approvals", "Profiled cold start time"],
  "p-karthik": ["Built the iOS payslip viewer", "Fixed a keyboard overlap on the leave form", "Updated the camera permission string", "Added Face ID unlock", "Shipped TestFlight build 2.0.3"],
  "p-farhan": ["Designed the empty states for My Work", "Prototyped the new check-in card", "Ran a usability call with two managers", "Updated the icon set to the Kesar style", "Reviewed the Android leave screen build"],
};

const TASKS: Omit<PersonTask, "updated_at">[] = [
  { person_id: "p-arjun", task_ref: "TSK-1412", title: "Arrears calculation for mid-month revisions", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-arjun", task_ref: "TSK-1418", title: "Payslip preview against the new engine", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-arjun", task_ref: "TSK-1431", title: "Bonus run invoice totals mismatch", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-arjun", task_ref: "TSK-1440", title: "HDFC bulk payout file export", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-arjun", task_ref: "TSK-1502", title: "Consent log API for DPDP", project_ref: "PRJ-DPDP", project_name: "DPDP consent" },
  { person_id: "p-divya", task_ref: "TSK-1441", title: "Test plan: bulk payout file", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-divya", task_ref: "TSK-1445", title: "PT slab regression suite", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-kavya", task_ref: "TSK-1500", title: "Data-retention settings page", project_ref: "PRJ-DPDP", project_name: "DPDP consent" },
  { person_id: "p-kavya", task_ref: "TSK-1505", title: "Consent log export (CSV)", project_ref: "PRJ-DPDP", project_name: "DPDP consent" },
  { person_id: "p-rohan", task_ref: "TSK-1420", title: "LOP proration edge cases", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-ananya", task_ref: "TSK-1400", title: "Payroll v3 cut-over checklist", project_ref: "PRJ-PAYROLL-V3", project_name: "Payroll v3" },
  { person_id: "p-sneha", task_ref: "TSK-2101", title: "Android leave request screen", project_ref: "PRJ-MOBILE-2", project_name: "Mobile app 2.0" },
  { person_id: "p-sneha", task_ref: "TSK-2110", title: "Release track setup on Play Console", project_ref: "PRJ-MOBILE-2", project_name: "Mobile app 2.0" },
  { person_id: "p-karthik", task_ref: "TSK-2120", title: "iOS payslip viewer", project_ref: "PRJ-MOBILE-2", project_name: "Mobile app 2.0" },
  { person_id: "p-farhan", task_ref: "TSK-2130", title: "Check-in card prototype", project_ref: "PRJ-MOBILE-2", project_name: "Mobile app 2.0" },
  { person_id: "p-vikram", task_ref: "TSK-2100", title: "2.0 release train plan", project_ref: "PRJ-MOBILE-2", project_name: "Mobile app 2.0" },
];

export function seedDB(realNow: Date = new Date()): DB {
  const db = emptyDB();
  // The demo always starts on a working day. On a weekend it opens on Friday at 09:20 IST via the demo clock,
  // so "run the scheduler" has something to do instead of silently skipping Saturday.
  const realDay = localParts(realNow, "Asia/Kolkata").day;
  const anchor = latestWeekday(realDay);
  const now = anchor === realDay ? realNow : zonedToUtc(anchor, "09:20", "Asia/Kolkata");
  if (anchor !== realDay) db.meta.demo_clock = { set_at_ms: Date.now(), sim_ms: now.getTime() };
  db.organisations.push({ id: ORG_ID, name: "Kaveri Labs", slug: "kaveri", created_at: now.toISOString() });

  db.people.push(
    P("p-meera", "Meera Iyer", "Head of Engineering", "Chennai", "TN"),
    P("p-ananya", "Ananya Rao", "Payroll squad lead", "Bengaluru", "KA"),
    P("p-rohan", "Rohan Kulkarni", "Backend engineer", "Pune", "MH"),
    P("p-divya", "Divya Subramanian", "QA engineer", "Chennai", "TN"),
    P("p-arjun", "Arjun Shetty", "Backend engineer", "Bengaluru", "KA"),
    P("p-kavya", "Kavya Nair", "Full-stack engineer", "Bengaluru", "KA"),
    P("p-vikram", "Vikram Joshi", "Mobile lead", "Pune", "MH"),
    P("p-sneha", "Sneha Deshpande", "Android engineer", "Pune", "MH"),
    P("p-karthik", "Karthik Raman", "iOS engineer", "Chennai", "TN"),
    P("p-farhan", "Farhan Shaikh", "Product designer (remote, Dubai)", "Dubai", null, "Asia/Dubai"),
    P("p-nikhil", "Nikhil Bhat", "Founder", "Bengaluru", "KA"),
  );
  const roles: Record<string, "owner" | "admin" | "lead" | "member" | "viewer"> = {
    "p-meera": "admin",
    "p-ananya": "lead",
    "p-vikram": "lead",
    "p-nikhil": "viewer",
  };
  for (const p of db.people) db.memberships.push({ org_id: ORG_ID, person_id: p.id, role: roles[p.id] ?? "member" });

  db.teams.push(
    { id: "t-payroll", org_id: ORG_ID, external_ref: "atlas_team_payroll", name: "Payroll squad", lead_id: "p-ananya", visibility: "team", summary_recipients: "lead" },
    { id: "t-mobile", org_id: ORG_ID, external_ref: "atlas_team_mobile", name: "Mobile app", lead_id: "p-vikram", visibility: "team", summary_recipients: "lead" },
  );
  const tm = (team_id: string, ids: string[]) => ids.forEach((person_id) => db.team_members.push({ team_id, person_id }));
  tm("t-payroll", ["p-ananya", "p-rohan", "p-divya", "p-arjun", "p-kavya"]);
  tm("t-mobile", ["p-vikram", "p-sneha", "p-karthik", "p-farhan", "p-kavya"]);

  db.schedules.push(
    { team_id: "t-payroll", weekdays: [1, 2, 3, 4, 5], prompt_time: "09:30", summary_time: "11:00", mood_enabled: true, questions: [{ id: "q-prs", label: "Any PRs that need a review?", kind: "text" }] },
    { team_id: "t-mobile", weekdays: [1, 2, 3, 4, 5], prompt_time: "10:00", summary_time: "11:30", mood_enabled: true, questions: [] },
  );
  db.holidays.push(...holidayLibrary());
  db.person_tasks.push(...TASKS.map((t) => ({ ...t, updated_at: now.toISOString() })));

  const today = localParts(now, "Asia/Kolkata").day;
  // Rohan is on approved leave today (pushed from Atlas).
  db.absences.push(
    { id: "abs-rohan-today", person_id: "p-rohan", day: today, source: "atlas_leave", note: "Casual leave (approved in Atlas)" },
    { id: "abs-sneha-past", person_id: "p-sneha", day: addDays(today, -6), source: "atlas_leave", note: "Sick leave" },
  );

  // Two weeks of history.
  const rand = rng(42);
  const ids = new Map<string, number>();
  for (let back = 14; back >= 1; back--) {
    const day = addDays(today, -back);
    for (const team of db.teams) {
      const sched = scheduleFor(db, team.id);
      for (const m of db.team_members.filter((x) => x.team_id === team.id)) {
        const person = db.people.find((p) => p.id === m.person_id)!;
        const reason = skipReason(db, person, sched, day);
        if (reason?.kind === "not_scheduled") continue;
        const id = `ci-${team.id.slice(2)}-${person.id.slice(2)}-${day}`;
        const at = zonedToUtc(day, sched.prompt_time, person.timezone);
        if (reason) {
          db.checkins.push({ id, team_id: team.id, person_id: person.id, day, answers: { yesterday: "", today: "", extra: [] }, mood: null, prompted_at: null, submitted_at: null, updated_at: null, edited_after_lock: false, status: "skipped", skip_reason: reason.kind === "holiday" ? `Holiday: ${reason.name}` : "On leave" });
          continue;
        }
        const missed = rand() < 0.08 && person.id !== "p-arjun";
        const pool = WORK[person.id] ?? ["Worked on the sprint board"];
        const n = ids.get(person.id) ?? 0;
        ids.set(person.id, n + 2);
        const y = pool[n % pool.length];
        const t = pool[(n + 1) % pool.length];
        const submitted = new Date(at.getTime() + (5 + Math.floor(rand() * 40)) * 60000).toISOString();
        db.checkins.push({
          id,
          team_id: team.id,
          person_id: person.id,
          day,
          answers: missed ? { yesterday: "", today: "", extra: [] } : { yesterday: `- ${y}`, today: `- ${t}`, extra: [] },
          mood: missed ? null : 3 + Math.floor(rand() * 3),
          prompted_at: at.toISOString(),
          submitted_at: missed ? null : submitted,
          updated_at: missed ? null : submitted,
          edited_after_lock: false,
          status: missed ? "pending" : "submitted",
          skip_reason: null,
        });
      }
      if (sched.weekdays.includes(((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1)) {
        db.summaries.push({ id: `sum-${team.id}-${day}`, team_id: team.id, day, body_md: `Summary for ${team.name} on ${day} (seeded)`, ai_body: null, sent_at: zonedToUtc(day, sched.summary_time, "Asia/Kolkata").toISOString() });
      }
    }
  }

  // Arjun's last check-in planned something specific, so today's "yesterday" prefill is meaningful.
  const arjunLast = db.checkins.filter((c) => c.person_id === "p-arjun" && c.team_id === "t-payroll" && c.status === "submitted").sort((a, b) => b.day.localeCompare(a.day))[0];
  if (arjunLast) {
    arjunLast.answers.today = "- Finish the arrears calculation endpoint\n- Start on the HDFC bulk payout export";
    db.checkin_tasks.push(
      { checkin_id: arjunLast.id, task_ref: "TSK-1412", title_snapshot: "Arrears calculation for mid-month revisions", kind: "today" },
      { checkin_id: arjunLast.id, task_ref: "TSK-1440", title_snapshot: "HDFC bulk payout file export", kind: "today" },
    );
  }

  // Blockers: two open, two resolved in the past.
  const submittedDays = (pid: string, team: string) => db.checkins.filter((c) => c.person_id === pid && c.team_id === team && c.status === "submitted").map((c) => c.day).sort();
  const divyaDays = submittedDays("p-divya", "t-payroll");
  const divyaOpened = divyaDays[Math.max(0, divyaDays.length - 3)];
  const snehaDays = submittedDays("p-sneha", "t-mobile");
  const snehaOpened = snehaDays[snehaDays.length - 1];
  const karthikDays = submittedDays("p-karthik", "t-mobile");
  const mk = (o: Partial<DB["blockers"][number]> & Pick<DB["blockers"][number], "id" | "team_id" | "raised_by" | "text" | "severity" | "opened_on">) => ({
    checkin_id: `ci-${o.team_id.slice(2)}-${o.raised_by.slice(2)}-${o.opened_on}`,
    unblocker_id: null,
    status: "open" as const,
    created_at: zonedToUtc(o.opened_on, "09:50", "Asia/Kolkata").toISOString(),
    acknowledged_at: null,
    resolved_at: null,
    resolved_by: null,
    resolution_note: null,
    project_ref: null,
    carried_days: divyaDays.filter((d) => d > o.opened_on).length,
    last_carried_on: divyaDays[divyaDays.length - 1] ?? o.opened_on,
    ...o,
  });
  db.blockers.push(
    mk({ id: "b-bankfile", team_id: "t-payroll", raised_by: "p-divya", text: "HDFC hasn't confirmed the bulk payout file format, so I can't finish the payout test cases.", severity: "blocked", unblocker_id: "p-ananya", project_ref: "PRJ-PAYROLL-V3", opened_on: divyaOpened }),
    mk({ id: "b-playconsole", team_id: "t-mobile", raised_by: "p-sneha", text: "Waiting on Play Console admin access to set up the 2.0 release track.", severity: "slow", unblocker_id: "p-vikram", project_ref: "PRJ-MOBILE-2", opened_on: snehaOpened, carried_days: 0, last_carried_on: snehaOpened }),
    mk({ id: "b-camera", team_id: "t-mobile", raised_by: "p-karthik", text: "App Store review rejected the build over the camera permission string.", severity: "blocked", unblocker_id: "p-farhan", project_ref: "PRJ-MOBILE-2", opened_on: karthikDays[2], status: "resolved", resolved_at: zonedToUtc(karthikDays[4], "15:10", "Asia/Kolkata").toISOString(), resolved_by: "p-karthik", resolution_note: "New copy approved in review", carried_days: 2, last_carried_on: karthikDays[4] }),
    mk({ id: "b-ptslab", team_id: "t-payroll", raised_by: "p-arjun", text: "Need the latest Maharashtra PT slab notification before I merge.", severity: "slow", unblocker_id: "p-rohan", project_ref: "PRJ-PAYROLL-V3", opened_on: divyaDays[1], status: "resolved", resolved_at: zonedToUtc(divyaDays[2], "12:30", "Asia/Kolkata").toISOString(), resolved_by: "p-rohan", resolution_note: "Shared the gazette PDF", carried_days: 1, last_carried_on: divyaDays[2] }),
  );
  for (const b of db.blockers) if (!db.checkins.some((c) => c.id === b.checkin_id)) b.checkin_id = null;

  // Two people already checked in today from the Atlas My Work card, before the morning prompt.
  for (const [pid, text] of [
    ["p-ananya", "- Review Arjun's arrears PR\n- Chase HDFC on the payout file format"],
    ["p-kavya", "- Finish the data-retention settings page"],
  ] as const) {
    const at = new Date(now.getTime() - 20 * 60000).toISOString();
    db.checkins.push({ id: `ci-payroll-${pid.slice(2)}-${today}`, team_id: "t-payroll", person_id: pid, day: today, answers: { yesterday: `- ${WORK[pid][0]}`, today: text, extra: [] }, mood: 4, prompted_at: null, submitted_at: at, updated_at: at, edited_after_lock: false, status: "submitted", skip_reason: null });
  }
  return db;
}
