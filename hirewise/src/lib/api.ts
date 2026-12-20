import { NextResponse } from 'next/server';
import { db } from './db';
import { sha256 } from './security';
import { rateLimit } from './domain/applications';
import type { ApiKey, Organisation } from './types';

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function apiError(code: string, message: string, status = 400) {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Authorization: Bearer hw_live_… → the key's organisation. Keys are compared by SHA-256 hash. */
export async function authenticate(req: Request): Promise<{ org: Organisation; key: ApiKey }> {
  const header = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(hw_live_[A-Za-z0-9]{32})$/.exec(header.trim());
  if (!m) throw new ApiError('UNAUTHORIZED', 'Send Authorization: Bearer hw_live_…', 401);
  const key = await db().find('api_keys', { key_hash: sha256(m[1]!) });
  if (!key || key.revoked_at) throw new ApiError('UNAUTHORIZED', 'This API key is not valid or was revoked', 401);
  const limit = rateLimit(`api:${key.id}`, { limit: 600, windowMs: 60_000 });
  if (!limit.ok) throw new ApiError('RATE_LIMITED', 'Too many requests; slow down', 429);
  const org = await db().get('organisations', key.org_id);
  if (!org) throw new ApiError('UNAUTHORIZED', 'Organisation not found', 401);
  // Touch last_used_at at most once a minute.
  if (!key.last_used_at || Date.now() - Date.parse(key.last_used_at) > 60_000) {
    await db().update('api_keys', key.id, { last_used_at: new Date().toISOString() });
  }
  return { org, key };
}

export function handle(fn: (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) return apiError(err.code, err.message, err.status);
      console.error('[api]', err);
      return apiError('INTERNAL', 'Something went wrong on our side', 500);
    }
  };
}

export async function readJson<T>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new ApiError('BAD_JSON', 'Body must be valid JSON', 400);
  }
}
