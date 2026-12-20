import { NextResponse } from "next/server";
import { clockNow, getStore, isSupabaseConfigured } from "@/lib/store";
import { runTick } from "@/lib/domain/scheduler";
import { baseUrl } from "@/lib/server/session";
import { flushWebhooks } from "@/lib/server/webhooks";
import { safeEqual } from "@/lib/crypto";

/**
 * The scheduler. Run every 15 minutes (Vercel Cron / any cron hitting this URL), or locally:
 *   curl -X POST http://localhost:3105/api/cron/tick     (or: npm run scheduler)
 * Requires Authorization: Bearer $CRON_SECRET when CRON_SECRET is set (always set it in production).
 */
async function handler(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!safeEqual(got, secret)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  } else if (isSupabaseConfigured()) {
    return NextResponse.json({ error: "Set CRON_SECRET to run the scheduler against Supabase" }, { status: 503 });
  }
  const origin = await baseUrl();
  const report = await getStore().write((db) => runTick(db, clockNow(db), { baseUrl: origin }));
  const webhooks = await flushWebhooks().catch(() => 0);
  return NextResponse.json({ ...report, webhooks_sent: webhooks });
}

export const GET = handler;
export const POST = handler;
