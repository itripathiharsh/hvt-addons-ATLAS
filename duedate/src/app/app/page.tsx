import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { addDays, formatDate, formatTimestamp, fyLabel, fyStartYear, monthLong, monthShort, parseDate, relativeDays, todayIST, weekday, weekdayShort } from '@/lib/dates';
import { STATE_NAMES } from '@/lib/engine/rules';
import { obligationViews, type ObligationView } from '@/lib/services/repo';
import { computeSummary, fyHeatmap } from '@/lib/services/summary';
import { OPEN } from '@/lib/status';
import { CountUp } from '@/components/motion';
import { Icon } from '@/components/icons';
import { DateNum, Empty, PageHead, Person, ScoreRing, StatusBadge } from '@/components/ui';

const ACTION_TEXT: Record<string, string> = {
  'obligation.filed': 'marked filed', 'obligation.late_filed': 'marked filed, late,', 'obligation.verified': 'verified',
  'obligation.started': 'started', 'obligation.unlocked': 'unlocked', 'obligation.assigned': 'reassigned', 'obligation.extended': 'extended',
  'obligation.not_applicable': 'marked not applicable', 'obligation.skipped': 'skipped', 'obligation.reopened': 'reopened', 'proof.uploaded': 'uploaded proof for',
  'facts.updated': 'updated headcount and facts', 'rule.override': 'changed a rule override', 'api_key.created': 'created an API key', 'api_key.revoked': 'revoked an API key',
  'default_owners.updated': 'updated default owners',
};

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function headline(open: ObligationView[], today: string, me: string): string {
  const overdue = open.filter((o) => o.display === 'overdue');
  const soon = open.filter((o) => o.display !== 'overdue' && o.due_date <= addDays(today, 7));
  const owner = (o: ObligationView) => (o.owner ? (o.owner.id === me ? ' You own it.' : ` ${o.owner.name.split(' ')[0]} owns it.`) : ' Nobody owns it yet.');
  if (overdue.length) {
    const o = overdue[0];
    const more = overdue.length - 1 + soon.length;
    return `${o.title} for ${o.period_display} was due on ${formatDate(o.due_date, { year: false })} and is still open.${owner(o)}${more ? ` ${more} more item${more === 1 ? '' : 's'} need${more === 1 ? 's' : ''} attention this week.` : ''}`;
  }
  if (soon.length) {
    const o = soon[0];
    return `${o.title} for ${o.period_display} is due ${relativeDays(o.due_date, today).toLowerCase().replace('due ', '')}, on ${formatDate(o.due_date, { year: false })}.${owner(o)}${soon.length > 1 ? ` ${soon.length - 1} more fall${soon.length === 2 ? 's' : ''} due this week.` : ''}`;
  }
  return open.length ? `Nothing falls due in the next seven days. The next item is ${open[0].title}, due ${formatDate(open[0].due_date)}.` : 'Nothing is open. Every item due so far has been filed.';
}

export default async function Dashboard() {
  const s = await requireSession();
  const today = todayIST();
  const entities = await db().list('entities', { org_id: s.org.id });

  if (!entities.length) {
    return (
      <>
        <PageHead eyebrow="Welcome" title={`Let’s set up ${s.org.name}`} sub="Answer nine questions about the company and Duedate works out which filings apply, then puts this financial year’s deadlines on the calendar." />
        <section className="panel">
          <Empty center icon="building" title="No legal entity yet" action={<Link className="btn btn-primary" href="/app/setup?onboarding=1">Start setup <span className="arrow">→</span></Link>}>
            It takes about three minutes. You can change every answer later.
          </Empty>
        </section>
      </>
    );
  }

  const obs = await obligationViews(s.org.id, {}, today);
  const sum = computeSummary(obs, today);
  const heat = fyHeatmap(obs, today);
  const fy = fyStartYear(today);
  const auditRows = (await db().list('audit_log', { org_id: s.org.id })).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 7);
  const obById = new Map(obs.map((o) => [o.id, o]));
  const open = obs.filter((o) => OPEN.includes(o.status));
  const next = open.slice(0, 8);
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const awaiting = obs.filter((o) => o.status === 'filed' || o.status === 'late_filed').length;
  const verified = obs.filter((o) => o.status === 'verified').length;
  const t = parseDate(today);

  const kpis = [
    { label: 'Due this week', n: sum.due_this_week, foot: `Today to ${formatDate(addDays(today, 7), { year: false })}`, cls: 'warn', href: '/app/calendar?view=list&status=upcoming,in_progress' },
    { label: 'Overdue', n: sum.overdue, foot: sum.overdue ? 'Past the due date, not filed' : 'Nothing past its date', cls: `danger ${sum.overdue ? 'has' : ''}`, href: '/app/calendar?view=list&status=overdue' },
    { label: 'Filed this month', n: sum.filed_this_month, foot: `${monthLong(t.m)} ${t.y}`, cls: 'ok', href: '/app/calendar?view=list&status=filed,late_filed,verified' },
    { label: `Late in ${fyLabel(fy)}`, n: sum.late_this_fy, foot: 'Filed after the due date', cls: 'late', href: '/app/calendar?view=list&status=late_filed' },
  ];

  return (
    <>
      <PageHead
        eyebrow={<>{entities.map((e) => e.legal_name).join(', ')}<span className="faint">·</span>{fyLabel(fy)}</>}
        title={`${greeting()}, ${s.user.name.split(' ')[0]}.`}
        sub={headline(open, today, s.user.id)}
        actions={<>
          <Link href="/app/calendar" className="btn"><Icon name="calendar" size={15} /> Calendar</Link>
          <Link href="/app/calendar?view=list&status=upcoming,in_progress,overdue" className="btn btn-primary">Work the open list <span className="arrow">→</span></Link>
        </>}
      />

      <div className="kpis rise">
        {kpis.map((k) => (
          <Link key={k.label} href={k.href} className={`kpi ${k.cls}`}>
            <span className="kpi-label"><i aria-hidden />{k.label}</span>
            <span className="kpi-num" data-testid={`kpi-${k.label.split(' ')[0].toLowerCase()}`}><CountUp to={k.n} /></span>
            <span className="kpi-foot">{k.foot}</span>
            <Icon name="arrowUpRight" size={15} className="go" />
          </Link>
        ))}
      </div>

      <div className="dash">
        <div className="stack">
          <section className="panel rise" style={{ ['--i' as string]: 1 }}>
            <div className="panel-head">
              <h2>Next up</h2>
              <Link href="/app/calendar?view=list&status=upcoming,in_progress,overdue" className="btn btn-sm btn-ghost">All open items <Icon name="arrowRight" size={14} /></Link>
            </div>
            {next.length === 0 ? (
              <Empty icon="checkCircle" title="All clear">Nothing is open right now. New items appear as the year rolls on.</Empty>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Due</th><th>Obligation</th><th className="hide-sm">Period</th><th className="hide-sm">Owner</th><th className="right">Status</th></tr></thead>
                  <tbody>
                    {next.map((o) => (
                      <tr key={o.id}>
                        <td style={{ width: 96 }}><DateNum date={o.due_date} overdue={o.display === 'overdue'} /></td>
                        <td>
                          <Link href={`/app/obligations/${o.id}`} className="t-title">{o.title}</Link>
                          <div className="t-sub">{relativeDays(o.due_date, today)} · {o.rule.state_code ? STATE_NAMES[o.rule.state_code] : 'National'}</div>
                        </td>
                        <td className="hide-sm nowrap secondary">{o.period_display.replace(/ \(.*\)$/, '')}</td>
                        <td className="hide-sm"><Person name={o.owner?.name} /></td>
                        <td className="right"><StatusBadge s={o.display} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel rise" style={{ ['--i' as string]: 2 }}>
            <div className="panel-head"><h2>The next seven days</h2><span className="sub">IST calendar dates</span></div>
            <div className="week">
              {week.map((d) => {
                const items = obs.filter((o) => o.due_date === d && o.display !== 'not_applicable' && o.display !== 'skipped');
                const carried = d === today ? obs.filter((o) => o.display === 'overdue') : [];
                const wd = weekday(d);
                return (
                  <div key={d} className={`day ${d === today ? 'today' : ''} ${wd === 0 || wd === 6 ? 'weekend' : ''}`}>
                    <div className="dh"><span>{d === today ? 'Today' : weekdayShort(d)}</span><b>{parseDate(d).d}</b></div>
                    {carried.map((o) => <Link key={o.id} href={`/app/obligations/${o.id}`} className="entry s-overdue" title={`${o.title} · overdue since ${formatDate(o.due_date)}`}>{o.title}</Link>)}
                    {items.map((o) => <Link key={o.id} href={`/app/obligations/${o.id}`} className={`entry s-${o.display}`} title={`${o.title} · ${o.period_display}`}>{o.title}</Link>)}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel rise" style={{ ['--i' as string]: 3 }}>
            <div className="panel-head"><h2>Recent activity</h2><span className="sub">From the audit log, newest first</span></div>
            <div className="panel-body" style={{ paddingTop: 6, paddingBottom: 6 }}>
              {auditRows.length === 0 ? <Empty icon="clock" title="No activity yet">Filings, reviews and changes show up here.</Empty> : (
                <div className="timeline">
                  {auditRows.map((a) => {
                    const o = obById.get(a.entity_id);
                    return (
                      <div key={a.id} className={`tl ${a.action === 'obligation.verified' ? 'ok' : a.action.includes('late') ? 'late' : ''}`}>
                        <span className="pin" />
                        <div>
                          <b>{a.actor_label}</b> {ACTION_TEXT[a.action] ?? a.action}{' '}
                          {o && <Link href={`/app/obligations/${o.id}`} className="link">{o.title} · {o.period_display.replace(/ \(.*\)$/, '')}</Link>}
                          <div className="when">{formatTimestamp(a.created_at)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="panel rise" style={{ ['--i' as string]: 2 }}>
            <div className="panel-head"><h2>Compliance score</h2><span className="sub">{fyLabel(fy)}</span></div>
            <div className="panel-body score">
              <ScoreRing value={sum.compliance_score} />
              <div className="score-copy">
                <h3>{sum.compliance_score === null ? 'Nothing has fallen due yet this year.' : `${sum.on_time} of ${sum.due_so_far} filings due so far were on time.`}</h3>
                <p>Share of this year’s obligations, due before today, that were filed by their due date. Late or still-open items count against it.</p>
              </div>
            </div>
            <div className="score-split">
              <div><b>{open.length}</b><span>Open</span></div>
              <div><b>{awaiting}</b><span>Awaiting review</span></div>
              <div><b>{verified}</b><span>Verified</span></div>
            </div>
          </section>

          <section className="panel rise" style={{ ['--i' as string]: 3 }}>
            <div className="panel-head"><h2>{fyLabel(fy)}, month by month</h2><span className="sub">Worst status</span></div>
            <div className="panel-body" style={{ display: 'grid', gap: 14 }}>
              <div className="heat">
                {heat.map((c, i) => (
                  <Link key={c.key} href={`/app/calendar?view=month&month=${c.key}`} className={today.startsWith(c.key) ? 'cur' : ''} title={`${monthShort(c.month)} ${c.year}: ${c.done} of ${c.total} done`}>
                    <span className={`cell w-${c.worst ?? 'none'}`} style={{ ['--i' as string]: i }} />
                    <span className="m">{monthShort(c.month).slice(0, 1)}</span>
                  </Link>
                ))}
              </div>
              <div className="legend">
                <span><i className="w-verified" />Verified</span>
                <span><i className="w-filed" />Filed</span>
                <span><i className="w-late_filed" />Late</span>
                <span><i className="w-due_soon" />Due soon</span>
                <span><i className="w-overdue" />Overdue</span>
                <span><i className="w-upcoming" />Upcoming</span>
              </div>
            </div>
          </section>

          <div className="note">
            <Icon name="info" size={15} />
            <span>Every deadline comes from a rule with its source link. The starter rules are marked <b>To verify</b> until someone checks them. <Link href="/app/rules" className="link">Rule library</Link></span>
          </div>
        </div>
      </div>
    </>
  );
}
