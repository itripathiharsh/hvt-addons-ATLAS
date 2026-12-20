'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { can, requireSession, setSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { isValidDate, nowTimestampIST, todayIST } from '@/lib/dates';
import type { EntityType } from '@/lib/data/types';
import { newId } from '@/lib/ids';
import { audit } from '@/lib/services/audit';
import { createApiKey } from '@/lib/services/apikeys';
import { generateForOrg, updateFacts } from '@/lib/services/org';
import { newWebhookSecret, WEBHOOK_EVENTS } from '@/lib/services/webhooks';
import * as wf from '@/lib/services/workflow';
import { randomBytes } from 'node:crypto';

export type ActionState = { ok?: string; error?: string; key?: string; secret?: string } | null;

async function run(fn: () => Promise<string | void>, paths: string[] = []): Promise<ActionState> {
  try {
    const ok = await fn();
    for (const p of paths) revalidatePath(p);
    revalidatePath('/app', 'layout');
    return { ok: ok || 'Saved.' };
  } catch (e) {
    if (e instanceof wf.WorkflowError) return { error: e.message };
    if (e && typeof e === 'object' && 'digest' in e) throw e; // let redirects through
    console.error(e);
    return { error: 'Something went wrong. Try again.' };
  }
}

// ---------------------------------------------------------------------------
// Obligation workflow
// ---------------------------------------------------------------------------
export async function fileObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => {
    const proofs = await Promise.all(fd.getAll('proof').filter((f): f is File => f instanceof File && f.size > 0)
      .map(async (f) => ({ name: f.name, type: f.type, bytes: new Uint8Array(await f.arrayBuffer()) })));
    const amountRaw = String(fd.get('amount_paid') ?? '').replace(/[,₹\s]/g, '');
    const o = await wf.markFiled(s, id, {
      filed_on: String(fd.get('filed_on') ?? ''), reference_no: String(fd.get('reference_no') ?? ''),
      amount_paid: amountRaw === '' ? null : Number(amountRaw), proofs,
    });
    return o.status === 'late_filed' ? `Marked filed — ${o.delay_days} day${o.delay_days === 1 ? '' : 's'} after the due date.` : 'Marked filed. A reviewer can verify it now.';
  }, [`/app/obligations/${id}`]);
}

export async function verifyObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => { await wf.verify(s, id); return 'Verified and locked.'; }, [`/app/obligations/${id}`]);
}

export async function unlockObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => { await wf.unlock(s, id, String(fd.get('reason') ?? '')); return 'Unlocked. The change is in the history.'; }, [`/app/obligations/${id}`]);
}

export async function startObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => { await wf.startWork(s, id); return 'Marked in progress.'; }, [`/app/obligations/${id}`]);
}

export async function skipObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  const kind = fd.get('kind') === 'skipped' ? 'skipped' : 'not_applicable';
  return run(async () => { await wf.setNotApplicable(s, id, kind, String(fd.get('reason') ?? '')); return kind === 'skipped' ? 'Skipped.' : 'Marked not applicable.'; }, [`/app/obligations/${id}`]);
}

export async function reopenObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => { await wf.reopen(s, id); return 'Reopened.'; }, [`/app/obligations/${id}`]);
}

export async function assignObligation(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => {
    await wf.assign(s, id, String(fd.get('owner_id') || '') || null, String(fd.get('reviewer_id') || '') || null);
    return 'Assignment saved.';
  }, [`/app/obligations/${id}`]);
}

export async function addComment(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  const id = String(fd.get('id'));
  return run(async () => { await wf.comment(s, id, String(fd.get('body') ?? '')); return 'Comment added.'; }, [`/app/obligations/${id}`]);
}

// ---------------------------------------------------------------------------
// Setup / applicability wizard
// ---------------------------------------------------------------------------
export async function saveSetup(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'settings')) return { error: 'Only owners and admins can change company setup.' };
  return run(async () => {
    const store = db();
    const ts = nowTimestampIST();
    let [entity] = await store.list('entities', { org_id: s.org.id });
    const legal = String(fd.get('legal_name') ?? '').trim();
    const type = (String(fd.get('type') ?? 'pvt_ltd') as EntityType);
    const tan = String(fd.get('tan') ?? '').trim().toUpperCase() || null;
    const base = {
      legal_name: legal || s.org.name, type,
      pan: String(fd.get('pan') ?? '').trim().toUpperCase() || null, tan,
      gstin: String(fd.get('gstin') ?? '').split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean),
      pf_code: String(fd.get('pf_code') ?? '').trim() || null, esi_code: String(fd.get('esi_code') ?? '').trim() || null,
      cin: String(fd.get('cin') ?? '').trim() || null,
    };
    if (!entity) {
      entity = { id: newId(), org_id: s.org.id, created_at: ts, ...base };
      await store.insert('entities', entity);
    } else {
      entity = await store.update('entities', entity.id, base);
    }
    // States: headcount + ESI-eligible per state, plus an office city.
    const by_state: Record<string, { total: number; esi_eligible: number }> = {};
    for (const [k, v] of fd.entries()) {
      const m = /^hc_([A-Z]{2})$/.exec(k);
      if (!m) continue;
      const n = Math.max(0, Math.floor(Number(v) || 0));
      if (n > 0) by_state[m[1]] = { total: n, esi_eligible: Math.max(0, Math.floor(Number(fd.get(`esi_${m[1]}`)) || 0)) };
    }
    if (!Object.keys(by_state).length) throw new wf.WorkflowError('Add the number of staff in at least one state.');
    const locs = await store.list('locations', { org_id: s.org.id, entity_id: entity.id });
    const regState = String(fd.get('registered_state') ?? '') || Object.keys(by_state)[0];
    for (const st of Object.keys(by_state)) {
      if (!locs.some((l) => l.state_code === st)) {
        await store.insert('locations', { id: newId(), org_id: s.org.id, entity_id: entity.id, state_code: st, city: String(fd.get(`city_${st}`) ?? '').trim() || '—', is_registered_office: st === regState });
      }
    }
    const yes = (k: string) => fd.get(k) === 'yes';
    const res = await updateFacts(s.org.id, entity, {
      as_of: todayIST(), by_state, source: 'manual',
      answers: {
        has_tan: Boolean(tan) || yes('has_tan'), deducts_tds_salary: yes('deducts_tds_salary'), deducts_tds_non_salary: yes('deducts_tds_non_salary'),
        expects_tax_liability: yes('expects_tax_liability'), gst_registered: base.gstin.length > 0 || yes('gst_registered'),
        pf_registered: Boolean(base.pf_code) || yes('pf_registered'), bonus_act_covered: yes('bonus_act_covered'),
      },
    }, { id: s.user.id, label: s.user.name });
    if (fd.get('onboarding') === '1') redirect('/app/setup/result?onboarding=1');
    return res.applicability_changed
      ? `Saved. Applicability changed: ${[...res.added.map((k) => `+${k}`), ...res.removed.map((k) => `−${k}`)].join(', ')}.`
      : 'Saved. Nothing changed in what applies.';
  }, ['/app/setup']);
}

export async function toggleRule(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'rules_toggle')) return { error: 'Only owners and admins can switch rules on or off.' };
  return run(async () => {
    const ruleKey = String(fd.get('rule_key'));
    const mode = String(fd.get('mode')); // 'auto' | 'on' | 'off'
    const reason = String(fd.get('reason') ?? '').trim() || null;
    if (mode !== 'auto' && !reason) throw new wf.WorkflowError('Give a reason for the override (for example “exempted establishment”).');
    const enabled = mode === 'auto' ? null : mode === 'on';
    const store = db();
    const [row] = await store.list('org_rule_settings', { org_id: s.org.id, rule_key: ruleKey });
    if (row) await store.update('org_rule_settings', row.id, { enabled, reason });
    else await store.insert('org_rule_settings', { id: newId(), org_id: s.org.id, rule_key: ruleKey, enabled, reason, default_owner_id: null, default_reviewer_id: null });
    await audit({ orgId: s.org.id, actorId: s.user.id, actorLabel: s.user.name, entityType: 'rule_setting', entityId: ruleKey, action: 'rule.override', before: row ? { enabled: row.enabled, reason: row.reason } : null, after: { enabled, reason } });
    await generateForOrg(s.org.id);
    return 'Rule setting saved.';
  }, ['/app/setup/result', '/app/settings/rules']);
}

export async function saveDefaultOwners(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'assign')) return { error: 'Only owners and admins can set default owners.' };
  return run(async () => {
    const store = db();
    const settings = await store.list('org_rule_settings', { org_id: s.org.id });
    const applyOpen = fd.get('apply_open') === 'on';
    const obs = applyOpen ? await store.list('obligations', { org_id: s.org.id }) : [];
    for (const [k, v] of fd.entries()) {
      const m = /^owner_(.+)$/.exec(k);
      if (!m) continue;
      const ruleKey = m[1];
      const owner = String(v) || null, reviewer = String(fd.get(`reviewer_${ruleKey}`) ?? '') || null;
      const row = settings.find((x) => x.rule_key === ruleKey);
      if (row) {
        if (row.default_owner_id === owner && row.default_reviewer_id === reviewer) continue;
        await store.update('org_rule_settings', row.id, { default_owner_id: owner, default_reviewer_id: reviewer });
      } else {
        await store.insert('org_rule_settings', { id: newId(), org_id: s.org.id, rule_key: ruleKey, enabled: null, reason: null, default_owner_id: owner, default_reviewer_id: reviewer });
      }
      for (const o of obs) {
        if (o.rule_key === ruleKey && ['upcoming', 'in_progress'].includes(o.status)) await store.update('obligations', o.id, { owner_id: owner, reviewer_id: reviewer });
      }
    }
    await audit({ orgId: s.org.id, actorId: s.user.id, actorLabel: s.user.name, entityType: 'org', entityId: s.org.id, action: 'default_owners.updated' });
    return applyOpen ? 'Default owners saved and applied to open items.' : 'Default owners saved for new items.';
  }, ['/app/settings/rules']);
}

// ---------------------------------------------------------------------------
// Team, reminders, keys, webhooks, iCal
// ---------------------------------------------------------------------------
export async function saveReminders(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'settings')) return { error: 'Only owners and admins can change reminders.' };
  return run(async () => {
    const offsets = [7, 3, 1, 0].filter((n) => fd.get(`t${n}`) === 'on');
    const store = db();
    const [row] = await store.list('org_settings', { org_id: s.org.id });
    if (row) await store.update('org_settings', row.id, { reminder_offsets: offsets, digest_enabled: fd.get('digest') === 'on' });
    else await store.insert('org_settings', { id: newId(), org_id: s.org.id, reminder_offsets: offsets, digest_enabled: fd.get('digest') === 'on', created_at: nowTimestampIST() });
    return 'Reminder schedule saved. It applies to newly generated items.';
  }, ['/app/settings']);
}

export async function createKey(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'api_keys')) return { error: 'Only owners and admins can create API keys.' };
  try {
    const { key, row } = await createApiKey(s.org.id, String(fd.get('name') ?? ''), s.user.id);
    await audit({ orgId: s.org.id, actorId: s.user.id, actorLabel: s.user.name, entityType: 'api_key', entityId: row.id, action: 'api_key.created', after: { name: row.name, last4: row.last4 } });
    revalidatePath('/app/settings/api');
    return { ok: 'Key created. Copy it now — it won’t be shown again.', key };
  } catch (e) {
    console.error(e);
    return { error: 'Could not create the key.' };
  }
}

export async function revokeKey(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'api_keys')) return { error: 'Only owners and admins can revoke API keys.' };
  return run(async () => {
    const id = String(fd.get('id'));
    const key = await db().get('api_keys', id);
    if (!key || key.org_id !== s.org.id) throw new wf.WorkflowError('Key not found.');
    await db().update('api_keys', id, { revoked_at: nowTimestampIST() });
    await audit({ orgId: s.org.id, actorId: s.user.id, actorLabel: s.user.name, entityType: 'api_key', entityId: id, action: 'api_key.revoked' });
    return 'Key revoked. Calls with it now get 401.';
  }, ['/app/settings/api']);
}

export async function createWebhook(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'api_keys')) return { error: 'Only owners and admins can add webhooks.' };
  const url = String(fd.get('url') ?? '').trim();
  const { isAllowedWebhookUrl } = await import('@/lib/services/webhooks');
  if (!isAllowedWebhookUrl(url)) return { error: 'Enter a public http(s) URL (private/internal/metadata hosts are blocked).' };
  const events = WEBHOOK_EVENTS.filter((e) => fd.get(`ev_${e}`) === 'on');
  if (!events.length) return { error: 'Pick at least one event.' };
  const secret = newWebhookSecret();
  await db().insert('webhook_endpoints', { id: newId(), org_id: s.org.id, url, secret, events, active: true, created_at: nowTimestampIST() });
  revalidatePath('/app/settings/api');
  return { ok: 'Webhook added. Copy the signing secret now.', secret };
}

export async function deleteWebhook(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  if (!can(s.role, 'api_keys')) return { error: 'Not allowed.' };
  return run(async () => {
    const ep = await db().get('webhook_endpoints', String(fd.get('id')));
    if (!ep || ep.org_id !== s.org.id) throw new wf.WorkflowError('Not found.');
    await db().update('webhook_endpoints', ep.id, { active: false });
    return 'Webhook disabled.';
  }, ['/app/settings/api']);
}

export async function createIcal(_: ActionState, fd: FormData): Promise<ActionState> {
  const s = await requireSession();
  return run(async () => {
    const mine = fd.get('scope') === 'mine';
    await db().insert('ical_tokens', { id: newId(), org_id: s.org.id, user_id: mine ? s.user.id : null, token: randomBytes(18).toString('base64url'), created_at: nowTimestampIST() });
    return 'Calendar link created.';
  }, ['/app/settings']);
}

export async function markAllRead(): Promise<void> {
  const s = await requireSession();
  const store = db();
  for (const n of await store.list('notifications', { org_id: s.org.id, user_id: s.user.id })) {
    if (!n.read_at) await store.update('notifications', n.id, { read_at: nowTimestampIST() });
  }
  revalidatePath('/app', 'layout');
}

export async function switchOrg(fd: FormData): Promise<void> {
  const s = await requireSession();
  const orgId = String(fd.get('org_id'));
  if (s.orgs.some((o) => o.org.id === orgId)) await setSession(s.user.id, orgId);
  redirect('/app');
}

export async function runDailyNow(): Promise<void> {
  const s = await requireSession();
  if (!can(s.role, 'settings')) return;
  const { runDaily } = await import('@/lib/services/reminders');
  await runDaily(undefined, s.org.id);
  revalidatePath('/app', 'layout');
}

export async function addExtension(_: ActionState, fd: FormData): Promise<ActionState> {
  // Government extension scoped to the caller's organisation in demo mode.
  const s = await requireSession();
  if (s.role !== 'owner') return { error: 'Only the owner can record an extension.' };
  return run(async () => {
    const ruleKey = String(fd.get('rule_key')), period = String(fd.get('period_label')), newDue = String(fd.get('new_due'));
    const circular = String(fd.get('circular_url') ?? '').trim();
    if (!isValidDate(newDue)) throw new wf.WorkflowError('Pick the new due date.');
    if (!/^https?:\/\//.test(circular)) throw new wf.WorkflowError('Link the official circular or notification.');
    const store = db();
    const { diffDays } = await import('@/lib/dates');
    const { OPEN } = await import('@/lib/status');
    const affected = (await store.list('obligations', { org_id: s.org.id, rule_key: ruleKey, period_label: period }))
      .filter((o) => !o.locked && o.status !== 'not_applicable' && o.status !== 'skipped' && o.status !== 'verified');
    if (!affected.length) throw new wf.WorkflowError('No open/unlocked obligations match that rule and period in your organisation.');
    const original = affected[0].original_due_date ?? affected[0].due_date;
    await store.insert('rule_extensions', { id: newId(), rule_key: ruleKey, period_label: period, original_due: original, new_due: newDue, circular_url: circular, note: String(fd.get('note') ?? ''), created_by: s.user.id, created_at: nowTimestampIST() });
    const { emit } = await import('@/lib/services/webhooks');
    for (const o of affected) {
      const patch: Record<string, unknown> = { due_date: newDue, original_due_date: o.original_due_date ?? o.due_date, updated_at: nowTimestampIST() };
      if (o.filed_on) {
        const delay = diffDays(newDue, o.filed_on);
        patch.delay_days = Math.max(0, delay);
        patch.status = delay > 0 ? 'late_filed' : 'filed';
      }
      await store.update('obligations', o.id, patch);
      for (const r of await store.list('reminders', { obligation_id: o.id })) if (!r.sent_at) await store.remove('reminders', r.id);
      if (OPEN.includes(o.status)) {
        const { planReminders } = await import('@/lib/services/generator');
        const [os] = await store.list('org_settings', { org_id: o.org_id });
        const rems = planReminders({ ...o, due_date: newDue }, os?.reminder_offsets ?? [7, 3, 1, 0]).filter((r) => r.send_on >= todayIST());
        if (rems.length) await store.insert('reminders', rems);
      }
      await audit({ orgId: o.org_id, actorId: s.user.id, actorLabel: s.user.name, entityType: 'obligation', entityId: o.id, action: 'obligation.extended', before: { due_date: o.due_date }, after: { due_date: newDue, circular_url: circular } });
      emit(o.org_id, 'obligation.extended', { id: o.id, rule_key: ruleKey, period_label: period, original_due_date: original, due_date: newDue, circular_url: circular });
    }
    return `Extended ${affected.length} obligation${affected.length === 1 ? '' : 's'} to ${newDue}.`;
  }, ['/app/rules']);
}
