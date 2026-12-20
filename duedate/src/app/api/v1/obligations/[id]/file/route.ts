import { NextResponse } from 'next/server';
import { db } from '@/lib/data/db';
import { apiError, baseUrl, obligationJson, withKey } from '@/lib/api';
import { markFiled, WorkflowError } from '@/lib/services/workflow';
import { obligationView } from '@/lib/services/repo';

/** POST /api/v1/obligations/:id/file { filed_on, reference_no, amount_paid } — proof upload stays in Duedate. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return withKey(req, async (key) => {
    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return apiError(400, 'invalid_json', 'Body must be JSON.'); }
    const org = (await db().get('organisations', key.org_id))!;
    const actor = { org, role: 'admin' as const, user: { id: `api:${key.id}`, name: `API key “${key.name}”`, email: '', title: null, created_at: key.created_at } };
    try {
      await markFiled(actor, id, {
        filed_on: String(body.filed_on ?? ''), reference_no: String(body.reference_no ?? ''),
        amount_paid: body.amount_paid === undefined || body.amount_paid === null ? null : Number(body.amount_paid), proofs: [],
      }, { requireProof: false });
    } catch (e) {
      if (e instanceof WorkflowError) return apiError(e.message === 'Obligation not found' ? 404 : 422, 'workflow', e.message);
      throw e;
    }
    const view = await obligationView(key.org_id, id);
    return NextResponse.json({ ok: true, data: view ? obligationJson(view, baseUrl(req)) : null, note: 'Upload the proof file in Duedate before it can be verified.' });
  });
}
