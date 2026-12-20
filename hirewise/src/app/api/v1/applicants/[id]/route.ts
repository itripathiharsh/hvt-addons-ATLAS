import { NextResponse } from 'next/server';
import { ApiError, authenticate, handle, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { fromAtlasStage } from '@/lib/domain/applications';
import { publicApplicant, setApplicantStatus } from '@/lib/services/applications';

export const dynamic = 'force-dynamic';

async function load(orgId: string, id: string) {
  const a = (await db().get('applicants', id)) ?? (await db().find('applicants', { org_id: orgId, external_ref: id }));
  if (!a || a.org_id !== orgId) throw new ApiError('NOT_FOUND', 'No applicant with that id', 404);
  return a;
}

export const GET = handle(async (req, ctx) => {
  const { org } = await authenticate(req);
  const a = await load(org.id, (await ctx.params).id!);
  return NextResponse.json({ data: publicApplicant(a, await db().get('jobs', a.job_id)) });
});

/** Atlas pushes the candidate's stage back: { status: 'hired' | 'screening' | …, external_ref } */
export const PATCH = handle(async (req, ctx) => {
  const { org } = await authenticate(req);
  const a = await load(org.id, (await ctx.params).id!);
  const body = await readJson<{ status?: string; stage?: string; external_ref?: string | null }>(req);
  const raw = body.status ?? body.stage;
  const status = raw ? fromAtlasStage(raw) : null;
  if (raw && !status) {
    throw new ApiError('BAD_STATUS', 'status must be one of received, in_review, shortlisted, rejected, hired, withdrawn (or an Atlas stage: applied, screening, technical, offer, hired, rejected)', 422);
  }
  let updated = a;
  if (status && status !== a.status) {
    updated = (await setApplicantStatus(a, status, 'api', { external_ref: body.external_ref }))!;
  } else if (body.external_ref !== undefined) {
    updated = (await db().update('applicants', a.id, { external_ref: body.external_ref }))!;
  }
  const referral = updated.referral_id ? await db().get('referrals', updated.referral_id) : null;
  return NextResponse.json({
    data: publicApplicant(updated, await db().get('jobs', a.job_id)),
    referral: referral ? { id: referral.id, status: referral.status, bonus_payable_on: referral.bonus_payable_on } : null,
  });
});
