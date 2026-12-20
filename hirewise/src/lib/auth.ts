// Session handling. Demo mode: one-click role sign-in with an HMAC-signed cookie.
// Production would swap getSession() for Supabase Auth (see README).

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db } from './db';
import { hmac, safeEqual } from './security';
import type { Membership, Organisation, Person, Role } from './types';

export const SESSION_COOKIE = 'hw_session';
const MAX_AGE = 60 * 60 * 24 * 7;

export interface Session {
  person: Person;
  membership: Membership;
  org: Organisation;
  role: Role;
}

export function encodeSession(membershipId: string): string {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const body = `${membershipId}.${exp}`;
  return `${body}.${hmac('session:' + body)}`;
}

function decodeSession(value: string | undefined): string | null {
  if (!value) return null;
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [mid, exp, sig] = parts as [string, string, string];
  if (!safeEqual(hmac(`session:${mid}.${exp}`), sig)) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  return mid;
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: MAX_AGE,
};

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const mid = decodeSession(jar.get(SESSION_COOKIE)?.value);
  if (!mid) return null;
  const membership = await db().get('memberships', mid);
  if (!membership) return null;
  const [person, org] = await Promise.all([
    db().get('people', membership.person_id),
    db().get('organisations', membership.org_id),
  ]);
  if (!person || !org || !person.active) return null;
  return { person, membership, org, role: membership.role };
}

export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/login');
  return s;
}

export const ADMIN_ROLES: Role[] = ['owner', 'admin'];
export const HIRING_ROLES: Role[] = ['owner', 'admin', 'recruiter', 'hiring_manager'];
export const JOB_EDIT_ROLES: Role[] = ['owner', 'admin', 'recruiter'];

export function can(session: Session, roles: Role[]): boolean {
  return roles.includes(session.role);
}

export async function requireRole(roles: Role[]): Promise<Session> {
  const s = await requireSession();
  if (!can(s, roles)) redirect('/app?denied=1');
  return s;
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  recruiter: 'Recruiter',
  hiring_manager: 'Hiring manager',
  employee: 'Employee',
};
