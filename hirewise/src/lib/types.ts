// Row types shared by the local demo store and the Supabase adapter.
// Column names match supabase/migrations so one adapter can map 1:1.

export type Role = 'owner' | 'admin' | 'recruiter' | 'hiring_manager' | 'employee';
export type JobStatus = 'draft' | 'published' | 'paused' | 'closed';
export type EmploymentType = 'full_time' | 'part_time' | 'intern' | 'contract';
export type ApplicantStatus = 'received' | 'in_review' | 'shortlisted' | 'rejected' | 'hired' | 'withdrawn';
export type Source = 'direct' | 'referral' | 'google_jobs' | 'linkedin' | 'campus' | 'other';
export type ReferralStatus =
  | 'submitted'
  | 'in_process'
  | 'hired'
  | 'bonus_pending'
  | 'bonus_paid'
  | 'not_selected'
  | 'expired';
export type QuestionKind = 'text' | 'yes_no' | 'choice' | 'number' | 'ctc' | 'notice_days';

export interface Perk {
  title: string;
  body: string;
}

export interface Organisation {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  brand_color: string;
  theme: 'light' | 'dark';
  tagline: string;
  about: string;
  perks: Perk[];
  locations: string[];
  life_at: string;
  custom_domain: string | null;
  leaderboard_enabled: boolean;
  retention_months: number;
  referral_window_days: number;
  created_at: string;
}

export interface Person {
  id: string;
  email: string;
  name: string;
  department: string | null;
  level: string | null;
  active: boolean;
  auth_user_id: string | null;
  created_at: string;
}

export interface Membership {
  id: string;
  org_id: string;
  person_id: string;
  role: Role;
  created_at: string;
}

export interface Job {
  id: string;
  org_id: string;
  external_ref: string | null;
  slug: string;
  title: string;
  department: string;
  level: string | null;
  locations: string[];
  remote: boolean;
  employment_type: EmploymentType;
  experience_min: number | null;
  experience_max: number | null;
  salary_min_lpa: number | null;
  salary_max_lpa: number | null;
  show_salary: boolean;
  description_html: string;
  skills: string[];
  status: JobStatus;
  published_at: string | null;
  valid_through: string | null;
  hiring_manager_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Knockout {
  op: 'gt' | 'lt' | 'eq';
  value: string | number;
  flag: string;
}

export interface ScreeningQuestion {
  id: string;
  org_id: string;
  job_id: string;
  kind: QuestionKind;
  label: string;
  options: string[];
  required: boolean;
  knockout: Knockout | null;
  position: number;
  created_at: string;
}

export interface Applicant {
  id: string;
  org_id: string;
  job_id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  links: { linkedin?: string; github?: string; portfolio?: string };
  resume_path: string | null;
  resume_name: string | null;
  resume_mime: string | null;
  answers: Record<string, string>;
  notice_days: number | null;
  current_ctc_lpa: number | null;
  expected_ctc_lpa: number | null;
  source: Source;
  source_detail: string | null;
  referral_id: string | null;
  status: ApplicantStatus;
  flags: string[];
  external_ref: string | null;
  status_token: string;
  consent_at: string;
  retain_until: string;
  created_at: string;
  updated_at: string;
}

export interface ReferralLink {
  id: string;
  org_id: string;
  person_id: string;
  job_id: string | null;
  code: string;
  clicks: number;
  created_at: string;
}

export interface Referral {
  id: string;
  org_id: string;
  job_id: string | null;
  referrer_id: string;
  link_id: string | null;
  candidate_email: string;
  candidate_name: string;
  applicant_id: string | null;
  note: string | null;
  resume_path: string | null;
  status: ReferralStatus;
  credited_until: string;
  bonus_amount: number | null;
  hired_on: string | null;
  bonus_payable_on: string | null;
  bonus_due_notified_at: string | null;
  paid_on: string | null;
  created_at: string;
  updated_at: string;
}

export interface BonusRule {
  id: string;
  org_id: string;
  department: string | null;
  level: string | null;
  amount_inr: number;
  probation_days: number;
  cap_per_employee: number | null; // ₹ per financial year (Apr–Mar); null = no cap
  created_at: string;
}

export interface PageView {
  id: string;
  org_id: string;
  job_id: string | null;
  source: Source;
  day: string;
  views: number;
  apply_starts: number;
  created_at: string;
}

export interface ApiKey {
  id: string;
  org_id: string;
  name: string;
  prefix: string;
  last4: string;
  key_hash: string;
  created_by: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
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
  org_id: string;
  endpoint_id: string;
  event: string;
  payload: unknown;
  status: 'pending' | 'success' | 'failed';
  attempts: number;
  response_code: number | null;
  last_error: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface AuditLog {
  id: string;
  org_id: string;
  actor: string;
  action: string;
  target: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface OutboxEmail {
  id: string;
  org_id: string;
  to_email: string;
  subject: string;
  body: string;
  created_at: string;
}

export interface Tables {
  organisations: Organisation;
  people: Person;
  memberships: Membership;
  jobs: Job;
  screening_questions: ScreeningQuestion;
  applicants: Applicant;
  referral_links: ReferralLink;
  referrals: Referral;
  bonus_rules: BonusRule;
  page_views: PageView;
  api_keys: ApiKey;
  webhook_endpoints: WebhookEndpoint;
  webhook_deliveries: WebhookDelivery;
  audit_log: AuditLog;
  outbox_emails: OutboxEmail;
}

export type TableName = keyof Tables;
export const TABLES: TableName[] = [
  'organisations',
  'people',
  'memberships',
  'jobs',
  'screening_questions',
  'applicants',
  'referral_links',
  'referrals',
  'bonus_rules',
  'page_views',
  'api_keys',
  'webhook_endpoints',
  'webhook_deliveries',
  'audit_log',
  'outbox_emails',
];
