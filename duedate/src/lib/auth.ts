/**
 * Sessions. Local demo: one-click roles, no passwords. The session is a signed
 * cookie { userId, orgId }. Production should swap this for Supabase Auth
 * (email + password, Google) — see README.
 */
import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './data/db';
import type { Membership, Organisation, Role, User } from './data/types';

const COOKIE = 'dd_session';

export function secret(): string {
  const s = process.env.DUEDATE_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === 'production' && process.env.SUPABASE_URL) {
    throw new Error('DUEDATE_SECRET must be set in production');
  }
  return 'duedate-local-demo-secret-not-for-production';
}

export function sign(payload: string): string {
  return createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function verifySig(payload: string, sig: string): boolean {
  const a = Buffer.from(sign(payload));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function setSession(userId: string, orgId: string) {
  const payload = Buffer.from(JSON.stringify({ u: userId, o: orgId })).toString('base64url');
  (await cookies()).set(COOKIE, `${payload}.${sign(payload)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', secure: process.env.NODE_ENV === 'production', maxAge: 60 * 60 * 24 * 14,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export interface Session {
  user: User;
  org: Organisation;
  membership: Membership;
  role: Role;
  orgs: { org: Organisation; role: Role }[];
}

export async function getSession(): Promise<Session | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig || !verifySig(payload, sig)) return null;
  let parsed: { u: string; o: string };
  try { parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')); } catch { return null; }
  const store = db();
  const user = await store.get('users', parsed.u);
  if (!user) return null;
  const memberships = await store.list('memberships', { user_id: user.id });
  const membership = memberships.find((m) => m.org_id === parsed.o) ?? memberships[0];
  if (!membership) return null;
  const org = await store.get('organisations', membership.org_id);
  if (!org) return null;
  const orgs = (await Promise.all(memberships.map(async (m) => ({ org: (await store.get('organisations', m.org_id))!, role: m.role }))))
    .filter((x) => x.org);
  return { user, org, membership, role: membership.role, orgs };
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/signin');
  return s;
}

// ---------------------------------------------------------------------------
// Permissions (spec §3.14)
// ---------------------------------------------------------------------------
export type Action = 'settings' | 'rules_toggle' | 'assign' | 'file' | 'verify' | 'unlock' | 'mark_na' | 'comment' | 'api_keys' | 'delete_org';

const MATRIX: Record<Role, Action[]> = {
  owner: ['settings', 'rules_toggle', 'assign', 'file', 'verify', 'unlock', 'mark_na', 'comment', 'api_keys', 'delete_org'],
  admin: ['settings', 'rules_toggle', 'assign', 'file', 'verify', 'unlock', 'mark_na', 'comment', 'api_keys'],
  preparer: ['file', 'comment'],
  reviewer: ['verify', 'comment'],
  ca: ['file', 'verify', 'mark_na', 'comment'],
  viewer: [],
};

export function can(role: Role, action: Action): boolean {
  return MATRIX[role].includes(action);
}

/** Preparers may file only items assigned to them. */
export function canFile(role: Role, userId: string, ownerId: string | null): boolean {
  if (!can(role, 'file')) return false;
  return role !== 'preparer' || ownerId === userId;
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner', admin: 'Admin', preparer: 'Preparer', reviewer: 'Reviewer', ca: 'CA (external)', viewer: 'Viewer',
};
