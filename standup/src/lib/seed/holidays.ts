// Holiday library: national + Karnataka (KA), Maharashtra (MH), Tamil Nadu (TN), 2026–27.
// Every date is marked verify: true. Festival dates move with the lunar calendar and each state
// publishes its own gazette list; check against the official notification before relying on them.
import type { Holiday } from "../types";

type Row = [day: string, name: string, state: string | null];

const ROWS: Row[] = [
  // ---- 2026 · national (gazetted, observed across India)
  ["2026-01-26", "Republic Day", null],
  ["2026-08-15", "Independence Day", null],
  ["2026-10-02", "Gandhi Jayanti", null],
  ["2026-12-25", "Christmas", null],
  // ---- 2026 · Karnataka
  ["2026-01-15", "Makara Sankranti", "KA"],
  ["2026-03-19", "Ugadi", "KA"],
  ["2026-05-01", "May Day", "KA"],
  ["2026-09-14", "Ganesh Chaturthi", "KA"],
  ["2026-10-20", "Vijayadashami", "KA"],
  ["2026-11-01", "Kannada Rajyotsava", "KA"],
  ["2026-11-09", "Deepavali (Balipadyami)", "KA"],
  // ---- 2026 · Maharashtra
  ["2026-02-19", "Chhatrapati Shivaji Maharaj Jayanti", "MH"],
  ["2026-03-19", "Gudi Padwa", "MH"],
  ["2026-04-14", "Dr. Babasaheb Ambedkar Jayanti", "MH"],
  ["2026-05-01", "Maharashtra Day", "MH"],
  ["2026-09-14", "Ganesh Chaturthi", "MH"],
  ["2026-10-20", "Dussehra", "MH"],
  ["2026-11-09", "Diwali (Balipratipada)", "MH"],
  // ---- 2026 · Tamil Nadu
  ["2026-01-15", "Pongal", "TN"],
  ["2026-01-16", "Thiruvalluvar Day", "TN"],
  ["2026-01-17", "Uzhavar Thirunal", "TN"],
  ["2026-04-14", "Tamil New Year / Ambedkar Jayanti", "TN"],
  ["2026-05-01", "May Day", "TN"],
  ["2026-10-19", "Ayudha Pooja", "TN"],
  ["2026-10-20", "Vijayadashami", "TN"],
  ["2026-11-08", "Deepavali", "TN"],
  // ---- 2027 · national
  ["2027-01-26", "Republic Day", null],
  ["2027-08-15", "Independence Day", null],
  ["2027-10-02", "Gandhi Jayanti", null],
  ["2027-12-25", "Christmas", null],
  // ---- 2027 · Karnataka
  ["2027-01-15", "Makara Sankranti", "KA"],
  ["2027-04-07", "Ugadi", "KA"],
  ["2027-05-01", "May Day", "KA"],
  ["2027-09-04", "Ganesh Chaturthi", "KA"],
  ["2027-10-09", "Vijayadashami", "KA"],
  ["2027-10-29", "Deepavali", "KA"],
  ["2027-11-01", "Kannada Rajyotsava", "KA"],
  // ---- 2027 · Maharashtra
  ["2027-02-19", "Chhatrapati Shivaji Maharaj Jayanti", "MH"],
  ["2027-04-07", "Gudi Padwa", "MH"],
  ["2027-04-14", "Dr. Babasaheb Ambedkar Jayanti", "MH"],
  ["2027-05-01", "Maharashtra Day", "MH"],
  ["2027-09-04", "Ganesh Chaturthi", "MH"],
  ["2027-10-09", "Dussehra", "MH"],
  ["2027-10-29", "Diwali (Lakshmi Puja)", "MH"],
  // ---- 2027 · Tamil Nadu
  ["2027-01-15", "Pongal", "TN"],
  ["2027-01-16", "Thiruvalluvar Day", "TN"],
  ["2027-01-17", "Uzhavar Thirunal", "TN"],
  ["2027-04-14", "Tamil New Year / Ambedkar Jayanti", "TN"],
  ["2027-05-01", "May Day", "TN"],
  ["2027-10-08", "Ayudha Pooja", "TN"],
  ["2027-10-28", "Deepavali", "TN"],
];

export function holidayLibrary(): Holiday[] {
  return ROWS.map(([day, name, state]) => ({
    id: `hol-${day}-${state ?? "IN"}-${name.toLowerCase().replace(/[^a-z]+/g, "-")}`,
    org_id: null,
    state_code: state,
    day,
    name,
    verify: true,
  }));
}

export const STATES: Record<string, string> = { KA: "Karnataka", MH: "Maharashtra", TN: "Tamil Nadu" };
