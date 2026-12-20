import { db } from '../db';
import { appUrl, webhookSignature } from '../security';
import type { Organisation, Source } from '../types';
import { isoDay } from '../domain/attribution';

export async function orgBySlug(slug: string): Promise<Organisation | null> {
  return db().find('organisations', { slug });
}

export function careersUrl(org: Pick<Organisation, 'slug' | 'custom_domain'>): string {
  const root = process.env.HIREWISE_ROOT_DOMAIN;
  if (org.custom_domain) return `https://${org.custom_domain}`;
  if (root) return `https://${org.slug}.${root}`;
  return `${appUrl()}/c/${org.slug}`;
}

export async function audit(orgId: string, actor: string, action: string, target: string | null, meta: Record<string, unknown> = {}) {
  await db().insert('audit_log', { org_id: orgId, actor, action, target, meta });
}

/** Sends with Resend when RESEND_API_KEY is set; otherwise stores in the demo outbox. Never throws. */
export async function sendEmail(orgId: string, to: string, subject: string, body: string) {
  try {
    await db().insert('outbox_emails', { org_id: orgId, to_email: to, subject, body });
    const key = process.env.RESEND_API_KEY;
    if (!key) return;
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.EMAIL_FROM || 'Hirewise <no-reply@hirewise.app>', to, subject, text: body }),
    });
  } catch (err) {
    console.error('[email] failed', err);
  }
}

/** Daily rollup of views and apply starts. No personal data, no cookies. */
export async function trackPageView(orgId: string, jobId: string | null, source: Source, kind: 'view' | 'apply_start') {
  try {
    const day = isoDay(new Date());
    const existing = await db().find('page_views', { org_id: orgId, job_id: jobId, source, day });
    if (existing) {
      await db().update('page_views', existing.id, {
        views: existing.views + (kind === 'view' ? 1 : 0),
        apply_starts: existing.apply_starts + (kind === 'apply_start' ? 1 : 0),
      });
    } else {
      await db().insert('page_views', {
        org_id: orgId,
        job_id: jobId,
        source,
        day,
        views: kind === 'view' ? 1 : 0,
        apply_starts: kind === 'apply_start' ? 1 : 0,
      });
    }
  } catch (err) {
    console.error('[analytics] failed', err);
  }
}

export const WEBHOOK_EVENTS = ['applicant.created', 'referral.created', 'referral.bonus_due', 'job.closed'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

/** Fire-and-forget delivery with 3 retries (1s, 4s, 16s). Every attempt is logged. */
export async function emitWebhook(orgId: string, event: WebhookEvent, data: unknown) {
  const endpoints = (await db().list('webhook_endpoints', { org_id: orgId, active: true })).filter((e) =>
    e.events.includes(event),
  );
  for (const ep of endpoints) {
    const payload = { id: crypto.randomUUID(), event, created_at: new Date().toISOString(), data };
    const delivery = await db().insert('webhook_deliveries', {
      org_id: orgId,
      endpoint_id: ep.id,
      event,
      payload,
      status: 'pending',
      attempts: 0,
      response_code: null,
      last_error: null,
      delivered_at: null,
    });
    void deliver(ep.url, ep.secret, delivery.id, JSON.stringify(payload));
  }
}

async function deliver(url: string, secret: string, deliveryId: string, body: string) {
  const delays = [0, 1000, 4000, 16000];
  for (let attempt = 0; attempt < delays.length; attempt++) {
    if (delays[attempt]) await new Promise((r) => setTimeout(r, delays[attempt]));
    try {
      const res = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Hirewise-Webhooks/1',
          'X-Hirewise-Signature': webhookSignature(secret, body),
          'X-Hirewise-Delivery': deliveryId,
        },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      await db().update('webhook_deliveries', deliveryId, {
        attempts: attempt + 1,
        response_code: res.status,
        status: res.ok ? 'success' : attempt === delays.length - 1 ? 'failed' : 'pending',
        delivered_at: res.ok ? new Date().toISOString() : null,
        last_error: res.ok ? null : `HTTP ${res.status}`,
      });
      if (res.ok) return;
    } catch (err) {
      await db().update('webhook_deliveries', deliveryId, {
        attempts: attempt + 1,
        status: attempt === delays.length - 1 ? 'failed' : 'pending',
        last_error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
