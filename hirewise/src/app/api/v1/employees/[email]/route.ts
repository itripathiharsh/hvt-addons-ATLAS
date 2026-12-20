import { NextResponse } from 'next/server';
import { ApiError, authenticate, handle, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { audit } from '@/lib/services/core';
import { referralLinkFor, referralUrl } from '@/lib/services/referrals';

export const dynamic = 'force-dynamic';

/** Atlas syncs employees so every Atlas user gets referral links: { name, department, level, active } */
export const PUT = handle(async (req, ctx) => {
  const { org } = await authenticate(req);
  const email = decodeURIComponent((await ctx.params).email!).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('BAD_EMAIL', 'Path must be a valid email', 400);
  const body = await readJson<{ name?: string; department?: string | null; level?: string | null; active?: boolean }>(req);

  let person = await db().find('people', { email });
  const created = !person;
  if (!person) {
    if (!body.name?.trim()) throw new ApiError('INVALID', 'name is required for a new employee', 422);
    person = await db().insert('people', {
      email,
      name: body.name.trim(),
      department: body.department ?? null,
      level: body.level ?? null,
      active: body.active ?? true,
      auth_user_id: null,
    });
  } else if (await db().find('memberships', { org_id: org.id, person_id: person.id })) {
    // People are shared across organisations: only a member of this organisation can be edited
    // through this organisation's key, so one tenant can never rename or deactivate another's staff.
    person = (await db().update('people', person.id, {
      ...(body.name !== undefined && { name: body.name.trim() }),
      ...(body.department !== undefined && { department: body.department }),
      ...(body.level !== undefined && { level: body.level }),
      ...(body.active !== undefined && { active: body.active }),
    }))!;
  }
  let membership = await db().find('memberships', { org_id: org.id, person_id: person.id });
  if (!membership) {
    // Synced people join as employees; existing roles (admin, recruiter…) are never downgraded.
    membership = await db().insert('memberships', { org_id: org.id, person_id: person.id, role: 'employee' });
  }
  const link = await referralLinkFor(org, person);
  await audit(org.id, 'api', created ? 'employee.created' : 'employee.updated', person.id, { email, active: person.active });
  return NextResponse.json(
    {
      data: {
        id: person.id,
        email: person.email,
        name: person.name,
        department: person.department,
        level: person.level,
        active: person.active,
        role: membership.role,
        referral_code: link.code,
        referral_url: referralUrl(org, link.code),
      },
      created,
    },
    { status: created ? 201 : 200 },
  );
});
