'use server';
import { redirect } from 'next/navigation';
import { clearSession, setSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { DEMO_ORG_ID, DEMO_ROLES, DEMO_USERS } from '@/lib/data/seed';
import { nowTimestampIST } from '@/lib/dates';
import { newId } from '@/lib/ids';

export async function demoSignIn(formData: FormData) {
  const role = String(formData.get('role')) as keyof typeof DEMO_USERS;
  const user = DEMO_USERS[role];
  if (!user) redirect('/signin');
  const store = db();
  // Demo stores seeded by an older version may miss a person (e.g. the viewer): add them.
  if (!(await store.get('users', user.id))) {
    await store.insert('users', { ...user, created_at: nowTimestampIST() });
  }
  if (!(await store.list('memberships', { org_id: DEMO_ORG_ID, user_id: user.id })).length) {
    await store.insert('memberships', { id: newId(), org_id: DEMO_ORG_ID, user_id: user.id, role: DEMO_ROLES[role], created_at: nowTimestampIST() });
  }
  await setSession(user.id, DEMO_ORG_ID);
  redirect('/app');
}

/** Start a brand-new, empty demo company and go through onboarding. */
export async function startFreshCompany(formData: FormData) {
  const name = String(formData.get('name') ?? '').trim().slice(0, 80) || 'My Company';
  const you = String(formData.get('you') ?? '').trim().slice(0, 60) || 'You';
  const ts = nowTimestampIST();
  const userId = `u_${newId().slice(0, 8)}`, orgId = `org_${newId().slice(0, 8)}`;
  const store = db();
  await store.insert('users', { id: userId, name: you, email: `${userId}@demo.example`, title: 'Owner', created_at: ts });
  await store.insert('organisations', { id: orgId, name, plan: 'demo', created_at: ts });
  await store.insert('memberships', { id: newId(), org_id: orgId, user_id: userId, role: 'owner', created_at: ts });
  await store.insert('org_settings', { id: newId(), org_id: orgId, reminder_offsets: [7, 3, 1, 0], digest_enabled: true, created_at: ts });
  await setSession(userId, orgId);
  redirect('/app/setup?onboarding=1');
}

export async function signOut() {
  await clearSession();
  redirect('/signin');
}
