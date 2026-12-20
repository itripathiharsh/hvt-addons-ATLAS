import { NextResponse } from 'next/server';
import { db } from '@/lib/data/db';
import { withKey } from '@/lib/api';

/** GET /api/v1/me → { org: { id, name }, entities: [{ id, legal_name }] } */
export async function GET(req: Request) {
  return withKey(req, async (key) => {
    const org = await db().get('organisations', key.org_id);
    const entities = await db().list('entities', { org_id: key.org_id });
    return NextResponse.json({
      org: { id: org!.id, name: org!.name },
      entities: entities.map((e) => ({ id: e.id, legal_name: e.legal_name })),
      key: { name: key.name, prefix: key.prefix, last4: key.last4 },
    });
  });
}
