import { NextResponse } from 'next/server';
import { authenticate, handle } from '@/lib/api';
import { db } from '@/lib/db';
import { publicReferral } from '@/lib/services/referrals';

export const dynamic = 'force-dynamic';

/** GET /api/v1/referrals?status=hired,bonus_pending */
export const GET = handle(async (req) => {
  const { org } = await authenticate(req);
  const statuses = new URL(req.url).searchParams.get('status')?.split(',').map((s) => s.trim()).filter(Boolean);
  const [referrals, people] = await Promise.all([
    db().list('referrals', { org_id: org.id }, { orderBy: 'created_at', desc: true }),
    db().list('people'),
  ]);
  const rows = statuses?.length ? referrals.filter((r) => statuses.includes(r.status)) : referrals;
  return NextResponse.json({
    data: rows.map((r) => {
      const p = people.find((x) => x.id === r.referrer_id);
      return { ...publicReferral(r), referrer: p ? { id: p.id, name: p.name, email: p.email } : null };
    }),
    total: rows.length,
  });
});
