import Link from 'next/link';
import { requireSession } from '@/lib/auth';
import { db } from '@/lib/data/db';
import { addDays, addMonths, daysInMonth, formatDate, fyEnd, fyStart, fyStartYear, makeDate, monthLong, parseDate, relativeDays, todayIST, weekday } from '@/lib/dates';
import { CATEGORY_LABELS } from '@/lib/engine/starter-pack';
import { STATE_NAMES } from '@/lib/engine/rules';
import { obligationViews, orgMembers, type ObligationView } from '@/lib/services/repo';
import { STATUS_META, type DisplayStatus } from '@/lib/status';
import { Icon } from '@/components/icons';
import { FilterForm } from '@/components/filters';
import { DateNum, Empty, PageHead, Person, StatusBadge, VerifyBadge } from '@/components/ui';

type SP = Promise<Record<string, string | undefined>>;
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`;

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const s = await requireSession();
  const sp = await searchParams;
  const today = todayIST();
  const view = (['month', 'list', 'board'].includes(sp.view ?? '') ? sp.view : 'month') as 'month' | 'list' | 'board';
  const t = parseDate(today);
  const [my, mm] = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? '') ? sp.month!.split('-').map(Number) : [t.y, t.m];
  const status = (sp.status ?? '').split(',').filter(Boolean) as DisplayStatus[];
  const filters = { entity_id: sp.entity || undefined, state_code: sp.state || undefined, category: sp.category || undefined, owner_id: sp.owner || undefined, status: status.length ? status : undefined };
  const fy = fyStartYear(today);
  const [all, entities, members, unfiltered] = await Promise.all([
    obligationViews(s.org.id, filters, today), db().list('entities', { org_id: s.org.id }), orgMembers(s.org.id), obligationViews(s.org.id, {}, today),
  ]);
  const monthStart = makeDate(my, mm, 1), monthEnd = makeDate(my, mm, daysInMonth(my, mm));
  const prev = addMonths(my, mm, -1), next = addMonths(my, mm, 1);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { view, month: ym(my, mm), entity: sp.entity, state: sp.state, category: sp.category, owner: sp.owner, status: sp.status, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/app/calendar?${p.toString()}`;
  };
  const states = [...new Set(unfiltered.map((o) => o.rule.state_code).filter(Boolean))] as string[];
  const filtered = Boolean(sp.state || sp.category || sp.owner || sp.status || sp.entity);
  const inMonth = all.filter((o) => o.due_date >= monthStart && o.due_date <= monthEnd);
  const listRows = all.filter((o) => sp.status || (o.due_date >= fyStart(fy - 1) && o.due_date <= addDays(fyEnd(fy), 92)));
  const shown = view === 'month' ? inMonth.length : view === 'list' ? listRows.length : all.filter((o) => (o.due_date >= monthStart && o.due_date <= monthEnd) || o.display === 'overdue').length;

  return (
    <>
      <PageHead
        eyebrow={<>Obligation calendar<span className="faint">·</span>Due dates are IST calendar dates</>}
        title={view === 'list' ? 'Every obligation' : `${monthLong(mm)} ${my}`}
        sub={`${shown} item${shown === 1 ? '' : 's'}${filtered ? ' match your filters' : view === 'list' ? ' from last year to the coming quarter' : ' due this month'}.`}
        actions={
          <div className="seg" role="tablist" aria-label="View">
            <Link href={qs({ view: 'month' })} className={view === 'month' ? 'on' : ''} role="tab" aria-selected={view === 'month'}><Icon name="grid" size={14} />Month</Link>
            <Link href={qs({ view: 'list' })} className={view === 'list' ? 'on' : ''} role="tab" aria-selected={view === 'list'}><Icon name="list" size={14} />List</Link>
            <Link href={qs({ view: 'board' })} className={view === 'board' ? 'on' : ''} role="tab" aria-selected={view === 'board'}><Icon name="columns" size={14} />Board</Link>
          </div>
        }
      />

      <div className="toolbar">
        {view !== 'list' && (
          <div className="seg" aria-label="Month">
            <Link href={qs({ month: ym(prev.y, prev.m) })} aria-label="Previous month"><Icon name="arrowLeft" size={14} /></Link>
            <Link href={qs({ month: undefined })} className={my === t.y && mm === t.m ? 'on' : ''}>Today</Link>
            <Link href={qs({ month: ym(next.y, next.m) })} aria-label="Next month"><Icon name="arrowRight" size={14} /></Link>
          </div>
        )}
        <FilterForm action="/app/calendar" className="toolbar" >
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="month" value={ym(my, mm)} />
          {entities.length > 1 && (
            <select name="entity" defaultValue={sp.entity ?? ''} className="select select-sm" aria-label="Entity">
              <option value="">All entities</option>{entities.map((e) => <option key={e.id} value={e.id}>{e.legal_name}</option>)}
            </select>
          )}
          <select name="state" defaultValue={sp.state ?? ''} className="select select-sm" aria-label="State">
            <option value="">All states</option>
            <option value="IN">National only</option>
            {Object.keys(STATE_NAMES).filter((c) => states.includes(c) || sp.state === c).map((c) => <option key={c} value={c}>{STATE_NAMES[c]}</option>)}
          </select>
          <select name="category" defaultValue={sp.category ?? ''} className="select select-sm" aria-label="Category">
            <option value="">All categories</option>{Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select name="owner" defaultValue={sp.owner ?? ''} className="select select-sm" aria-label="Owner">
            <option value="">Any owner</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select name="status" defaultValue={sp.status ?? ''} className="select select-sm" aria-label="Status">
            <option value="">Any status</option>
            <option value="upcoming,in_progress,overdue">Open</option>
            <option value="overdue">Overdue</option>
            <option value="filed,late_filed">Awaiting review</option>
            <option value="filed,late_filed,verified">Filed or verified</option>
            {(['upcoming', 'in_progress', 'late_filed', 'verified', 'not_applicable', 'skipped'] as DisplayStatus[]).map((k) => <option key={k} value={k}>{STATUS_META[k].label}</option>)}
          </select>
          {filtered && <Link href={`/app/calendar?view=${view}&month=${ym(my, mm)}`} className="btn btn-sm btn-ghost"><Icon name="x" size={13} />Clear</Link>}
        </FilterForm>
      </div>

      {view === 'month' && <MonthGrid obs={all} y={my} m={mm} today={today} />}
      {view === 'list' && <ListView obs={listRows} today={today} />}
      {view === 'board' && <Board obs={all.filter((o) => (o.due_date >= monthStart && o.due_date <= monthEnd) || o.display === 'overdue')} />}
    </>
  );
}

function MonthGrid({ obs, y, m, today }: { obs: ObligationView[]; y: number; m: number; today: string }) {
  const first = makeDate(y, m, 1);
  const lead = (weekday(first) + 6) % 7; // Monday-first
  const start = addDays(first, -lead);
  const cells = Array.from({ length: Math.ceil((lead + daysInMonth(y, m)) / 7) * 7 }, (_, i) => addDays(start, i));
  const any = obs.some((o) => o.due_date >= first && o.due_date <= makeDate(y, m, daysInMonth(y, m)));
  return (
    <>
      <div className="cal rise" role="grid" aria-label={`${monthLong(m)} ${y}`}>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="dow" role="columnheader">{d}</div>)}
        {cells.map((d, i) => {
          const items = obs.filter((o) => o.due_date === d);
          const inMonth = parseDate(d).m === m;
          return (
            <div key={d} role="gridcell" className={`cell ${inMonth ? '' : 'out'} ${d === today ? 'today' : ''} ${i % 7 >= 5 ? 'weekend' : ''} ${items.length || d === today ? '' : 'empty-day'}`}>
              <span className="n" aria-label={formatDate(d)}>{parseDate(d).d}</span>
              {items.map((o) => (
                <Link key={o.id} href={`/app/obligations/${o.id}`} className={`entry s-${o.display}`} title={`${o.title} · ${o.period_display} · ${STATUS_META[o.display].label}`}>
                  {o.title}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
      {!any && <div className="panel" style={{ marginTop: 12 }}><Empty title="Nothing due this month">Try another month, or clear a filter.</Empty></div>}
      <div className="legend" style={{ marginTop: 12 }}>
        {(['upcoming', 'due_soon', 'in_progress', 'overdue', 'filed', 'late_filed', 'verified'] as DisplayStatus[]).map((k) => (
          <span key={k}><i className={`entry s-${k}`} style={{ padding: 0, width: 10, height: 10 }} />{STATUS_META[k].label}</span>
        ))}
      </div>
    </>
  );
}

function ListView({ obs, today }: { obs: ObligationView[]; today: string }) {
  if (!obs.length) return <div className="panel"><Empty icon="list" title="Nothing matches" action={<Link href="/app/calendar?view=list" className="btn btn-sm">Clear filters</Link>}>No obligation fits these filters.</Empty></div>;
  const groups = new Map<string, ObligationView[]>();
  for (const o of obs) groups.set(o.due_date.slice(0, 7), [...(groups.get(o.due_date.slice(0, 7)) ?? []), o]);
  return (
    <div className="panel rise" style={{ overflow: 'hidden' }}>
      <div className="table-wrap tall">
        <table className="table">
          <thead><tr><th>Due</th><th>Obligation</th><th className="hide-sm">Period</th><th className="hide-sm">Owner</th><th className="hide-sm">Rule</th><th className="right">Status</th></tr></thead>
          <tbody>
            {[...groups.entries()].map(([k, rows]) => {
              const [gy, gm] = k.split('-').map(Number);
              return [
                <tr key={k} className="group-row"><td colSpan={6}>{monthLong(gm)} {gy} <span className="faint">· {rows.length}</span></td></tr>,
                ...rows.map((o) => (
                  <tr key={o.id}>
                    <td style={{ width: 104 }}><DateNum date={o.due_date} overdue={o.display === 'overdue'} /></td>
                    <td>
                      <Link href={`/app/obligations/${o.id}`} className="t-title">{o.title}</Link>
                      <div className="t-sub">
                        {o.original_due_date ? `Extended from ${formatDate(o.original_due_date, { year: false })}` : (['upcoming', 'in_progress'].includes(o.status) ? relativeDays(o.due_date, today) : o.filed_on ? `Filed ${formatDate(o.filed_on, { year: false })}${o.delay_days ? ` · ${o.delay_days}d late` : ''}` : o.rule.form_name)}
                        {o.rule.state_code ? ` · ${STATE_NAMES[o.rule.state_code]}` : ''}
                      </div>
                    </td>
                    <td className="hide-sm nowrap secondary"><span className="mono">{o.period_label}</span></td>
                    <td className="hide-sm"><Person name={o.owner?.name} /></td>
                    <td className="hide-sm"><VerifyBadge verifiedOn={o.rule.verified_on} /></td>
                    <td className="right"><StatusBadge s={o.display} /></td>
                  </tr>
                )),
              ];
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Board({ obs }: { obs: ObligationView[] }) {
  const cols: { key: string; label: string; match: (o: ObligationView) => boolean }[] = [
    { key: 'overdue', label: 'Overdue', match: (o) => o.display === 'overdue' },
    { key: 'upcoming', label: 'Upcoming', match: (o) => o.display === 'upcoming' || o.display === 'due_soon' },
    { key: 'in_progress', label: 'In progress', match: (o) => o.display === 'in_progress' },
    { key: 'filed', label: 'Filed · awaiting review', match: (o) => o.status === 'filed' || o.status === 'late_filed' },
    { key: 'verified', label: 'Verified', match: (o) => o.status === 'verified' },
  ];
  return (
    <div className="board">
      {cols.map((c, ci) => {
        const items = obs.filter(c.match);
        return (
          <div key={c.key} className="col rise" style={{ ['--i' as string]: ci }}>
            <div className="col-head"><span>{c.label}</span><span className="chip num">{items.length}</span></div>
            {items.map((o) => (
              <Link key={o.id} href={`/app/obligations/${o.id}`} className="tile">
                <div className="t">{o.title}</div>
                <div className="m"><span className="mono">{o.period_label}</span><span className="num">Due {formatDate(o.due_date, { year: false })}</span></div>
                <div className="m"><StatusBadge s={o.display} />{o.owner && <Person name={o.owner.name.split(' ')[0]} />}</div>
              </Link>
            ))}
            {!items.length && <div className="faint small" style={{ padding: '6px 4px' }}>Nothing here.</div>}
          </div>
        );
      })}
    </div>
  );
}
