/**
 * Fictional demo data: "Neelgiri Labs", one Bengaluru office, two floors.
 * Every name, company and address here is made up.
 */
import type { DB, Desk, DeskBooking, Floor, Person, Role, Room, RoomBooking, Visitor, Zone } from "../types";
import { addDays, istDay, istInstant, isWeekend, weekStart } from "../time";
import { newDisplayToken, newPassCode, uid } from "../crypto";
import { visitorDeleteAfter } from "../domain";

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ORG_ID = "org_neelgiri";
export const OFFICE_ID = "off_blr";

export const DEMO_PEOPLE = {
  admin: "p_priya",
  office_manager: "p_arjun",
  front_desk: "p_lakshmi",
  employee: "p_kabir",
} as const;

const PEOPLE: [string, string, string, Role?][] = [
  ["p_priya", "Priya Raman", "Leadership", "admin"],
  ["p_arjun", "Arjun Shetty", "Operations", "office_manager"],
  ["p_lakshmi", "Lakshmi Narayan", "Operations", "front_desk"],
  ["p_kabir", "Kabir Rao", "Engineering", "employee"],
  ["p_meera", "Meera Pillai", "Engineering"],
  ["p_rohan", "Rohan Kulkarni", "Engineering"],
  ["p_divya", "Divya Hegde", "Engineering"],
  ["p_vikram", "Vikram Iyengar", "Engineering"],
  ["p_sneha", "Sneha Gowda", "Engineering"],
  ["p_aditya", "Aditya Bhat", "Engineering"],
  ["p_farah", "Farah Siddiqui", "Engineering"],
  ["p_naveen", "Naveen Reddy", "Engineering"],
  ["p_tanvi", "Tanvi Joshi", "Engineering"],
  ["p_ishaan", "Ishaan Malhotra", "Design"],
  ["p_kavya", "Kavya Menon", "Design"],
  ["p_zoya", "Zoya Khan", "Design"],
  ["p_siddharth", "Siddharth Nair", "Design"],
  ["p_ritika", "Ritika Das", "Design"],
  ["p_harsh", "Harshita Agarwal", "Sales"],
  ["p_manoj", "Manoj Patil", "Sales"],
  ["p_aisha", "Aisha Fernandes", "Sales"],
  ["p_karthik", "Karthik Subramanian", "Sales"],
  ["p_neha", "Neha Chauhan", "Sales"],
  ["p_omkar", "Omkar Deshpande", "Sales"],
  ["p_gayatri", "Gayatri Rao", "Operations"],
  ["p_suresh", "Suresh Babu", "Operations"],
  ["p_anjali", "Anjali Verma", "People"],
  ["p_rahul_p", "Rahul Prakash", "People"],
  ["p_deepa", "Deepa Krishnan", "People"],
  ["p_amit", "Amit Saxena", "Leadership"],
];

const ZONE_COLORS = {
  eng: "#2F6FEB",
  design: "#9B87F5",
  cafe: "#E9A100",
  quiet: "#0E8C83",
  sales: "#E5487A",
};

function pod(floorId: string, zoneId: string, prefix: string, start: number, x0: number, y0: number, rows: number, cols: number): Desk[] {
  const out: Desk[] = [];
  let n = start;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({
        id: `d_${prefix}${String(n).padStart(2, "0")}`.toLowerCase(),
        floor_id: floorId,
        zone_id: zoneId,
        code: `${prefix}-${String(n).padStart(2, "0")}`,
        x: x0 + c * 76,
        y: y0 + r * 52,
        rotation: r % 2 === 0 ? 0 : 180,
        amenities: [n % 3 === 0 ? "standing desk" : "monitor", ...(c === cols - 1 ? ["near window"] : [])],
        kind: "hot",
        assigned_person_id: null,
        active: true,
      });
      n++;
    }
  }
  return out;
}

export function buildSeed(now = new Date()): DB {
  const rand = mulberry32(20261216);
  const today = istDay(now);
  const created = now.toISOString();

  const people: Person[] = PEOPLE.map(([id, name, team, role], i) => ({
    id,
    org_id: ORG_ID,
    external_ref: i % 7 === 6 ? null : `atlas_${id.slice(2)}`,
    email: `${name.split(" ")[0].toLowerCase()}@neelgiri.example`,
    name,
    team,
    photo_url: null,
    role: role ?? "employee",
    office_id: role === "office_manager" || role === "front_desk" ? OFFICE_ID : null,
    active: true,
    hue: Math.round((i * 47) % 360),
  }));

  const floors: Floor[] = [
    { id: "fl_3", office_id: OFFICE_ID, name: "3rd floor · Collab", plan_image: null, width: 1200, height: 720, sort: 1 },
    { id: "fl_4", office_id: OFFICE_ID, name: "4th floor · Focus", plan_image: null, width: 1200, height: 720, sort: 2 },
  ];

  const zones: Zone[] = [
    { id: "z_eng", floor_id: "fl_3", name: "Engineering pod", color: ZONE_COLORS.eng, x: 40, y: 60, w: 400, h: 330, reserved_team: null, reserved_days: [] },
    { id: "z_design", floor_id: "fl_3", name: "Design studio", color: ZONE_COLORS.design, x: 470, y: 60, w: 360, h: 330, reserved_team: "Design", reserved_days: [2, 4] },
    { id: "z_cafe", floor_id: "fl_3", name: "Café & lounge", color: ZONE_COLORS.cafe, x: 40, y: 430, w: 790, h: 230, reserved_team: null, reserved_days: [] },
    { id: "z_quiet", floor_id: "fl_4", name: "Quiet zone", color: ZONE_COLORS.quiet, x: 40, y: 60, w: 500, h: 300, reserved_team: null, reserved_days: [] },
    { id: "z_sales", floor_id: "fl_4", name: "Sales & Ops", color: ZONE_COLORS.sales, x: 40, y: 400, w: 500, h: 260, reserved_team: "Sales", reserved_days: [1] },
  ];

  const desks: Desk[] = [
    ...pod("fl_3", "z_eng", "A", 1, 130, 150, 2, 3),
    ...pod("fl_3", "z_eng", "A", 7, 130, 280, 2, 3),
    ...pod("fl_3", "z_design", "A", 13, 540, 190, 2, 4),
    ...pod("fl_4", "z_quiet", "B", 1, 110, 160, 2, 5),
    ...pod("fl_4", "z_sales", "B", 11, 110, 490, 2, 5),
  ];
  const priyaDesk = desks.find((d) => d.code === "B-01")!;
  priyaDesk.kind = "assigned";
  priyaDesk.assigned_person_id = "p_priya";

  const rooms: Room[] = [
    { id: "r_nandi", floor_id: "fl_3", name: "Nandi", x: 870, y: 60, w: 290, h: 180, capacity: 8, amenities: ["TV", "VC kit", "whiteboard"], bookable_by: null, display_token: newDisplayToken(), active: true },
    { id: "r_kabini", floor_id: "fl_3", name: "Kabini", x: 870, y: 270, w: 290, h: 150, capacity: 6, amenities: ["TV", "whiteboard"], bookable_by: null, display_token: newDisplayToken(), active: true },
    { id: "r_tulsi", floor_id: "fl_3", name: "Tulsi booth", x: 870, y: 450, w: 140, h: 110, capacity: 1, amenities: ["VC kit"], bookable_by: null, display_token: newDisplayToken(), active: true },
    { id: "r_hampi", floor_id: "fl_4", name: "Hampi", x: 600, y: 60, w: 340, h: 230, capacity: 12, amenities: ["TV", "VC kit", "whiteboard"], bookable_by: null, display_token: newDisplayToken(), active: true },
    { id: "r_coorg", floor_id: "fl_4", name: "Coorg", x: 600, y: 330, w: 220, h: 160, capacity: 4, amenities: ["TV"], bookable_by: null, display_token: newDisplayToken(), active: true },
  ];

  // ---- Desk bookings for this week (and a few next week) ----
  const teamZone: Record<string, string[]> = {
    Engineering: ["z_eng"],
    Design: ["z_design"],
    Sales: ["z_sales"],
    Operations: ["z_sales", "z_quiet"],
    People: ["z_quiet"],
    Leadership: ["z_quiet"],
  };
  const monday = weekStart(today);
  const days = [0, 1, 2, 3, 4, 7, 8, 9].map((n) => addDays(monday, n)).filter((d) => !isWeekend(d));
  const cutoffPassed = now >= istInstant(today, "11:00");
  const checkinOpen = now >= istInstant(today, "08:00");
  const bookings: DeskBooking[] = [];
  const taken = new Set<string>();
  const book = (personId: string, day: string, preferredZones: string[], source: DeskBooking["source"] = "web") => {
    const pool = [
      ...desks.filter((d) => preferredZones.includes(d.zone_id ?? "")),
      ...desks.filter((d) => !preferredZones.includes(d.zone_id ?? "")),
    ].filter((d) => d.kind === "hot" || d.assigned_person_id === personId);
    const assigned = desks.find((d) => d.assigned_person_id === personId);
    const desk = assigned ?? pool.find((d) => !taken.has(`${d.id}|${day}`));
    if (!desk || taken.has(`${desk.id}|${day}`)) return;
    taken.add(`${desk.id}|${day}`);
    let status: DeskBooking["status"] = "booked";
    let checkedIn: string | null = null;
    if (day < today) {
      status = rand() < 0.88 ? "checked_in" : "no_show";
    } else if (day === today && (cutoffPassed || (checkinOpen && rand() < 0.65))) {
      status = "checked_in";
    }
    if (status === "checked_in") {
      checkedIn = istInstant(day, `0${8 + Math.floor(rand() * 2)}:${String(Math.floor(rand() * 60)).padStart(2, "0")}`).toISOString();
    }
    bookings.push({ id: uid(), desk_id: desk.id, person_id: personId, day, half: "full", status, checked_in_at: checkedIn, source, recurring_id: null, created_at: created });
  };

  const todayIsWorkday = !isWeekend(today);
  // Who is in today: 18 people (not the demo employee, so they can book themselves).
  const inToday = new Set(
    ["p_priya", "p_arjun", "p_lakshmi", "p_meera", "p_rohan", "p_divya", "p_vikram", "p_sneha", "p_ishaan", "p_kavya", "p_zoya", "p_harsh", "p_manoj", "p_aisha", "p_gayatri", "p_anjali", "p_amit", "p_tanvi"],
  );
  for (const p of people) {
    if (p.id === DEMO_PEOPLE.employee) continue;
    for (const day of days) {
      const isToday = day === today;
      const goes = isToday ? inToday.has(p.id) : rand() < (p.team === "Operations" ? 0.8 : 0.5);
      if (goes) book(p.id, day, teamZone[p.team] ?? ["z_quiet"]);
    }
  }
  // The demo employee was in on Monday (if that has passed), so "my week" isn't empty history.
  if (monday < today) book(DEMO_PEOPLE.employee, monday, ["z_eng"]);

  // ---- Room bookings today ----
  const rb = (roomId: string, personId: string, title: string, start: string, end: string): RoomBooking => {
    const s = istInstant(today, start);
    const past = now.getTime() > s.getTime();
    return {
      id: uid(),
      room_id: roomId,
      person_id: personId,
      title,
      starts_at: s.toISOString(),
      ends_at: istInstant(today, end).toISOString(),
      attendees: [],
      status: past ? "checked_in" : "booked",
      checked_in_at: past ? s.toISOString() : null,
      external_ref: null,
      created_at: created,
    };
  };
  const roomBookings: RoomBooking[] = todayIsWorkday
    ? [
        rb("r_nandi", "p_meera", "Sprint planning", "10:00", "11:00"),
        rb("r_coorg", "p_amit", "1:1 · Amit / Anjali", "11:30", "12:00"),
        rb("r_kabini", "p_ishaan", "Design review", "14:00", "15:00"),
        rb("r_hampi", "p_harsh", "Q1 pipeline review", "15:30", "16:30"),
        rb("r_nandi", "p_rohan", "Incident retro", "17:00", "17:45"),
      ]
    : [];

  // ---- Visitors: 2 expected today, some history, one past retention ----
  const outbox: DB["outbox"] = [];
  const visitor = (
    host: string,
    name: string,
    company: string,
    purpose: string,
    expectedAt: Date,
    status: Visitor["status"],
    email: string | null,
  ): Visitor => {
    const { code, hash } = newPassCode();
    const v: Visitor = {
      id: uid(),
      org_id: ORG_ID,
      office_id: OFFICE_ID,
      host_person_id: host,
      name,
      email,
      phone: null,
      company,
      purpose,
      expected_at: expectedAt.toISOString(),
      pass_token_hash: hash,
      status,
      walk_in: false,
      walk_in_approval: null,
      checked_in_at: status === "checked_out" || status === "checked_in" ? expectedAt.toISOString() : null,
      checked_out_at: status === "checked_out" ? new Date(expectedAt.getTime() + 75 * 60_000).toISOString() : null,
      nda_accepted_at: null,
      delete_after: visitorDeleteAfter(expectedAt.toISOString(), 90),
      personal_data_deleted_at: null,
      created_at: created,
    };
    if (status === "expected" && email) {
      outbox.push({
        id: uid(),
        channel: "email",
        to_person_id: null,
        to_email: email,
        subject: `Your visitor pass for Neelgiri Labs, ${istDay(expectedAt)}`,
        body: `Hi ${name.split(" ")[0]}, ${people.find((p) => p.id === host)?.name} has invited you to Neelgiri Labs, Indiranagar. Show this pass at reception. Pass code: ${code}`,
        link: `/pass/${code}`,
        kind: "visitor.invited",
        created_at: created,
        read_at: null,
      });
    }
    return v;
  };
  const visitors: Visitor[] = [
    visitor("p_kabir", "Rahul Menon", "Kaveri AgroTech", "Integration workshop", istInstant(today, "16:00"), "expected", "rahul.menon@kaveri-agrotech.example"),
    visitor("p_priya", "Sana Qureshi", "Lotus Freight", "Partnership discussion", istInstant(today, "17:30"), "expected", "sana@lotusfreight.example"),
    visitor("p_harsh", "Joseph Mathew", "Coastline Retail", "Product demo", istInstant(addDays(today, -6), "11:00"), "checked_out", "joseph@coastline.example"),
    visitor("p_anjali", "Pooja Shenoy", "Self", "Interview", istInstant(addDays(today, -2), "15:00"), "checked_out", "pooja.s@mail.example"),
    // Older than the 90-day retention: the first job run strips its personal data.
    visitor("p_arjun", "Ganesh Murthy", "Brightline Facilities", "AC maintenance", istInstant(addDays(today, -100), "10:00"), "checked_out", null),
  ];

  return {
    version: 1,
    seeded_at: created,
    last_jobs_at: null,
    organisations: [
      {
        id: ORG_ID,
        name: "Neelgiri Labs",
        slug: "neelgiri",
        visitor_retention_days: 90,
        nda_required: false,
        nda_text: "I will follow the office rules, wear my visitor badge and stay with my host in work areas.",
      },
    ],
    people,
    offices: [
      {
        id: OFFICE_ID,
        org_id: ORG_ID,
        name: "Indiranagar HQ",
        city: "Bengaluru",
        address: "3rd & 4th floor, 12 Lakeview Lane, Indiranagar, Bengaluru 560038",
        map_url: "https://www.openstreetmap.org/search?query=Indiranagar%2C%20Bengaluru",
        checkin_opens: "08:00",
        checkin_cutoff: "11:00",
        capacity_pct: 80,
      },
    ],
    floors,
    zones,
    desks,
    rooms,
    desk_bookings: bookings,
    recurring_bookings: [],
    room_bookings: roomBookings,
    visitors,
    policies: [{ office_id: OFFICE_ID, max_days_ahead: 14, max_bookings_per_week: 5, office_days_target: 3 }],
    api_keys: [],
    outbox,
    webhook_events: [],
    audit_log: [{ id: uid(), actor: "system", action: "demo.seeded", detail: `Demo office seeded for the week of ${monday}`, at: created }],
  };
}

