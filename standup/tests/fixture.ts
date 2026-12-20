import type { DB, Person } from "@/lib/types";
import { emptyDB } from "@/lib/seed/seed";
import { holidayLibrary } from "@/lib/seed/holidays";

export const OPTS = { baseUrl: "http://test" };

export function person(id: string, state: string | null, tz = "Asia/Kolkata"): Person {
  return { id, org_id: "o1", external_ref: `ref_${id}`, email: `${id}@x.example`, name: id.toUpperCase(), title: "", city: "", timezone: tz, state_code: state, active: true };
}

/** One team: lead (KA, IST), a TN member (IST), and a Dubai member. Prompt 09:30, summary 11:00, Mon–Fri. */
export function fixture(): DB {
  const db = emptyDB();
  db.organisations.push({ id: "o1", name: "Test Org", slug: "t", created_at: "" });
  db.people.push(person("lead", "KA"), person("tn", "TN"), person("dxb", null, "Asia/Dubai"));
  db.teams.push({ id: "t1", org_id: "o1", external_ref: "team_1", name: "Team", lead_id: "lead", visibility: "team", summary_recipients: "lead" });
  for (const p of ["lead", "tn", "dxb"]) db.team_members.push({ team_id: "t1", person_id: p });
  db.schedules.push({ team_id: "t1", weekdays: [1, 2, 3, 4, 5], prompt_time: "09:30", summary_time: "11:00", questions: [], mood_enabled: true });
  db.holidays.push(...holidayLibrary());
  return db;
}

export const utc = (s: string) => new Date(`${s}Z`);
export const prompts = (db: DB) => db.outbox.filter((m) => m.kind === "prompt");
