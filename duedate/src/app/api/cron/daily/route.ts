import { NextResponse } from 'next/server';
import { runDaily } from '@/lib/services/reminders';

/** Daily job. In production call at 07:00 IST with Authorization: Bearer $CRON_SECRET. */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  if (secret ? auth !== `Bearer ${secret}` : process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: { code: 'unauthorized', message: 'Bad or missing CRON_SECRET.' } }, { status: 401 });
  }
  return NextResponse.json(await runDaily());
}
export const GET = handle;
export const POST = handle;
