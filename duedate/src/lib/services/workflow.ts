/**
 * Filing workflow (spec §3.6): upcoming → in_progress → filed/late_filed → verified (locked).
 * Every change is permission-checked and written to the audit log.
 */
import 'server-only';
import { db, files } from '../data/db';
import { can, canFile, type Session } from '../auth';
import { compareDates, diffDays, fyLabel, isValidDate, nowTimestampIST, todayIST } from '../dates';
import type { Obligation, ObligationStatus } from '../data/types';
import { newId } from '../ids';
import { audit } from './audit';
import { emit } from './webhooks';

export class WorkflowError extends Error {}

export const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

type Actor = Pick<Session, 'user' | 'role' | 'org'>;

async function load(actor: Actor, id: string): Promise<Obligation> {
  const o = await db().get('obligations', id);
  if (!o || o.org_id !== actor.org.id) throw new WorkflowError('Obligation not found');
  return o;
}

async function save(actor: Actor, before: Obligation, patch: Partial<Obligation>, action: string) {
  const after = await db().update('obligations', before.id, { ...patch, updated_at: nowTimestampIST() });
  const pick = (o: Partial<Obligation>) => Object.fromEntries(Object.keys(patch).map((k) => [k, (o as Record<string, unknown>)[k]]));
  await audit({ orgId: actor.org.id, actorId: actor.user.id, actorLabel: actor.user.name, entityType: 'obligation', entityId: before.id, action, before: pick(before), after: pick(after) });
  return after;
}

const eventPayload = (o: Obligation) => ({
  id: o.id, rule_key: o.rule_key, period_label: o.period_label, due_date: o.due_date, status: o.status,
  filed_on: o.filed_on, reference_no: o.reference_no, delay_days: o.delay_days,
});

export async function startWork(actor: Actor, id: string) {
  const o = await load(actor, id);
  if (o.locked) throw new WorkflowError('This item is verified and locked.');
  if (!canFile(actor.role, actor.user.id, o.owner_id)) throw new WorkflowError('You can only work on items assigned to you.');
  if (o.status !== 'upcoming') throw new WorkflowError('Only upcoming items can be started.');
  return save(actor, o, { status: 'in_progress' }, 'obligation.started');
}

export interface FileInput {
  filed_on: string;
  reference_no: string;
  amount_paid: number | null;
  proofs: { name: string; type: string; bytes: Uint8Array }[];
}

/** Mark filed: needs date, reference, amount and at least one proof (PDF/image, ≤ 10 MB). */
export async function markFiled(actor: Actor, id: string, input: FileInput, opts: { requireProof?: boolean } = {}) {
  const o = await load(actor, id);
  if (o.locked) throw new WorkflowError('This item is verified and locked.');
  if (!canFile(actor.role, actor.user.id, o.owner_id)) throw new WorkflowError('You can only file items assigned to you.');
  if (!['upcoming', 'in_progress', 'filed', 'late_filed'].includes(o.status)) throw new WorkflowError(`Can’t file an item that is ${o.status}.`);
  if (!isValidDate(input.filed_on)) throw new WorkflowError('Enter the date you filed.');
  if (compareDates(input.filed_on, todayIST()) > 0) throw new WorkflowError('The filed date can’t be in the future.');
  const ref = input.reference_no.trim();
  if (ref.length < 3) throw new WorkflowError('Enter the challan, acknowledgement or TRRN number.');
  if (input.amount_paid !== null && (!Number.isFinite(input.amount_paid) || input.amount_paid < 0)) throw new WorkflowError('Amount paid must be zero or more.');
  const existingFiles = await db().list('obligation_files', { obligation_id: o.id });
  const requireProof = opts.requireProof ?? true;
  if (requireProof && input.proofs.length === 0 && existingFiles.length === 0) throw new WorkflowError('Attach at least one proof file (PDF or image).');
  for (const p of input.proofs) {
    if (p.bytes.byteLength > MAX_PROOF_BYTES) throw new WorkflowError(`${p.name} is over 10 MB.`);
    if (!ALLOWED_MIME.includes(p.type)) throw new WorkflowError(`${p.name}: only PDF or image files.`);
  }

  // Vault layout: entity → FY → category → period
  const rule = (await db().list('rules', { key: o.rule_key, version: o.rule_version }))[0];
  const fy = fyLabel(Number(o.period_start.slice(0, 4)) - (Number(o.period_start.slice(5, 7)) < 4 ? 1 : 0));
  for (const p of input.proofs) {
    const fid = newId();
    const safe = p.name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'proof';
    const storagePath = `${o.org_id}/${o.entity_id}/${fy}/${rule?.category ?? 'other'}/${o.period_label}/${fid}_${safe}`;
    await files().put(storagePath, p.bytes, p.type);
    await db().insert('obligation_files', {
      id: fid, org_id: o.org_id, obligation_id: o.id, storage_path: storagePath, file_name: p.name, mime: p.type,
      size: p.bytes.byteLength, uploaded_by: actor.user.id, created_at: nowTimestampIST(),
    });
    await audit({ orgId: o.org_id, actorId: actor.user.id, actorLabel: actor.user.name, entityType: 'obligation', entityId: o.id, action: 'proof.uploaded', after: { file_name: p.name, size: p.bytes.byteLength } });
  }

  const delay = Math.max(0, diffDays(o.due_date, input.filed_on));
  const status: ObligationStatus = delay > 0 ? 'late_filed' : 'filed';
  const after = await save(actor, o, {
    status, filed_on: input.filed_on, filed_by: actor.user.id, reference_no: ref, amount_paid: input.amount_paid, delay_days: delay,
  }, status === 'late_filed' ? 'obligation.late_filed' : 'obligation.filed');
  emit(o.org_id, 'obligation.filed', eventPayload(after));
  return after;
}

export async function verify(actor: Actor, id: string) {
  const o = await load(actor, id);
  if (!can(actor.role, 'verify')) throw new WorkflowError('Only reviewers, admins and CAs can verify.');
  if (!['filed', 'late_filed'].includes(o.status)) throw new WorkflowError('Only filed items can be verified.');
  if (o.filed_by === actor.user.id && actor.role !== 'owner') throw new WorkflowError('Someone other than the filer must verify.');
  const proofs = await db().list('obligation_files', { obligation_id: o.id });
  if (!proofs.length) throw new WorkflowError('Upload at least one proof file before verifying.');
  const after = await save(actor, o, { status: 'verified', verified_by: actor.user.id, verified_on: todayIST(), locked: true }, 'obligation.verified');
  emit(o.org_id, 'obligation.verified', eventPayload(after));
  return after;
}

export async function unlock(actor: Actor, id: string, reason: string) {
  const o = await load(actor, id);
  if (!can(actor.role, 'unlock')) throw new WorkflowError('Only an admin can unlock a verified item.');
  if (!o.locked) throw new WorkflowError('Not locked.');
  if (reason.trim().length < 5) throw new WorkflowError('Give a reason for unlocking.');
  return save(actor, o, {
    locked: false, status: (o.delay_days ?? 0) > 0 ? 'late_filed' : 'filed', verified_by: null, verified_on: null, status_reason: `Unlocked: ${reason.trim()}`,
  }, 'obligation.unlocked');
}

export async function setNotApplicable(actor: Actor, id: string, kind: 'not_applicable' | 'skipped', reason: string) {
  const o = await load(actor, id);
  if (o.locked) throw new WorkflowError('This item is verified and locked.');
  if (!can(actor.role, 'mark_na')) throw new WorkflowError('You can’t change this item’s applicability.');
  if (reason.trim().length < 3) throw new WorkflowError('Give a reason (for example “nil return”).');
  return save(actor, o, { status: kind, status_reason: reason.trim() }, `obligation.${kind}`);
}

export async function reopen(actor: Actor, id: string) {
  const o = await load(actor, id);
  if (!can(actor.role, 'mark_na')) throw new WorkflowError('You can’t reopen this item.');
  if (!['not_applicable', 'skipped'].includes(o.status)) throw new WorkflowError('Only skipped or not-applicable items can be reopened.');
  return save(actor, o, { status: 'upcoming', status_reason: null }, 'obligation.reopened');
}

export async function assign(actor: Actor, id: string, ownerId: string | null, reviewerId: string | null) {
  const o = await load(actor, id);
  if (!can(actor.role, 'assign')) throw new WorkflowError('Only admins can assign owners.');
  const members = await db().list('memberships', { org_id: actor.org.id });
  for (const uid of [ownerId, reviewerId]) if (uid && !members.some((m) => m.user_id === uid)) throw new WorkflowError('Unknown team member.');
  return save(actor, o, { owner_id: ownerId, reviewer_id: reviewerId }, 'obligation.assigned');
}

export async function comment(actor: Actor, id: string, body: string) {
  const o = await load(actor, id);
  if (!can(actor.role, 'comment')) throw new WorkflowError('Viewers can’t comment.');
  const text = body.trim();
  if (!text) throw new WorkflowError('Write something first.');
  await db().insert('obligation_comments', { id: newId(), org_id: o.org_id, obligation_id: o.id, user_id: actor.user.id, body: text.slice(0, 4000), created_at: nowTimestampIST() });
}
