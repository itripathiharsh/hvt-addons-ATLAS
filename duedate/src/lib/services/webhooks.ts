/**
 * Webhooks (spec §8): POST JSON to the customer's URL with
 * `X-Duedate-Signature: sha256=<HMAC-SHA256 of the raw body, keyed by the endpoint secret>`.
 * Up to 3 attempts with backoff. Deliveries are recorded.
 */
import 'server-only';
import { createHmac, randomBytes } from 'node:crypto';
import { db } from '../data/db';
import { nowTimestampIST } from '../dates';
import { newId } from '../ids';

export const WEBHOOK_EVENTS = [
  'obligation.due_soon', 'obligation.overdue', 'obligation.filed', 'obligation.verified', 'obligation.extended', 'applicability.changed',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const newWebhookSecret = () => `whsec_${randomBytes(24).toString('base64url')}`;

export function signBody(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

const BACKOFF_MS = [0, 1_000, 4_000];

/** Fire-and-forget: never blocks or fails the user's action. */
export function emit(orgId: string, event: WebhookEvent, data: unknown) {
  void deliverAll(orgId, event, data).catch((e) => console.error('[webhooks]', e));
}

export async function deliverAll(orgId: string, event: WebhookEvent, data: unknown) {
  const endpoints = (await db().list('webhook_endpoints', { org_id: orgId, active: true })).filter((e) => e.events.includes(event));
  await Promise.all(endpoints.map((ep) => deliver(ep.id, ep.url, ep.secret, orgId, event, data)));
}

export function isAllowedWebhookUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const h = u.hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!h) return false;
    const localDev = process.env.NODE_ENV !== 'production' && !(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
    if (localDev && (h === 'localhost' || h === '127.0.0.1')) return true;
    if (u.protocol !== 'https:') return false;
    if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return false;
    if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return false;
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function deliver(endpointId: string, url: string, secret: string, orgId: string, event: string, data: unknown) {
  if (!isAllowedWebhookUrl(url)) return;
  const payload = { id: newId(), event, created_at: nowTimestampIST(), org_id: orgId, data };
  const body = JSON.stringify(payload);
  for (let attempt = 1; attempt <= BACKOFF_MS.length; attempt++) {
    if (BACKOFF_MS[attempt - 1]) await new Promise((r) => setTimeout(r, BACKOFF_MS[attempt - 1]));
    let status: number | null = null, error: string | null = null;
    try {
      const res = await fetch(url, {
        method: 'POST', redirect: 'manual', body, signal: AbortSignal.timeout(8_000),
        headers: { 'content-type': 'application/json', 'x-duedate-event': event, 'x-duedate-signature': signBody(body, secret) },
      });
      status = res.status;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    }
    const ok = status !== null && status >= 200 && status < 300;
    await db().insert('webhook_deliveries', {
      id: newId(), org_id: orgId, endpoint_id: endpointId, event, payload, status_code: status, attempt, error,
      delivered_at: ok ? nowTimestampIST() : null, created_at: nowTimestampIST(),
    });
    if (ok) return;
  }
}
