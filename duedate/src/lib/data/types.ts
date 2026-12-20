/** Row types — one per table in supabase/migrations. Dates are 'YYYY-MM-DD' (IST), timestamps are IST strings. */
import type { AppliesWhen, Category, DueRule, Frequency } from '../engine/rules';
import type { Penalty } from '../engine/starter-pack';

export type Role = 'owner' | 'admin' | 'preparer' | 'reviewer' | 'ca' | 'viewer';
export type ObligationStatus = 'upcoming' | 'in_progress' | 'filed' | 'late_filed' | 'verified' | 'not_applicable' | 'skipped';
export type EntityType = 'pvt_ltd' | 'llp' | 'partnership' | 'proprietor' | 'other';

export interface User { id: string; name: string; email: string; title: string | null; created_at: string }
export interface Organisation { id: string; name: string; plan: string; created_at: string }
export interface Membership { id: string; org_id: string; user_id: string; role: Role; created_at: string }

export interface Entity {
  id: string; org_id: string; legal_name: string; type: EntityType;
  pan: string | null; tan: string | null; gstin: string[]; pf_code: string | null; esi_code: string | null; cin: string | null;
  created_at: string;
}
export interface Location { id: string; org_id: string; entity_id: string; state_code: string; city: string; is_registered_office: boolean }
export interface HeadcountSnapshot {
  id: string; org_id: string; entity_id: string; state_code: string; as_of: string; total: number; esi_eligible: number;
  source: 'manual' | 'atlas'; created_at: string;
}
/** Answers to the applicability wizard that aren't headcount (one row per entity). */
export interface EntityFacts {
  id: string; org_id: string; entity_id: string;
  has_tan: boolean; deducts_tds_salary: boolean; deducts_tds_non_salary: boolean; expects_tax_liability: boolean;
  gst_registered: boolean; pf_registered: boolean; bonus_act_covered: boolean;
  payroll: { period: string; gross_total: number; tds_total: number } | null;
  updated_at: string;
}

export interface RulePack { id: string; key: string; name: string }
export interface Rule {
  id: string; pack_id: string; key: string; version: number; title: string; authority: string; category: Category;
  state_code: string | null; frequency: Frequency; due_rule: DueRule; applies_when: AppliesWhen;
  form_name: string; portal_url: string; penalty: Penalty | null; notes: string;
  source_url: string; verified_on: string | null; is_active: boolean; created_at: string;
}
export interface RuleExtension {
  id: string; rule_key: string; period_label: string; original_due: string; new_due: string;
  circular_url: string; note: string; created_by: string; created_at: string;
}
export interface OrgRuleSetting {
  id: string; org_id: string; rule_key: string;
  /** null = follow applicability; true/false = manual override (with reason) */
  enabled: boolean | null; reason: string | null;
  default_owner_id: string | null; default_reviewer_id: string | null;
}

export interface Obligation {
  id: string; org_id: string; entity_id: string; rule_key: string; rule_version: number; period_label: string;
  period_start: string; period_end: string; due_date: string; original_due_date: string | null;
  status: ObligationStatus; status_reason: string | null;
  owner_id: string | null; reviewer_id: string | null;
  filed_on: string | null; filed_by: string | null; reference_no: string | null; amount_paid: number | null; delay_days: number | null;
  verified_by: string | null; verified_on: string | null; locked: boolean;
  created_at: string; updated_at: string;
}
export interface ObligationFile {
  id: string; org_id: string; obligation_id: string; storage_path: string; file_name: string; mime: string; size: number;
  uploaded_by: string; created_at: string;
}
export interface ObligationComment { id: string; org_id: string; obligation_id: string; user_id: string; body: string; created_at: string }
export interface Reminder {
  id: string; org_id: string; obligation_id: string; kind: 't7' | 't3' | 't1' | 'due' | 'overdue';
  send_on: string; sent_at: string | null; channel: 'email' | 'in_app';
}
export interface Notification {
  id: string; org_id: string; user_id: string; obligation_id: string | null; kind: string; title: string; body: string;
  read_at: string | null; emailed: boolean; created_at: string;
}
export interface AuditEntry {
  id: string; org_id: string; actor_id: string | null; actor_label: string; entity_type: string; entity_id: string; action: string;
  before: unknown; after: unknown; created_at: string;
}
export interface ApiKey {
  id: string; org_id: string; name: string; key_hash: string; prefix: string; last4: string;
  created_by: string | null; last_used_at: string | null; revoked_at: string | null; created_at: string;
}
export interface WebhookEndpoint { id: string; org_id: string; url: string; secret: string; events: string[]; active: boolean; created_at: string }
export interface WebhookDelivery {
  id: string; org_id: string; endpoint_id: string; event: string; payload: unknown; status_code: number | null;
  attempt: number; error: string | null; delivered_at: string | null; created_at: string;
}
export interface IcalToken { id: string; org_id: string; user_id: string | null; token: string; created_at: string }
export interface OrgSettings {
  id: string; org_id: string; reminder_offsets: number[]; digest_enabled: boolean; created_at: string;
}

export interface Tables {
  users: User;
  organisations: Organisation;
  memberships: Membership;
  entities: Entity;
  locations: Location;
  headcount_snapshots: HeadcountSnapshot;
  entity_facts: EntityFacts;
  rule_packs: RulePack;
  rules: Rule;
  rule_extensions: RuleExtension;
  org_rule_settings: OrgRuleSetting;
  org_settings: OrgSettings;
  obligations: Obligation;
  obligation_files: ObligationFile;
  obligation_comments: ObligationComment;
  reminders: Reminder;
  notifications: Notification;
  audit_log: AuditEntry;
  api_keys: ApiKey;
  webhook_endpoints: WebhookEndpoint;
  webhook_deliveries: WebhookDelivery;
  ical_tokens: IcalToken;
}
export type TableName = keyof Tables;
export const TABLE_NAMES: TableName[] = [
  'users', 'organisations', 'memberships', 'entities', 'locations', 'headcount_snapshots', 'entity_facts',
  'rule_packs', 'rules', 'rule_extensions', 'org_rule_settings', 'org_settings', 'obligations', 'obligation_files',
  'obligation_comments', 'reminders', 'notifications', 'audit_log', 'api_keys', 'webhook_endpoints',
  'webhook_deliveries', 'ical_tokens',
];
