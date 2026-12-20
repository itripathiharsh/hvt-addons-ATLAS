import { NextResponse } from 'next/server';
import { db } from '@/lib/data/db';
import { apiError, withKey } from '@/lib/api';
import { isValidDate, todayIST } from '@/lib/dates';
import { updateFacts } from '@/lib/services/org';

/**
 * POST /api/v1/facts — Atlas pushes headcount/payroll facts.
 * { entity_id?, as_of, headcount_total, by_state: { "KA": 41 }, esi_eligible, payroll: { period, gross_total, tds_total } }
 */
export async function POST(req: Request) {
  return withKey(req, async (key) => {
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return apiError(400, 'invalid_json', 'Body must be JSON.'); }
    const entities = await db().list('entities', { org_id: key.org_id });
    const entity = body.entity_id ? entities.find((e) => e.id === body.entity_id) : entities[0];
    if (!entity) return apiError(404, 'entity_not_found', 'No such entity in this organisation.');
    const asOf = (body.as_of as string) ?? todayIST();
    if (!isValidDate(asOf)) return apiError(400, 'invalid_as_of', '`as_of` must be YYYY-MM-DD.');

    const byStateRaw = (body.by_state ?? null) as Record<string, unknown> | null;
    const total = body.headcount_total;
    if (total !== undefined && (typeof total !== 'number' || total < 0 || !Number.isInteger(total))) return apiError(400, 'invalid_headcount', '`headcount_total` must be a whole number.');
    const by_state: Record<string, { total: number }> = {};
    if (byStateRaw && typeof byStateRaw === 'object' && !Array.isArray(byStateRaw) && Object.keys(byStateRaw).length > 0) {
      for (const [st, n] of Object.entries(byStateRaw)) {
        if (!/^[A-Z]{2}$/.test(st) || typeof n !== 'number' || n < 0 || !Number.isInteger(n)) return apiError(400, 'invalid_by_state', '`by_state` must map 2-letter state codes to whole numbers.');
        by_state[st] = { total: n };
      }
    } else if (typeof total === 'number') {
      const office = (await db().list('locations', { org_id: key.org_id, entity_id: entity.id })).find((l) => l.is_registered_office);
      if (!office) return apiError(400, 'missing_by_state', 'Send `by_state`, or set a registered office first.');
      by_state[office.state_code] = { total };
    } else {
      return apiError(400, 'missing_headcount', 'Send `by_state` and/or `headcount_total`.');
    }
    const esi = body.esi_eligible;
    if (esi !== undefined && (typeof esi !== 'number' || !Number.isInteger(esi) || esi < 0)) return apiError(400, 'invalid_esi', '`esi_eligible` must be a whole number.');
    const p = body.payroll as { period?: string; gross_total?: number; tds_total?: number } | undefined;
    const payroll = p && typeof p === 'object' && typeof p.period === 'string'
      ? { period: p.period, gross_total: Number(p.gross_total ?? 0), tds_total: Number(p.tds_total ?? 0) } : undefined;

    const res = await updateFacts(key.org_id, entity, {
      as_of: asOf, by_state, esi_eligible_total: typeof esi === 'number' ? esi : undefined, payroll,
      answers: payroll && payroll.tds_total > 0 ? { deducts_tds_salary: true } : undefined, source: 'atlas',
    }, { id: null, label: `API key “${key.name}”` });
    return NextResponse.json({ ok: true, applicability_changed: res.applicability_changed, added: res.added, removed: res.removed, generated: res.generated });
  });
}
