import { NextResponse } from 'next/server';
import { ApiError, authenticate, handle, readJson } from '@/lib/api';
import { db } from '@/lib/db';
import { careersUrl } from '@/lib/services/core';
import { publicJob, upsertJobFromAtlas, type AtlasJobInput } from '@/lib/services/jobs';

export const dynamic = 'force-dynamic';

export const GET = handle(async (req, ctx) => {
  const { org } = await authenticate(req);
  const { external_ref } = await ctx.params;
  const job = await db().find('jobs', { org_id: org.id, external_ref: decodeURIComponent(external_ref!) });
  if (!job) throw new ApiError('NOT_FOUND', 'No job with that external_ref', 404);
  return NextResponse.json({ data: publicJob(job, careersUrl(org)) });
});

/** Atlas upserts a job by its job_openings.id. */
export const PUT = handle(async (req, ctx) => {
  const { org } = await authenticate(req);
  const { external_ref } = await ctx.params;
  const ref = decodeURIComponent(external_ref!).trim();
  if (!ref || ref.length > 120) throw new ApiError('BAD_REF', 'external_ref must be 1–120 characters', 400);
  const body = await readJson<AtlasJobInput>(req);
  const result = await upsertJobFromAtlas(org, ref, body);
  if ('error' in result) throw new ApiError('INVALID', result.error, 422);
  return NextResponse.json({ data: publicJob(result.job, careersUrl(org)), created: result.created }, { status: result.created ? 201 : 200 });
});
