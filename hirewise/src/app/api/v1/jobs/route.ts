import { NextResponse } from 'next/server';
import { authenticate, handle } from '@/lib/api';
import { db } from '@/lib/db';
import { careersUrl } from '@/lib/services/core';
import { publicJob } from '@/lib/services/jobs';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req) => {
  const { org } = await authenticate(req);
  const url = new URL(req.url);
  const statuses = url.searchParams.get('status')?.split(',').map((s) => s.trim()).filter(Boolean);
  let jobs = await db().list('jobs', { org_id: org.id }, { orderBy: 'created_at', desc: true });
  if (statuses?.length) jobs = jobs.filter((j) => statuses.includes(j.status));
  const base = careersUrl(org);
  return NextResponse.json({ data: jobs.map((j) => publicJob(j, base)), total: jobs.length });
});
