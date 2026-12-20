import { NextResponse } from 'next/server';
import { apiError, baseUrl, obligationJson, withKey } from '@/lib/api';
import { isValidDate, todayIST } from '@/lib/dates';
import { obligationViews } from '@/lib/services/repo';
import { computeSummary } from '@/lib/services/summary';
import { OPEN } from '@/lib/status';

/** GET /api/v1/summary?as_of=YYYY-MM-DD (default: today in IST) */
export async function GET(req: Request) {
  return withKey(req, async (key) => {
    const asOf = new URL(req.url).searchParams.get('as_of') ?? todayIST();
    if (!isValidDate(asOf)) return apiError(400, 'invalid_as_of', '`as_of` must be YYYY-MM-DD.');
    const rows = await obligationViews(key.org_id, {}, asOf);
    const s = computeSummary(rows, asOf);
    const base = baseUrl(req);
    return NextResponse.json({
      as_of: s.as_of,
      due_this_week: s.due_this_week,
      overdue: s.overdue,
      filed_this_month: s.filed_this_month,
      late_this_fy: s.late_this_fy,
      compliance_score: s.compliance_score,
      // Open items by due date, overdue first; up to 5.
      next: rows.filter((o) => OPEN.includes(o.status)).slice(0, 5).map((o) => obligationJson(o, base)),
      disclaimer: 'Based on official sources — verify before filing. Rules marked rule_verified_on: null have not been checked yet.',
    });
  });
}
