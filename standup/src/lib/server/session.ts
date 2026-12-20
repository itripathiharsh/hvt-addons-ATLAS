import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import type { DB, Person, Role, Team } from "../types";
import { hmac, safeEqual } from "../crypto";
import { clockNow, getStore, isSupabaseConfigured } from "../store";
import { visibleTeams } from "../domain/checkins";

export const SESSION_COOKIE = "su_session";
export const EDIT_COOKIE = "su_edit";

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s && isSupabaseConfigured()) throw new Error("SESSION_SECRET must be set when Supabase is configured");
  return s || "standup-local-demo-secret";
}

export const sign = (v: string) => `${v}.${hmac(secret(), v).slice(0, 32)}`;
export function unsign(s: string | undefined): string | null {
  if (!s) return null;
  const i = s.lastIndexOf(".");
  if (i < 0) return null;
  const v = s.slice(0, i);
  return safeEqual(sign(v), s) ? v : null;
}

export interface Viewer {
  db: DB;
  now: Date;
  person: Person;
  role: Role;
  teams: Team[]; // teams this person can see
  canAdmin: boolean;
  isLeadOf: (teamId: string) => boolean;
  canManageTeam: (teamId: string) => boolean;
  readOnly: boolean;
}

export function roleOf(db: DB, personId: string): Role {
  return db.memberships.find((m) => m.person_id === personId)?.role ?? "member";
}

export function viewerFrom(db: DB, person: Person): Viewer {
  const role = roleOf(db, person.id);
  const canAdmin = role === "owner" || role === "admin";
  const teams = visibleTeams(db, person, role);
  const isLeadOf = (teamId: string) => db.teams.some((t) => t.id === teamId && t.org_id === person.org_id && t.lead_id === person.id);
  const inOrg = (teamId: string) => db.teams.some((t) => t.id === teamId && t.org_id === person.org_id);
  return {
    db,
    now: clockNow(db),
    person,
    role,
    teams,
    canAdmin,
    isLeadOf,
    canManageTeam: (teamId) => (canAdmin && inOrg(teamId)) || isLeadOf(teamId),
    readOnly: role === "viewer",
  };
}

export async function getViewer(): Promise<Viewer | null> {
  const jar = await cookies();
  const pid = unsign(jar.get(SESSION_COOKIE)?.value);
  if (!pid) return null;
  const db = await getStore().read();
  const person = db.people.find((p) => p.id === pid && p.active);
  return person ? viewerFrom(db, person) : null;
}

export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/demo");
  return v;
}

export async function baseUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3105";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** Which team the page is about: ?team=, else the person's first team. */
export function pickTeam(v: Viewer, teamParam?: string | string[]): Team | null {
  const id = Array.isArray(teamParam) ? teamParam[0] : teamParam;
  const member = (t: Team) => v.db.team_members.some((m) => m.team_id === t.id && m.person_id === v.person.id);
  return v.teams.find((t) => t.id === id) ?? v.teams.find((t) => t.lead_id === v.person.id) ?? v.teams.find(member) ?? v.teams[0] ?? null;
}
