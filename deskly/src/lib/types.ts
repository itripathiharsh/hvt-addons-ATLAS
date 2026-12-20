export type Role = "owner" | "admin" | "office_manager" | "front_desk" | "employee";
export type Half = "full" | "am" | "pm";
export type DeskBookingStatus = "booked" | "checked_in" | "released" | "cancelled" | "no_show";
export type RoomBookingStatus = "booked" | "checked_in" | "released" | "cancelled";
export type VisitorStatus = "expected" | "checked_in" | "checked_out" | "cancelled" | "denied";

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  visitor_retention_days: number;
  nda_text: string;
  nda_required: boolean;
}

export interface Person {
  id: string;
  org_id: string;
  external_ref: string | null;
  email: string;
  name: string;
  team: string;
  photo_url: string | null;
  role: Role;
  /** Office manager: the office they look after. */
  office_id: string | null;
  active: boolean;
  /** Display-only avatar hue for the map. */
  hue: number;
}

export interface Office {
  id: string;
  org_id: string;
  name: string;
  city: string;
  address: string;
  map_url: string;
  checkin_opens: string; // "08:00"
  checkin_cutoff: string; // "11:00"
  capacity_pct: number; // 0..100
}

export interface Floor {
  id: string;
  office_id: string;
  name: string;
  /** Data URL in local mode, a Storage path in Supabase. */
  plan_image: string | null;
  width: number;
  height: number;
  sort: number;
}

export interface Zone {
  id: string;
  floor_id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  reserved_team: string | null;
  reserved_days: number[]; // 1 = Mon … 5 = Fri
}

export interface Desk {
  id: string;
  floor_id: string;
  zone_id: string | null;
  code: string;
  x: number;
  y: number;
  rotation: number;
  amenities: string[];
  kind: "hot" | "assigned";
  assigned_person_id: string | null;
  active: boolean;
}

export interface Room {
  id: string;
  floor_id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  capacity: number;
  amenities: string[];
  bookable_by: { teams: string[] } | null; // null = everyone
  display_token: string;
  active: boolean;
}

export interface DeskBooking {
  id: string;
  desk_id: string;
  person_id: string;
  day: string;
  half: Half;
  status: DeskBookingStatus;
  checked_in_at: string | null;
  source: "web" | "atlas" | "recurring";
  recurring_id: string | null;
  created_at: string;
}

export interface RecurringBooking {
  id: string;
  person_id: string;
  desk_id: string | null;
  zone_id: string | null;
  weekdays: number[];
  from_day: string;
  until_day: string | null;
  created_at: string;
}

export interface RoomBooking {
  id: string;
  room_id: string;
  person_id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  attendees: string[];
  status: RoomBookingStatus;
  checked_in_at: string | null;
  external_ref: string | null;
  created_at: string;
}

export interface Visitor {
  id: string;
  org_id: string;
  office_id: string;
  host_person_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  purpose: string | null;
  expected_at: string;
  pass_token_hash: string;
  status: VisitorStatus;
  walk_in: boolean;
  /** Walk-ins wait for the host to approve before the front desk can check them in. */
  walk_in_approval: "pending" | "approved" | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  nda_accepted_at: string | null;
  delete_after: string; // DATE
  personal_data_deleted_at: string | null;
  created_at: string;
}

export interface Policy {
  office_id: string;
  max_days_ahead: number;
  max_bookings_per_week: number;
  office_days_target: number;
}

export interface ApiKey {
  id: string;
  org_id: string;
  name: string;
  prefix: string;
  key_hash: string;
  created_by: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface OutboxMessage {
  id: string;
  channel: "email" | "in_app";
  to_person_id: string | null;
  to_email: string | null;
  subject: string;
  body: string;
  link: string | null;
  kind: string;
  created_at: string;
  read_at: string | null;
}

export interface WebhookEvent {
  id: string;
  type: "desk.checked_in" | "desk.no_show" | "visitor.arrived" | "room.booked" | "room.released";
  payload: Record<string, unknown>;
  created_at: string;
}

export interface AuditEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

export interface DB {
  version: number;
  seeded_at: string;
  last_jobs_at: string | null;
  organisations: Organisation[];
  people: Person[];
  offices: Office[];
  floors: Floor[];
  zones: Zone[];
  desks: Desk[];
  rooms: Room[];
  desk_bookings: DeskBooking[];
  recurring_bookings: RecurringBooking[];
  room_bookings: RoomBooking[];
  visitors: Visitor[];
  policies: Policy[];
  api_keys: ApiKey[];
  outbox: OutboxMessage[];
  webhook_events: WebhookEvent[];
  audit_log: AuditEntry[];
}
