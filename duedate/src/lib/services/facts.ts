import type { Facts } from '../engine/rules';
import type { Entity, EntityFacts, HeadcountSnapshot, Location } from '../data/types';

/** Latest snapshot per state for an entity. */
export function latestHeadcount(snaps: HeadcountSnapshot[], entityId: string): HeadcountSnapshot[] {
  const byState = new Map<string, HeadcountSnapshot>();
  for (const s of snaps) {
    if (s.entity_id !== entityId) continue;
    const cur = byState.get(s.state_code);
    if (!cur || s.as_of > cur.as_of || (s.as_of === cur.as_of && s.created_at >= cur.created_at)) byState.set(s.state_code, s);
  }
  return [...byState.values()].filter((s) => s.total > 0).sort((a, b) => b.total - a.total);
}

export function buildFacts(entity: Entity, snaps: HeadcountSnapshot[], ef: EntityFacts | null, locations: Location[]): Facts {
  const latest = latestHeadcount(snaps, entity.id);
  const by_state: Record<string, number> = {};
  let total = 0, esi = 0;
  for (const s of latest) { by_state[s.state_code] = s.total; total += s.total; esi += s.esi_eligible; }
  return {
    headcount_total: total,
    esi_eligible: esi,
    by_state,
    office_states: [...new Set(locations.filter((l) => l.entity_id === entity.id).map((l) => l.state_code))],
    has_tan: ef?.has_tan ?? Boolean(entity.tan),
    deducts_tds_salary: ef?.deducts_tds_salary ?? false,
    deducts_tds_non_salary: ef?.deducts_tds_non_salary ?? false,
    entity_type: entity.type,
    expects_tax_liability: ef?.expects_tax_liability ?? false,
    gst_registered: ef?.gst_registered ?? entity.gstin.length > 0,
    pf_registered: ef?.pf_registered ?? Boolean(entity.pf_code),
    bonus_act_covered: ef?.bonus_act_covered ?? false,
  };
}
