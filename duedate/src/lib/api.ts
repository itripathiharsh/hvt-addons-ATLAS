/** Helpers for the public REST API (/api/v1). */
import 'server-only';
import { NextResponse } from 'next/server';
import { authenticateKey } from './services/apikeys';
import type { ApiKey } from './data/types';
import type { ObligationView } from './services/repo';

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function withKey(req: Request, fn: (key: ApiKey) => Promise<Response>): Promise<Response> {
  const key = await authenticateKey(req.headers.get('authorization'));
  if (!key) return apiError(401, 'unauthorized', 'Send Authorization: Bearer dd_live_… with a valid, unrevoked key.');
  try {
    return await fn(key);
  } catch (e) {
    console.error('[api]', e);
    return apiError(500, 'internal', 'Something went wrong.');
  }
}

export function baseUrl(req: Request): string {
  return process.env.DUEDATE_BASE_URL?.replace(/\/$/, '') || new URL(req.url).origin;
}

export function obligationJson(o: ObligationView, base: string) {
  return {
    id: o.id,
    title: o.title,
    rule_key: o.rule_key,
    category: o.rule.category,
    state_code: o.rule.state_code,
    entity_id: o.entity_id,
    period_label: o.period_label,
    due_date: o.due_date,
    original_due_date: o.original_due_date,
    status: o.display === 'due_soon' ? 'upcoming' : o.display,
    filed_on: o.filed_on,
    reference_no: o.reference_no,
    owner: o.owner ? { name: o.owner.name, email: o.owner.email } : null,
    rule_verified_on: o.rule.verified_on,
    url: `${base}/app/obligations/${o.id}`,
  };
}
