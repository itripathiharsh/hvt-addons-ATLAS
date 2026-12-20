import { NextResponse } from 'next/server';
import { ApiError, authenticate, handle } from '@/lib/api';
import { db } from '@/lib/db';
import { publicApplicant } from '@/lib/services/applications';

export const dynamic = 'force-dynamic';

/** GET /api/v1/applicants?since=2026-12-01&job_ref=…&status=received,in_review&limit=100 */
export const GET = handle(async (req) => {
  const { org } = await authenticate(req);
  const p = new URL(req.url).searchParams;
  const since = p.get('since');
  if (since && Number.isNaN(Date.parse(since))) throw new ApiError('BAD_SINCE', 'since must be an ISO date', 400);
  const rawLimit = Number(p.get('limit') ?? 100);
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) && rawLimit > 0 ? Math.floor(rawLimit) : 100, 1), 500);
  const statuses = p.get('status')?.split(',').map((s) => s.trim()).filter(Boolean);
  const jobs = await db().list('jobs', { org_id: org.id });
  let applicants = await db().list('applicants', { org_id: org.id }, { orderBy: 'created_at', desc: true });
  if (since) applicants = applicants.filter((a) => a.created_at >= new Date(since).toISOString());
  const jobRef = p.get('job_ref');
  if (jobRef) {
    const job = jobs.find((j) => j.external_ref === jobRef || j.id === jobRef);
    applicants = job ? applicants.filter((a) => a.job_id === job.id) : [];
  }
  if (statuses?.length) applicants = applicants.filter((a) => statuses.includes(a.status));
  const total = applicants.length;
  return NextResponse.json({
    data: applicants.slice(0, limit).map((a) => publicApplicant(a, jobs.find((j) => j.id === a.job_id))),
    total,
  });
});
