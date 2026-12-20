import { data } from "@/lib/data";
import { DomainError } from "@/lib/domain";
import { json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * Cron target: release no-shows at the cutoff (IST), auto-release unused rooms,
 * create recurring bookings and delete visitor data past retention.
 * Set DESKLY_CRON_SECRET and send `Authorization: Bearer <secret>` in production.
 */
async function run(req: Request) {
  const secret = process.env.DESKLY_CRON_SECRET;
  const prodLike = process.env.NODE_ENV === "production" || !!process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (secret ? req.headers.get("authorization") !== `Bearer ${secret}` : prodLike) {
    throw new DomainError("unauthenticated", "Bad or missing DESKLY_CRON_SECRET.", 401);
  }
  return json(await data.runJobs());
}
export const POST = route(run);
export const GET = route(run);
