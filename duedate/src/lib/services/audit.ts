import 'server-only';
import { db } from '../data/db';
import { nowTimestampIST } from '../dates';
import { newId } from '../ids';

/** Append-only audit log (spec §3.15). There is no update or delete path for these rows. */
export async function audit(entry: {
  orgId: string; actorId: string | null; actorLabel: string; entityType: string; entityId: string; action: string;
  before?: unknown; after?: unknown;
}) {
  await db().insert('audit_log', {
    id: newId(), org_id: entry.orgId, actor_id: entry.actorId, actor_label: entry.actorLabel, entity_type: entry.entityType,
    entity_id: entry.entityId, action: entry.action, before: entry.before ?? null, after: entry.after ?? null, created_at: nowTimestampIST(),
  });
}
