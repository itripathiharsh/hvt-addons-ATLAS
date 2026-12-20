import { requirePerson, MANAGER_ROLES } from "@/lib/session";
import { data } from "@/lib/data";
import { PageHeader } from "@/components/PageHeader";
import { BarChart } from "@/components/Charts";
import { Empty } from "@/components/Skeleton";
import { Ticker } from "@/components/Motion";
import { fmtDay, WEEKDAY_SHORT } from "@/lib/time";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const me = await requirePerson(MANAGER_ROLES);
  await data.tickJobs();
  const offices = await data.listOffices();
  const office = offices.find((o) => o.id === me.office_id) ?? offices[0];
  const [a, bundle] = await Promise.all([data.analytics(office.id), data.getOfficeBundle(office.id)]);
  const max = Math.max(1, ...a.by_weekday.map((w) => Math.ceil(w.avg_booked)));
  const peak = [...a.by_weekday].sort((x, y) => y.avg_booked - x.avg_booked)[0];
  const usage = a.rooms.booked_hours ? Math.round((a.rooms.used_hours / a.rooms.booked_hours) * 100) : 0;
  const teams = [...a.teams].sort((x, y) => y.avg_days_per_week - x.avg_days_per_week);
  const tmax = Math.max(a.target, ...teams.map((t) => t.avg_days_per_week), 1);
  return (
    <div className="page">
      <PageHeader title="Analytics" sub={`${office.name} · ${fmtDay(a.from)} to ${fmtDay(a.to)} · team-level only, nobody is tracked individually`} />

      <section className="stats">
        <div className="stat"><span className="eyebrow">Peak day</span><span className="stat-v">{peak && peak.avg_booked ? WEEKDAY_SHORT[peak.weekday] : "—"}</span><span className="stat-sub">{peak ? `${peak.avg_booked} desks booked on average` : "No bookings yet"}</span></div>
        <div className="stat"><span className="eyebrow">No-show rate</span><span className="stat-v"><Ticker value={Math.round(a.no_show_rate * 100)} /><small>%</small></span><span className="stat-sub">booked but not checked in by {office.checkin_cutoff}</span></div>
        <div className="stat"><span className="eyebrow">Room hours used</span><span className="stat-v"><Ticker value={usage} /><small>%</small></span><span className="stat-sub">{a.rooms.used_hours} of {a.rooms.booked_hours} booked hours were checked in</span></div>
        <div className="stat"><span className="eyebrow">Visitors</span><span className="stat-v"><Ticker value={a.visitors.total} /></span><span className="stat-sub">{a.visitors.top_hosts[0] ? `most hosted by ${a.visitors.top_hosts[0].name}` : "none in this period"}</span></div>
      </section>

      <div className="grid-main">
        <section className="card">
          <div className="card-head"><div><h3>Occupancy by day of the week</h3><p>Average desks booked vs. actually checked in, last four weeks · {bundle.desks.filter((d) => d.active).length} desks, cap {bundle.capacity}</p></div></div>
          <BarChart max={Math.max(max, bundle.capacity)} cap={bundle.capacity} secondary="Booked"
            data={a.by_weekday.map((w) => ({ label: WEEKDAY_SHORT[w.weekday], value: Math.round(w.avg_used), value2: Math.round(w.avg_booked) }))} />
        </section>
        <section className="card">
          <div className="card-head"><div><h3>Hybrid policy by team</h3><p>Average office days a week vs. the target of {a.target}</p></div></div>
          {teams.length === 0 ? <Empty title="No teams yet" /> : (
            <div className="stack">
              {teams.map((t) => (
                <div key={t.team} className="stack-sm" style={{ gap: 6 }}>
                  <div className="row between small"><span>{t.team} <span className="muted tiny">· {t.members}</span></span><span className="mono tiny">{t.avg_days_per_week.toFixed(1)}</span></div>
                  <div style={{ position: "relative" }}>
                    <div className={`meter ${t.avg_days_per_week < a.target ? "" : ""}`} style={{ height: 6 }}><i style={{ width: `${(t.avg_days_per_week / tmax) * 100}%`, opacity: t.avg_days_per_week >= a.target ? 1 : 0.55 }} /></div>
                    <span style={{ position: "absolute", top: -3, bottom: -3, width: 1, background: "var(--warn)", left: `${(a.target / tmax) * 100}%` }} aria-hidden />
                  </div>
                </div>
              ))}
              <div className="legend"><span><i style={{ background: "var(--warn)", width: 2 }} />Target {a.target} days</span></div>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><div><h3>Most-visited hosts</h3><p>Counts only. Visitor names are deleted after the retention period.</p></div></div>
        {a.visitors.top_hosts.length === 0 ? <Empty title="No visitors in this period" /> : (
          <div className="list">{a.visitors.top_hosts.map((h) => <div key={h.name} className="list-item"><span className="grow li-title">{h.name}</span><span className="mono tiny">{h.visits} visit{h.visits === 1 ? "" : "s"}</span></div>)}</div>
        )}
      </section>
    </div>
  );
}
