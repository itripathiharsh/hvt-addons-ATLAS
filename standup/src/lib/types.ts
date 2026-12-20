// Standup data model. Mirrors supabase/migrations/0001_init.sql (snake_case in SQL, same names here).

export type Role = "owner" | "admin" | "lead" | "member" | "viewer";
export type Severity = "slow" | "blocked";
export type BlockerStatus = "open" | "acknowledged" | "resolved";
export type CheckinStatus = "pending" | "submitted" | "skipped";

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  created_at: string;
}

export interface Membership {
  org_id: string;
  person_id: string;
  role: Role;
}

export interface Person {
  id: string;
  org_id: string;
  external_ref: string | null; // Atlas profile id
  email: string;
  name: string;
  title: string;
  city: string;
  timezone: string; // IANA, default Asia/Kolkata
  state_code: string | null; // e.g. KA, MH, TN
  active: boolean;
}

export interface Team {
  id: string;
  org_id: string;
  external_ref: string | null;
  name: string;
  lead_id: string | null;
  visibility: "team" | "org";
  summary_recipients: "lead" | "team";
}

export interface TeamMember {
  team_id: string;
  person_id: string;
}

export interface Question {
  id: string;
  label: string;
  kind: "text" | "scale";
}

export interface Schedule {
  team_id: string;
  weekdays: number[]; // 1 = Monday … 7 = Sunday (ISO)
  prompt_time: string; // "09:30" in each person's local time
  summary_time: string; // "11:00" in the lead's local time
  questions: Question[]; // extra questions beyond yesterday/today/blockers (max 5 total)
  mood_enabled: boolean;
}

export interface Holiday {
  id: string;
  org_id: string | null; // null = library
  state_code: string | null; // null = national
  day: string; // YYYY-MM-DD
  name: string;
  verify: boolean; // library dates must be checked against the official gazette
}

export interface Absence {
  id: string;
  person_id: string;
  day: string;
  source: "atlas_leave" | "manual";
  note: string | null;
}

export interface Answers {
  yesterday: string;
  today: string;
  extra: { question_id: string; answer: string }[];
}

export interface Checkin {
  id: string;
  team_id: string;
  person_id: string;
  day: string;
  answers: Answers;
  mood: number | null;
  prompted_at: string | null;
  submitted_at: string | null;
  updated_at: string | null;
  edited_after_lock: boolean;
  status: CheckinStatus;
  skip_reason: string | null;
}

export interface CheckinTask {
  checkin_id: string;
  task_ref: string;
  title_snapshot: string;
  kind: "yesterday" | "today";
}

export interface PersonTask {
  person_id: string;
  task_ref: string;
  title: string;
  project_ref: string | null;
  project_name: string | null;
  updated_at: string;
}

export interface Blocker {
  id: string;
  team_id: string;
  checkin_id: string | null;
  raised_by: string;
  text: string;
  unblocker_id: string | null;
  severity: Severity;
  status: BlockerStatus;
  opened_on: string; // local day it was raised
  created_at: string;
  acknowledged_at: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolution_note: string | null;
  project_ref: string | null;
  carried_days: number;
  last_carried_on: string | null; // day of the last carry-over, for idempotency
}

export interface PromptToken {
  id: string;
  person_id: string;
  team_id: string;
  day: string;
  token_hash: string;
  created_at: string;
  expires_at: string;
  used_at: string | null;
}

export interface Summary {
  id: string;
  team_id: string;
  day: string;
  body_md: string;
  ai_body: string | null;
  sent_at: string;
}

export interface OutboxMessage {
  id: string;
  kind: "prompt" | "summary" | "blocker";
  to: string;
  to_person_id: string | null;
  subject: string;
  body: string;
  link: string | null;
  created_at: string;
}

export interface ApiKey {
  id: string;
  org_id: string;
  name: string;
  prefix: string; // first 12 chars, for display
  key_hash: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface WebhookEndpoint {
  id: string;
  org_id: string;
  url: string;
  secret: string;
  events: string[];
  active: boolean;
  created_at: string;
}

export interface WebhookDelivery {
  id: string;
  endpoint_id: string;
  event: string;
  payload: unknown;
  status: "pending" | "sending" | "delivered" | "failed";
  claimed_at?: string | null;
  response_code: number | null;
  attempts: number;
  created_at: string;
}

export interface AuditEntry {
  id: string;
  org_id: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

export interface Meta {
  seeded_at: string;
  // Demo clock (local mode only): simulated time = sim_ms + (Date.now() - set_at_ms)
  demo_clock: { set_at_ms: number; sim_ms: number } | null;
}

export interface DB {
  meta: Meta;
  organisations: Organisation[];
  memberships: Membership[];
  people: Person[];
  teams: Team[];
  team_members: TeamMember[];
  schedules: Schedule[];
  holidays: Holiday[];
  absences: Absence[];
  checkins: Checkin[];
  checkin_tasks: CheckinTask[];
  person_tasks: PersonTask[];
  blockers: Blocker[];
  prompt_tokens: PromptToken[];
  summaries: Summary[];
  outbox: OutboxMessage[];
  api_keys: ApiKey[];
  webhook_endpoints: WebhookEndpoint[];
  webhook_deliveries: WebhookDelivery[];
  audit_log: AuditEntry[];
}

export const TABLES = [
  "organisations",
  "memberships",
  "people",
  "teams",
  "team_members",
  "schedules",
  "holidays",
  "absences",
  "checkins",
  "checkin_tasks",
  "person_tasks",
  "blockers",
  "prompt_tokens",
  "summaries",
  "outbox",
  "api_keys",
  "webhook_endpoints",
  "webhook_deliveries",
  "audit_log",
] as const;
export type TableName = (typeof TABLES)[number];
