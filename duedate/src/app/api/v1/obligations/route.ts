import { NextResponse } from 'next/server';
import { apiError, baseUrl, obligationJson, withKey } from '@/lib/api';
import { isValidDate } from '@/lib/dates';
import { obligationViews } from '@/lib/services/repo';
import type { DisplayStatus } from '@/lib/status';

const STATUSES: DisplayStatus[] = ['upcoming', 'in_progress', 'overdue', 'filed', 'late_filed', 'verified', 'not_applicable', 'skipped'];

/** GET /api/v1/obligations?from=YYYY-MM-DD&to=YYYY-MM-DD&status=upcoming,overdue&entity_id=… */
export async function GET(req: Request) {
  return withKey(req, async (key) => {
    const q = new URL(req.url).searchParams;
    const from = q.get('from') ?? undefined, to = q.get('to') ?? undefined;
    if (from && !isValidDate(from)) return apiError(400, 'invalid_from', '`from` must be YYYY-MM-DD.');
    if (to && !isValidDate(to)) return apiError(400, 'invalid_to', '`to` must be YYYY-MM-DD.');
    const status = (q.get('status') ?? '').split(',').map((s) => s.trim()).filter(Boolean) as DisplayStatus[];
    const bad = status.find((s) => !STATUSES.includes(s));
    if (bad) return apiError(400, 'invalid_status', `Unknown status "${bad}". Use: ${STATUSES.join(', ')}.`);
    const limit = Math.min(Math.max(Number(q.get('limit') ?? 200) || 200, 1), 500);
    const offset = Math.max(Number(q.get('offset') ?? 0) || 0, 0);
    const rows = await obligationViews(key.org_id, {
      from, to, status: status.length ? status : undefined, entity_id: q.get('entity_id') ?? undefined,
      category: q.get('category') ?? undefined, state_code: q.get('state_code') ?? undefined,
    });
    const base = baseUrl(req);
    return NextResponse.json({
      data: rows.slice(offset, offset + limit).map((o) => obligationJson(o, base)),
      pagination: { total: rows.length, limit, offset },
    });
  });
}
