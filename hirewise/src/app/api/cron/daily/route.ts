import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { isBonusDue } from '@/lib/domain/bonus';
import { isoDay } from '@/lib/domain/attribution';
import { isJobExpired } from '@/lib/format';
import { deleteApplicant } from '@/lib/services/applications';
import { audit, emitWebhook } from '@/lib/services/core';
import { publicReferral } from '@/lib/services/referrals';

export const dynamic = 'force-dynamic';

/**
 * Daily job (Vercel cron or any scheduler): Authorization: Bearer $CRON_SECRET.
 * 1. Delete applicants past retain_until (DPDP) and log it.
 * 2. Expire referrals whose window passed without an application.
 * 3. Emit referral.bonus_due for bonuses that passed probation.
 * 4. Close jobs past valid_through.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  if (secret ? auth !== `Bearer ${secret}` : process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: { code: 'UNAUTHORIZED', message: 'Bad cron secret' } }, { status: 401 });
  }
  const now = new Date();
  const today = isoDay(now);
  const result = { deleted_applicants: 0, expired_referrals: 0, bonus_due: 0, closed_jobs: 0 };

  for (const a of await db().list('applicants')) {
    if (a.retain_until < today) {
      await deleteApplicant(a, 'cron', 'retention period ended');
      result.deleted_applicants++;
    }
  }
  for (const r of await db().list('referrals')) {
    if (r.status === 'submitted' && !r.applicant_id && r.credited_until < today) {
      await db().update('referrals', r.id, { status: 'expired' });
      result.expired_referrals++;
    }
    if (isBonusDue(r, now) && !r.bonus_due_notified_at) {
      await db().update('referrals', r.id, { bonus_due_notified_at: now.toISOString() });
      await emitWebhook(r.org_id, 'referral.bonus_due', publicReferral(r));
      await audit(r.org_id, 'cron', 'referral.bonus_due', r.id, { amount: r.bonus_amount });
      result.bonus_due++;
    }
  }
  for (const j of await db().list('jobs', { status: 'published' })) {
    if (isJobExpired(j.valid_through, now)) {
      await db().update('jobs', j.id, { status: 'closed' });
      await emitWebhook(j.org_id, 'job.closed', { id: j.id, external_ref: j.external_ref });
      result.closed_jobs++;
    }
  }
  return NextResponse.json({ data: result, ran_at: now.toISOString() });
}
