import { runDailyJobs } from "@/lib/surveys";
import { safeEqual } from "@/lib/util";
export const dynamic = "force-dynamic";

/** Daily cron (e.g. Vercel Cron): open scheduled surveys, send reminders, close surveys, purge old answers. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !safeEqual(got, secret)) {
    return new Response(JSON.stringify({ error: { code: "unauthorized", message: "Set CRON_SECRET and send it as a Bearer token." } }), { status: 401, headers: { "content-type": "application/json" } });
  }
  return Response.json(await runDailyJobs());
}
