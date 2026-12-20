/**
 * Run Deskly's scheduled jobs once against the local demo store:
 *   - create recurring desk bookings over the booking horizon
 *   - release desks nobody checked in to by the office cutoff (11:00 IST by default)
 *   - free rooms nobody checked in to within 10 minutes of the start
 *   - delete visitor personal data past the retention date (and log it)
 *
 *   npm run jobs                      # now
 *   npm run jobs -- --at 2026-12-21T11:00+05:30   # pretend it's a given time (IST offset allowed)
 *
 * In production, call POST /api/jobs/run every 5 minutes (Vercel Cron / pg_cron)
 * with `Authorization: Bearer $DESKLY_CRON_SECRET`.
 */
import { runJobs } from "../src/lib/data/local";

const i = process.argv.indexOf("--at");
const at = i > -1 ? new Date(process.argv[i + 1]) : new Date();
if (!Number.isFinite(at.getTime())) {
  console.error(`Couldn't read the time "${process.argv[i + 1]}". Use ISO 8601, e.g. 2026-12-21T11:00+05:30.`);
  process.exit(1);
}
const r = runJobs(at);
console.log(`Deskly jobs at ${r.ran_at}`);
console.log(`  recurring bookings made   ${r.recurring_booked}`);
console.log(`  desks released (no-show)  ${r.desks_released}`);
console.log(`  rooms auto-released       ${r.rooms_released}`);
console.log(`  visitors' data deleted    ${r.visitors_purged}`);
