/**
 * Pulse data model. Mirrors supabase/migrations/0001_schema.sql (snake_case there, camelCase here).
 *
 * The anonymity rule lives in the shape of these types:
 *  - `Participation` knows WHO was asked and WHETHER they responded. Never what they said.
 *  - `ResponseRow` / `AnswerRow` know WHAT was said, with coarse attributes only.
 *    There is deliberately no person id, email, token or participation id on them.
 */

export type Role = "owner" | "admin" | "leadership" | "manager" | "employee";
export type SurveyKind = "pulse" | "enps" | "onboarding" | "exit" | "custom";
export type SurveyStatus = "draft" | "scheduled" | "open" | "closed";
export type QuestionKind = "scale5" | "nps" | "single" | "multi" | "text";
export type TenureBand = "<6m" | "6-12m" | "1-3y" | "3y+";
export type Lang = "en" | "hi";

export const THEMES = [
  "enps",
  "workload",
  "manager",
  "growth",
  "recognition",
  "pay",
  "belonging",
  "tools",
  "wellbeing",
  "leadership",
  "hybrid",
  "onboarding",
  "exit",
  "general",
] as const;
export type Theme = (typeof THEMES)[number];

export interface Organisation {
  id: string;
  name: string;
  /** Minimum responses before any result is shown. Never below 3. */
  threshold: number;
  /** Also hide a group when its numbers could be worked out by subtracting other shown groups. */
  protectBySubtraction: boolean;
  languages: Lang[];
  /** Days after opening to remind people who haven't responded. */
  reminderDays: number[];
  retentionYears: number;
  createdAt: string;
}

export interface Membership {
  id: string;
  orgId: string;
  role: Role;
  name: string;
  email: string;
  title: string;
  /** Roster entry for this user (managers and employees). Used for "my team" and "my surveys". */
  personId: string | null;
}

export interface Person {
  id: string;
  orgId: string;
  externalRef: string | null;
  email: string;
  name: string;
  department: string;
  location: string;
  managerPersonId: string | null;
  joinedOn: string; // YYYY-MM-DD
  active: boolean;
  lastWorkingDate: string | null;
}

export interface LocalText {
  en: string;
  hi?: string;
}

export interface Question {
  id: string;
  orgId: string | null; // null = library
  theme: Theme;
  kind: QuestionKind;
  text: LocalText;
  options: LocalText[] | null;
  isLibrary: boolean;
}

export interface SurveySchedule {
  cadence: "once" | "weekly" | "biweekly" | "every4weeks" | "quarterly" | "rolling";
  /** Onboarding check-ins: days after joining. */
  dayOffset?: number;
  durationDays: number;
}

export interface Survey {
  id: string;
  orgId: string;
  kind: SurveyKind;
  title: string;
  anonymous: boolean;
  schedule: SurveySchedule;
  opensAt: string; // ISO date
  closesAt: string | null; // null for rolling (onboarding/exit)
  status: SurveyStatus;
  /** YYYY-MM the survey belongs to, used for monthly summaries and trends. */
  period: string;
  /** Empty = everyone active. */
  audienceDepartments: string[];
  createdBy: string | null;
  createdAt: string;
  /** Set when a recurring survey has spawned its next run. */
  nextSurveyId: string | null;
}

export interface SurveyQuestion {
  id: string;
  surveyId: string;
  questionId: string;
  position: number;
}

export interface ParticipationToken {
  hash: string;
  channel: "email" | "reminder" | "app";
  createdAt: string;
}

/** WHO was asked and WHETHER they answered. Never WHAT. */
export interface Participation {
  id: string;
  surveyId: string;
  personId: string;
  tokens: ParticipationToken[];
  /** For rolling surveys (onboarding/exit): send on this day. */
  scheduledFor: string | null;
  sentAt: string | null;
  remindedAt: string[];
  responded: boolean;
  /** Rounded to the day, same as responses.submittedAt. */
  respondedOn: string | null;
}

/** WHAT was said. No person id, no token, no email, no participation id. */
export interface ResponseRow {
  id: string;
  surveyId: string;
  /** YYYY-MM-DD. Rounded to the day so timing can't identify anyone. */
  submittedOn: string;
  department: string;
  location: string;
  tenureBand: TenureBand;
  /** HMAC of the manager's person id. Only used for >= threshold team rollups. */
  managerKey: string | null;
}

export interface AnswerRow {
  id: string;
  responseId: string;
  questionId: string;
  valueNum: number | null;
  valueChoice: string[] | null;
  valueText: string | null;
}

export interface ActionItem {
  id: string;
  orgId: string;
  title: string;
  theme: Theme | null;
  groupType: "company" | "department" | "location";
  groupValue: string | null;
  ownerName: string;
  dueOn: string | null;
  status: "open" | "in_progress" | "done";
  published: boolean;
  body: string;
  publishedAt: string | null;
  createdAt: string;
}

export interface ApiKey {
  id: string;
  orgId: string;
  name: string;
  /** First characters, shown in the UI: pu_live_ab12… */
  prefix: string;
  hash: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

/** Local demo only: emails that would have been sent. In production these go out by email and are not stored. */
export interface OutboxMessage {
  id: string;
  orgId: string;
  to: string;
  toName: string;
  subject: string;
  body: string;
  link: string;
  kind: "invite" | "reminder";
  surveyId: string;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  orgId: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

export interface Tables {
  organisations: Organisation;
  memberships: Membership;
  people: Person;
  questions: Question;
  surveys: Survey;
  survey_questions: SurveyQuestion;
  participation: Participation;
  responses: ResponseRow;
  answers: AnswerRow;
  actions: ActionItem;
  api_keys: ApiKey;
  outbox: OutboxMessage;
  audit_log: AuditEntry;
}

export type TableName = keyof Tables;

export type DB = { [K in TableName]: Tables[K][] } & { meta: { version: number; seededAt: string } };
