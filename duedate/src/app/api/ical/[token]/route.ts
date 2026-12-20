import { db } from '@/lib/data/db';
import { addDays, nowTimestampIST } from '@/lib/dates';
import { obligationViews } from '@/lib/services/repo';
import { OPEN } from '@/lib/status';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r/g, '').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const compact = (d: string) => d.replace(/-/g, '');

/** Private iCal feed: /api/ical/<token>.ics → all-day events on each due date. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const token = (await ctx.params).token.replace(/\.ics$/, '');
  const [row] = await db().list('ical_tokens', { token });
  if (!row) return new Response('Unknown calendar link', { status: 404 });
  const obs = await obligationViews(row.org_id, row.user_id ? { owner_id: row.user_id } : {});
  const base = process.env.DUEDATE_BASE_URL?.replace(/\/$/, '') || new URL(req.url).origin;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//By HVT//Duedate//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Duedate', 'X-WR-TIMEZONE:Asia/Kolkata'];
  for (const o of obs) {
    if (o.status === 'not_applicable' || o.status === 'skipped') continue;
    const done = !OPEN.includes(o.status);
    lines.push(
      'BEGIN:VEVENT', `UID:${o.id}@duedate`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(o.due_date)}`, `DTEND;VALUE=DATE:${compact(addDays(o.due_date, 1))}`,
      `SUMMARY:${esc(`${done ? '✓ ' : ''}${o.title} · ${o.period_display}`)}`,
      `DESCRIPTION:${esc(`${o.entity.legal_name}. Status: ${o.display}. Based on official sources — verify before filing.`)}`,
      `URL:${base}/app/obligations/${o.id}`, 'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return new Response(lines.join('\r\n'), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'private, max-age=300' } });
}
