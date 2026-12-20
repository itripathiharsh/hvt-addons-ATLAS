import type { DB, Person, Schedule } from "../types";
import { weekdayOf } from "../time";

export type SkipReason =
  | { kind: "not_scheduled" } // weekend or a day the team doesn't run
  | { kind: "holiday"; name: string }
  | { kind: "absence"; source: "atlas_leave" | "manual"; note: string | null };

/** Is this day a public holiday for this person (national, or their state)? */
export function holidayFor(db: DB, person: Person, day: string) {
  return db.holidays.find(
    (h) =>
      h.day === day &&
      (h.org_id === null || h.org_id === person.org_id) &&
      (h.state_code === null || (person.state_code !== null && h.state_code === person.state_code)),
  );
}

export function absenceFor(db: DB, personId: string, day: string) {
  return db.absences.find((a) => a.person_id === personId && a.day === day);
}

/** Why a person should not be prompted on a day, or null if they should be. */
export function skipReason(db: DB, person: Person, schedule: Schedule, day: string): SkipReason | null {
  if (!schedule.weekdays.includes(weekdayOf(day))) return { kind: "not_scheduled" };
  const h = holidayFor(db, person, day);
  if (h) return { kind: "holiday", name: h.name };
  const a = absenceFor(db, person.id, day);
  if (a) return { kind: "absence", source: a.source, note: a.note };
  return null;
}

export function describeSkip(r: SkipReason): string {
  switch (r.kind) {
    case "not_scheduled":
      return "Not a standup day";
    case "holiday":
      return `Holiday: ${r.name}`;
    case "absence":
      return r.source === "atlas_leave" ? "On leave" : "Off today";
  }
}
