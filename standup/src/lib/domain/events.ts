import type { DB } from "../types";
import { uid } from "../crypto";

export type EventName = "checkin.submitted" | "blocker.opened" | "blocker.resolved" | "summary.ready";
export const EVENT_NAMES: EventName[] = ["checkin.submitted", "blocker.opened", "blocker.resolved", "summary.ready"];

/** Queues a webhook delivery for every active endpoint subscribed to this event. Sending happens after the write commits. */
export function emit(db: DB, orgId: string, event: EventName, data: Record<string, unknown>, now: Date) {
  for (const ep of db.webhook_endpoints) {
    if (ep.org_id !== orgId || !ep.active || !ep.events.includes(event)) continue;
    db.webhook_deliveries.push({
      id: uid(),
      endpoint_id: ep.id,
      event,
      payload: { id: uid(), event, created_at: now.toISOString(), data },
      status: "pending",
      response_code: null,
      attempts: 0,
      created_at: now.toISOString(),
    });
  }
}

export function audit(db: DB, orgId: string, actor: string, action: string, detail: string, now: Date) {
  db.audit_log.push({ id: uid(), org_id: orgId, actor, action, detail, at: now.toISOString() });
  if (db.audit_log.length > 500) db.audit_log.splice(0, db.audit_log.length - 500);
}
