import { NextResponse } from 'next/server';
import { authenticate, handle } from '@/lib/api';
import { db } from '@/lib/db';
import { careersUrl } from '@/lib/services/core';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req) => {
  const { org, key } = await authenticate(req);
  const [jobs, applicants, referrals] = await Promise.all([
    db().list('jobs', { org_id: org.id, status: 'published' }),
    db().list('applicants', { org_id: org.id }),
    db().list('referrals', { org_id: org.id }),
  ]);
  return NextResponse.json({
    data: {
      product: 'hirewise',
      api_version: 'v1',
      organisation: { id: org.id, name: org.name, slug: org.slug, careers_url: careersUrl(org) },
      key: { id: key.id, name: key.name, prefix: key.prefix, created_at: key.created_at },
      counts: { published_jobs: jobs.length, applicants: applicants.length, referrals: referrals.length },
    },
  });
});
