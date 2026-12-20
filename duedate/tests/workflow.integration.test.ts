/**
 * End-to-end checks of the service layer against a throwaway local store
 * (DUEDATE_DATA_DIR points at a temp dir, so the demo data is never touched).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'duedate-test-'));
process.env.DUEDATE_DATA_DIR = dir;

type Mods = {
  db: typeof import('../src/lib/data/db');
  wf: typeof import('../src/lib/services/workflow');
  org: typeof import('../src/lib/services/org');
  keys: typeof import('../src/lib/services/apikeys');
  auth: typeof import('../src/lib/auth');
  seed: typeof import('../src/lib/data/seed');
  dates: typeof import('../src/lib/dates');
  summary: typeof import('../src/lib/services/summary');
  repo: typeof import('../src/lib/services/repo');
};
let m: Mods;
const pdf = { name: 'challan.pdf', type: 'application/pdf', bytes: new TextEncoder().encode('%PDF-1.4 test') };

async function actor(role: keyof Mods['seed']['DEMO_USERS'] | 'viewer') {
  const store = m.db.db();
  const org = (await store.get('organisations', m.seed.DEMO_ORG_ID))!;
  const u = role === 'viewer' ? m.seed.DEMO_VIEWER : m.seed.DEMO_USERS[role];
  const user = (await store.get('users', u.id))!;
  const ms = await store.list('memberships', { user_id: u.id, org_id: org.id });
  return { org, user, role: ms[0].role };
}

/** A fresh open obligation owned by Meera (the preparer), with its due date set as asked. */
async function openItem(due: string) {
  const store = m.db.db();
  const o = (await store.list('obligations', { org_id: m.seed.DEMO_ORG_ID })).find(
    (x) => x.status === 'upcoming' && x.owner_id === m.seed.DEMO_USERS.preparer.id && !x.filed_on,
  )!;
  return store.update('obligations', o.id, { due_date: due });
}

beforeAll(async () => {
  m = {
    db: await import('../src/lib/data/db'),
    wf: await import('../src/lib/services/workflow'),
    org: await import('../src/lib/services/org'),
    keys: await import('../src/lib/services/apikeys'),
    auth: await import('../src/lib/auth'),
    seed: await import('../src/lib/data/seed'),
    dates: await import('../src/lib/dates'),
    summary: await import('../src/lib/services/summary'),
    repo: await import('../src/lib/services/repo'),
  };
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('seed', () => {
  it('marks every rule "To verify" (verified_on is null)', async () => {
    const rules = await m.db.db().list('rules');
    expect(rules.length).toBeGreaterThan(10);
    expect(rules.every((r) => r.verified_on === null)).toBe(true);
  });
  it('includes a viewer so read-only access can be tried', async () => {
    const v = await actor('viewer');
    expect(v.role).toBe('viewer');
  });
  it('generator is idempotent', async () => {
    const first = await m.org.generateForOrg(m.seed.DEMO_ORG_ID);
    const second = await m.org.generateForOrg(m.seed.DEMO_ORG_ID);
    expect(second.created).toBe(0);
    expect(first.created).toBe(0); // the seed already holds the full plan
  });
});

describe('filing workflow', () => {
  it('needs a proof file to mark filed', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 3));
    await expect(m.wf.markFiled(await actor('preparer'), o.id, { filed_on: today, reference_no: 'TRRN 123', amount_paid: 100, proofs: [] }))
      .rejects.toThrow(/proof/i);
  });

  it('files on time with a proof upload, and the proof is stored', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 3));
    const after = await m.wf.markFiled(await actor('preparer'), o.id, { filed_on: today, reference_no: 'TRRN 1234567', amount_paid: 412380, proofs: [pdf] });
    expect(after.status).toBe('filed');
    expect(after.delay_days).toBe(0);
    const files = await m.db.db().list('obligation_files', { obligation_id: o.id });
    expect(files).toHaveLength(1);
    expect(await m.db.files().get(files[0].storage_path)).not.toBeNull();
  });

  it('a filing after the due date becomes late_filed with the delay in days', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, -4));
    const after = await m.wf.markFiled(await actor('preparer'), o.id, { filed_on: today, reference_no: 'TRRN 7654321', amount_paid: 1000, proofs: [pdf] });
    expect(after.status).toBe('late_filed');
    expect(after.delay_days).toBe(4);
  });

  it('rejects a filed date in the future', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 5));
    await expect(m.wf.markFiled(await actor('preparer'), o.id, { filed_on: m.dates.addDays(today, 1), reference_no: 'TRRN 1', amount_paid: 1, proofs: [pdf] }))
      .rejects.toThrow(/future/);
  });

  it('reviewer verify locks the item; unlocking needs an admin', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 2));
    await m.wf.markFiled(await actor('preparer'), o.id, { filed_on: today, reference_no: 'ACK 99887766', amount_paid: 0, proofs: [pdf] });
    const v = await m.wf.verify(await actor('reviewer'), o.id);
    expect(v.status).toBe('verified');
    expect(v.locked).toBe(true);
    // Locked: nobody can re-file it
    await expect(m.wf.markFiled(await actor('owner'), o.id, { filed_on: today, reference_no: 'X123', amount_paid: 0, proofs: [pdf] })).rejects.toThrow(/locked/);
    // Reviewer and CA can't unlock
    await expect(m.wf.unlock(await actor('reviewer'), o.id, 'wrong challan')).rejects.toThrow(/admin/);
    await expect(m.wf.unlock(await actor('ca'), o.id, 'wrong challan')).rejects.toThrow(/admin/);
    const u = await m.wf.unlock(await actor('owner'), o.id, 'wrong challan attached');
    expect(u.locked).toBe(false);
    expect(u.status).toBe('filed');
    const log = await m.db.db().list('audit_log', { entity_id: o.id, action: 'obligation.unlocked' });
    expect(log).toHaveLength(1);
  });

  it('the filer cannot verify their own filing', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 2));
    await m.wf.markFiled(await actor('ca'), o.id, { filed_on: today, reference_no: 'ACK 1112223', amount_paid: 0, proofs: [pdf] });
    await expect(m.wf.verify(await actor('ca'), o.id)).rejects.toThrow(/other than the filer/);
  });
});

describe('role permissions', () => {
  it('a viewer cannot file or comment', async () => {
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 2));
    await expect(m.wf.markFiled(await actor('viewer'), o.id, { filed_on: today, reference_no: 'TRRN 1', amount_paid: 1, proofs: [pdf] })).rejects.toThrow();
    await expect(m.wf.comment(await actor('viewer'), o.id, 'hi')).rejects.toThrow();
  });
  it('a preparer cannot file items owned by someone else', async () => {
    const store = m.db.db();
    const today = m.dates.todayIST();
    const o = await openItem(m.dates.addDays(today, 2));
    await store.update('obligations', o.id, { owner_id: m.seed.DEMO_USERS.reviewer.id });
    await expect(m.wf.markFiled(await actor('preparer'), o.id, { filed_on: today, reference_no: 'TRRN 1', amount_paid: 1, proofs: [pdf] }))
      .rejects.toThrow(/assigned to you/);
  });
  it('only owners/admins can change settings, toggle rules or manage API keys', () => {
    const { can } = m.auth;
    for (const r of ['preparer', 'reviewer', 'ca', 'viewer'] as const) {
      expect(can(r, 'settings')).toBe(false);
      expect(can(r, 'rules_toggle')).toBe(false);
      expect(can(r, 'api_keys')).toBe(false);
      expect(can(r, 'unlock')).toBe(false);
    }
    expect(can('owner', 'settings') && can('admin', 'settings')).toBe(true);
  });
});

describe('API keys', () => {
  it('stores only the SHA-256 hash, authenticates the key, rejects bad and revoked keys', async () => {
    const { key, row } = await m.keys.createApiKey(m.seed.DEMO_ORG_ID, 'Atlas test', null);
    expect(key.startsWith('dd_live_')).toBe(true);
    const stored = (await m.db.db().get('api_keys', row.id))!;
    expect(JSON.stringify(stored)).not.toContain(key);
    expect(stored.key_hash).toBe(m.keys.hashKey(key));
    expect(stored.key_hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await m.keys.authenticateKey(`Bearer ${key}`))?.org_id).toBe(m.seed.DEMO_ORG_ID);
    expect(await m.keys.authenticateKey('Bearer dd_live_nope')).toBeNull();
    expect(await m.keys.authenticateKey(null)).toBeNull();
    await m.db.db().update('api_keys', row.id, { revoked_at: '2026-12-19T10:00:00+05:30' });
    expect(await m.keys.authenticateKey(`Bearer ${key}`)).toBeNull();
  });
});

describe('facts and applicability', () => {
  const entityOf = async () => (await m.db.db().list('entities', { org_id: m.seed.DEMO_ORG_ID }))[0];

  it('dropping ESI-eligible staff to 0 removes ESI; pushing headcount with ESI adds it back', async () => {
    const e = await entityOf();
    const today = m.dates.todayIST();
    const off = await m.org.updateFacts(m.seed.DEMO_ORG_ID, e, { as_of: today, by_state: { KA: { total: 41, esi_eligible: 0 }, MH: { total: 12, esi_eligible: 0 } }, source: 'manual' }, { id: null, label: 'test' });
    expect(off.removed).toContain('esi_contribution_monthly');
    const on = await m.org.updateFacts(m.seed.DEMO_ORG_ID, e, { as_of: today, by_state: { KA: { total: 41 }, MH: { total: 12 } }, esi_eligible_total: 12, source: 'atlas' }, { id: null, label: 'test' });
    expect(on.added).toEqual(['esi_contribution_monthly']);
    expect(on.applicability_changed).toBe(true);
  });

  it('a headcount push without an ESI figure keeps the last known ESI count', async () => {
    const e = await entityOf();
    const today = m.dates.todayIST();
    const res = await m.org.updateFacts(m.seed.DEMO_ORG_ID, e, { as_of: today, by_state: { KA: { total: 44 }, MH: { total: 12 } }, source: 'atlas' }, { id: null, label: 'test' });
    expect(res.removed).not.toContain('esi_contribution_monthly');
    const facts = await m.org.entityFacts(m.seed.DEMO_ORG_ID, e);
    expect(facts.esi_eligible).toBe(12);
    expect(facts.headcount_total).toBe(56);
  });

  it('adding staff in Tamil Nadu adds TN professional tax; removing them takes it away', async () => {
    const e = await entityOf();
    const today = m.dates.todayIST();
    const add = await m.org.updateFacts(m.seed.DEMO_ORG_ID, e, { as_of: today, by_state: { KA: { total: 41, esi_eligible: 9 }, MH: { total: 12, esi_eligible: 3 }, TN: { total: 5, esi_eligible: 0 } }, source: 'manual' }, { id: null, label: 'test' });
    expect(add.added).toContain('pt_tn');
    const rm = await m.org.updateFacts(m.seed.DEMO_ORG_ID, e, { as_of: today, by_state: { KA: { total: 41, esi_eligible: 9 }, MH: { total: 12, esi_eligible: 3 } }, source: 'manual' }, { id: null, label: 'test' });
    expect(rm.removed).toContain('pt_tn');
  });
});

describe('dashboard summary', () => {
  it('counts match the stored obligations', async () => {
    const today = m.dates.todayIST();
    const views = await m.repo.obligationViews(m.seed.DEMO_ORG_ID, {}, today);
    const s = m.summary.computeSummary(views, today);
    const overdue = views.filter((o) => o.display === 'overdue').length;
    expect(s.overdue).toBe(overdue);
    const week = views.filter((o) => ['upcoming', 'in_progress'].includes(o.status) && o.due_date >= today && o.due_date <= m.dates.addDays(today, 7)).length;
    expect(s.due_this_week).toBe(week);
  });
});
