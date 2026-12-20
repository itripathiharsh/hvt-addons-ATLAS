import { NextResponse } from 'next/server';
import { ApiError, authenticate, handle, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { isRealCalendarDate } from '@/lib/format';
import { markBonusPaid, publicReferral } from '@/lib/services/referrals';

export const dynamic = 'force-dynamic';

/** Atlas payroll marks a bonus as paid: { status: 'bonus_paid', paid_on: '2026-12-31' } */
export const PATCH = handle(async (req, ctx) => {
  const { org } = await authenticate(req);
  const { id } = await ctx.params;
  const r = await db().get('referrals', id!);
  if (!r || r.org_id !== org.id) throw new ApiError('NOT_FOUND', 'No referral with that id', 404);
  const body = await readJson<{ status?: string; paid_on?: string }>(req);
  if (body.status !== 'bonus_paid') throw new ApiError('BAD_STATUS', "Only { status: 'bonus_paid' } can be set through the API", 422);
  if (r.status !== 'bonus_pending' && r.status !== 'bonus_paid') {
    throw new ApiError('NOT_PAYABLE', `This referral is ${r.status}; only bonus_pending referrals can be paid`, 409);
  }
  const paidOn = body.paid_on && isRealCalendarDate(body.paid_on) ? body.paid_on : new Date().toISOString().slice(0, 10);
  const updated = await markBonusPaid(r.id, org.id, paidOn, 'api');
  return NextResponse.json({ data: publicReferral(updated!) });
});
