/**
 * Daily job (07:00 IST via Vercel Cron or pg_cron → POST /api/cron/daily):
 * generate obligations, send due reminders (owner; overdue also escalates to
 * reviewer + admins), fire due_soon/overdue webhooks.
 */
import 'server-only';
import { db } from '../data/db';
import { compareDates, formatDate, nowTimestampIST, todayIST, type ISODate } from '../dates';
import { newId } from '../ids';
import { OPEN } from '../status';
import { generateForOrg } from './org';
import { emit } from './webhooks';
import { sendEmail } from './email';

export async function runDaily(today: ISODate = todayIST(), onlyOrgId?: string) {
  const store = db();
  const orgs = onlyOrgId
    ? (await store.list('organisations')).filter((o) => o.id === onlyOrgId)
    : await store.list('organisations');
  let sent = 0, generated = 0;
  for (const org of orgs) {
    generated += (await generateForOrg(org.id, today)).created;
    const [reminders, obligations, rules, members] = await Promise.all([
      store.list('reminders', { org_id: org.id }), store.list('obligations', { org_id: org.id }), store.list('rules'),
      store.list('memberships', { org_id: org.id }),
    ]);
    for (const r of reminders) {
      if (r.sent_at || compareDates(r.send_on, today) > 0) continue;
      const o = obligations.find((x) => x.id === r.obligation_id);
      if (!o) continue;
      if (!OPEN.includes(o.status)) { await store.update('reminders', r.id, { sent_at: nowTimestampIST() }); continue; }
      const rule = rules.find((x) => x.key === o.rule_key && x.version === o.rule_version);
      const title = `${rule?.title ?? o.rule_key} (${o.period_label})`;
      const subject = r.kind === 'overdue' ? `${title} is overdue` : r.kind === 'due' ? `${title} is due today` : `${title} is due in ${r.kind.slice(1)} days`;
      const body = `Due ${formatDate(o.due_date)}. File it on the official portal, then mark it filed in Duedate with the challan or acknowledgement.`;
      const recipients = new Set<string>();
      if (o.owner_id) recipients.add(o.owner_id);
      if (r.kind === 'overdue') {
        if (o.reviewer_id) recipients.add(o.reviewer_id);
        for (const m of members) if (m.role === 'owner' || m.role === 'admin') recipients.add(m.user_id);
      }
      for (const uid of recipients) {
        const user = await store.get('users', uid);
        if (!user) continue;
        const emailed = await sendEmail(user.email, subject, body);
        await store.insert('notifications', {
          id: newId(), org_id: org.id, user_id: uid, obligation_id: o.id, kind: `reminder.${r.kind}`, title: subject, body,
          read_at: null, emailed, created_at: nowTimestampIST(),
        });
        sent++;
      }
      await store.update('reminders', r.id, { sent_at: nowTimestampIST() });
      emit(org.id, r.kind === 'overdue' ? 'obligation.overdue' : 'obligation.due_soon', {
        id: o.id, rule_key: o.rule_key, period_label: o.period_label, due_date: o.due_date, reminder: r.kind,
      });
    }
  }
  return { orgs: orgs.length, generated, notifications: sent, as_of: today };
}
