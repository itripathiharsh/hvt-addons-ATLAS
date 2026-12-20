/** Org-scoped read models. Every query here is filtered by org_id. */
import 'server-only';
import { db } from '../data/db';
import type { Entity, Membership, Obligation, Role, Rule, User } from '../data/types';
import { compareDates, todayIST, type ISODate } from '../dates';
import { periodFromLabel } from '../engine/rules';
import { displayStatus, type DisplayStatus } from '../status';
import { latestRules } from './generator';

export interface Member extends User { role: Role; membership_id: string }

export interface ObligationView extends Obligation {
  rule: Rule;
  entity: Entity;
  owner: User | null;
  reviewer: User | null;
  display: DisplayStatus;
  title: string;
  period_display: string;
}

export async function orgMembers(orgId: string): Promise<Member[]> {
  const store = db();
  const ms: Membership[] = await store.list('memberships', { org_id: orgId });
  const users = await Promise.all(ms.map((m) => store.get('users', m.user_id)));
  return ms.flatMap((m, i) => (users[i] ? [{ ...users[i]!, role: m.role, membership_id: m.id }] : []));
}

export async function allRules(): Promise<Rule[]> {
  return db().list('rules');
}

export async function currentRules(): Promise<Rule[]> {
  return latestRules(await allRules());
}

export function periodDisplay(label: string): string {
  try { return periodFromLabel(label).display; } catch { return label; }
}

export interface ObligationFilter {
  from?: ISODate; to?: ISODate; entity_id?: string; state_code?: string; category?: string; owner_id?: string;
  status?: DisplayStatus[]; rule_key?: string;
}

export async function obligationViews(orgId: string, f: ObligationFilter = {}, today: ISODate = todayIST()): Promise<ObligationView[]> {
  const store = db();
  const [obs, rules, entities, members] = await Promise.all([
    store.list('obligations', { org_id: orgId, ...(f.entity_id ? { entity_id: f.entity_id } : {}), ...(f.rule_key ? { rule_key: f.rule_key } : {}) }),
    allRules(), store.list('entities', { org_id: orgId }), orgMembers(orgId),
  ]);
  const userById = new Map(members.map((u) => [u.id, u as User]));
  const out: ObligationView[] = [];
  for (const o of obs) {
    if (f.from && compareDates(o.due_date, f.from) < 0) continue;
    if (f.to && compareDates(o.due_date, f.to) > 0) continue;
    if (f.owner_id && o.owner_id !== f.owner_id) continue;
    const rule = rules.find((r) => r.key === o.rule_key && r.version === o.rule_version) ?? rules.find((r) => r.key === o.rule_key);
    const entity = entities.find((e) => e.id === o.entity_id);
    if (!rule || !entity) continue;
    if (f.category && rule.category !== f.category) continue;
    if (f.state_code && (rule.state_code ?? 'IN') !== f.state_code) continue;
    const display = displayStatus(o, today);
    if (f.status?.length && !f.status.includes(display) && !(f.status.includes('upcoming') && display === 'due_soon')) continue;
    out.push({
      ...o, rule, entity, display, title: rule.title, period_display: periodDisplay(o.period_label),
      owner: o.owner_id ? userById.get(o.owner_id) ?? null : null,
      reviewer: o.reviewer_id ? userById.get(o.reviewer_id) ?? null : null,
    });
  }
  return out.sort((a, b) => compareDates(a.due_date, b.due_date) || a.title.localeCompare(b.title));
}

export async function obligationView(orgId: string, id: string): Promise<ObligationView | null> {
  const o = await db().get('obligations', id);
  if (!o || o.org_id !== orgId) return null;
  return (await obligationViews(orgId, { rule_key: o.rule_key, entity_id: o.entity_id })).find((x) => x.id === id) ?? null;
}
