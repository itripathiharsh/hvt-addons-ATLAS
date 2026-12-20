import Link from "next/link";
import { Suspense } from "react";
import { pickTeam, requireViewer } from "@/lib/server/session";
import { scheduleFor, teamToday, teamTz } from "@/lib/domain/checkins";
import { buildDigest, participationLine } from "@/lib/domain/digest";
import { addDays, formatDay, formatTime, localParts, tzLabel } from "@/lib/time";
import { TeamTabs } from "@/components/nav";
import { Avatar, Empty, Icon, Md, PageHead, SeverityPill } from "@/components/ui";

export const metadata = { title: "Summary" };

export default async function SummaryPage({ searchParams }: { searchParams: Promise<{ team?: string; day?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  const team = pickTeam(v, sp.team);
  if (!team) return <div className="card"><Empty title="No team to show" icon="users" /></div>;
  const today = teamToday(v.db, team, v.now);
  const day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) && sp.day <= today ? sp.day : today;
  const d = buildDigest(v.db, team, day);
  const sched = scheduleFor(v.db, team.id);
  const sent = v.db.summaries.find((s) => s.team_id === team.id && s.day === day);
  const tz = teamTz(v.db, team);
  const resolvedThatDay = v.db.blockers.filter((b) => b.team_id === team.id && b.resolved_at && localParts(new Date(b.resolved_at), tz).day === day);
  const name = (id: string | null) => v.db.people.find((p) => p.id === id)?.name ?? "—";

  const status = sent
    ? <>Sent {formatTime(sent.sent_at, tz)} {tzLabel(tz)} to {team.summary_recipients === "team" ? "the whole team" : "the lead"}. Live view below includes later changes.</>
    : day === today ? <>Live preview. It goes out at {sched.summary_time} {tzLabel(tz)}.</> : <>No digest was sent this day.</>;

  return (
    <div style={{ maxWidth: 920 }}>
      <PageHead
        overline={`Digest · ${team.name}`}
        title={formatDay(day, { weekday: "long", day: "numeric", month: "long" })}
        desc={status}
        actions={
          <>
            <Suspense><TeamTabs teams={v.teams} current={team.id} base="/app/summary" /></Suspense>
            <div className="seg">
              <Link href={`/app/summary?team=${team.id}&day=${addDays(day, -1)}`} aria-label="Previous day"><Icon name="arrowl" size={13} />Prev</Link>
              {day < today ? <Link href={`/app/summary?team=${team.id}&day=${addDays(day, 1)}`} aria-label="Next day">Next<Icon name="arrow" size={13} /></Link> : <span className="t-3" style={{ padding: "0 10px", fontSize: 12.5, display: "inline-flex", alignItems: "center" }}>Today</span>}
            </div>
          </>
        }
      />

      <div className="card card-pad row wrap enter" style={{ gap: 24, marginBottom: 24 }}>
        <div className="grow" style={{ minWidth: 220 }}>
          <div className="t-h2" style={{ fontSize: 15 }}>{participationLine(d)}</div>
          <div className="meter" style={{ marginTop: 12 }}><i style={{ width: `${Math.round((d.participation.rate ?? 0) * 100)}%` }} /></div>
        </div>
        <div className="row" style={{ gap: 28 }}>
          <div><div className="overline">Blockers</div><div className="num" style={{ fontSize: 22, fontWeight: 600, color: d.blockers.length ? "var(--red)" : undefined }}>{d.blockers.length}</div></div>
          <div><div className="overline">Resolved</div><div className="num" style={{ fontSize: 22, fontWeight: 600 }}>{resolvedThatDay.length}</div></div>
          {d.mood && <div><div className="overline">Mood</div><div className="num" style={{ fontSize: 22, fontWeight: 600 }}>{d.mood.average}</div></div>}
        </div>
      </div>

      <section style={{ marginBottom: 28 }}>
        <div className="sec-head"><h2 className="t-h2"><span className="t-red"><Icon name="blockers" size={15} /></span>Blockers first <span className="sec-count">{d.blockers.length}</span></h2></div>
        <div className="card">
          {d.blockers.length ? (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Who</th><th>What</th><th>Since</th><th>Unblocker</th></tr></thead>
                <tbody>
                  {d.blockers.map((b) => (
                    <tr key={b.id}>
                      <td style={{ whiteSpace: "nowrap" }}><div className="row" style={{ gap: 8 }}><Avatar name={b.raised_by} size="sm" /><strong>{b.raised_by}</strong></div></td>
                      <td style={{ minWidth: 240 }}><div style={{ color: "var(--text)" }}>{b.text}</div><div style={{ marginTop: 6 }}><SeverityPill severity={b.severity} /></div></td>
                      <td style={{ whiteSpace: "nowrap" }}><span className="mono t-xs">{formatDay(b.since)}</span><div className="t-xs t-3">{b.age_days === 0 ? "today" : `${b.age_days}d open`}</div></td>
                      <td style={{ whiteSpace: "nowrap" }}>{b.unblocker ?? <span className="t-3">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Empty title="Nothing blocked">Every blocker raised before this day had been resolved.</Empty>}
          {resolvedThatDay.length > 0 && (
            <div className="list" style={{ borderTop: "1px solid var(--line)" }}>
              {resolvedThatDay.map((b) => (
                <div key={b.id} className="li">
                  <span className="pill pill-green"><Icon name="check" size={11} stroke={2.2} />Resolved</span>
                  <div className="li-main t-sm">
                    <span className="t-3" style={{ textDecoration: "line-through" }}>{b.text}</span>
                    <div className="li-meta">{name(b.raised_by)}{b.resolved_by ? <> · by <strong>{name(b.resolved_by)}</strong></> : null}{b.resolution_note ? <> · “{b.resolution_note}”</> : null}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section style={{ marginBottom: 28 }}>
        <div className="sec-head"><h2 className="t-h2">Today&apos;s plan <span className="sec-count">{d.people.length}</span></h2></div>
        <div className="card list">
          {d.people.length ? d.people.map((p, i) => (
            <details key={p.person_id} open={i < 5} className="li" style={{ display: "block" }}>
              <summary className="row" style={{ cursor: "pointer", listStyle: "none" }}>
                <Avatar name={p.name} size="sm" />
                <span className="t-h3 grow">{p.name}{p.edited && <span className="pill" style={{ marginLeft: 8 }}>edited</span>}</span>
                {p.tasks.length > 0 && <span className="t-xs t-3 mono">{p.tasks.length} task{p.tasks.length > 1 ? "s" : ""}</span>}
              </summary>
              <div style={{ padding: "8px 0 2px 30px" }} className="stack-sm">
                <div className="t-sm"><Md text={p.today} /></div>
                {p.tasks.length > 0 && <div className="row wrap" style={{ gap: 6 }}>{p.tasks.map((t) => <span key={t} className="chip"><span>{t}</span></span>)}</div>}
                {p.extra.map((e) => <div key={e.label} className="t-sm"><span className="t-3">{e.label}</span> <Md text={e.answer} /></div>)}
              </div>
            </details>
          )) : <Empty title="No check-ins for this day" icon="clock" />}
        </div>
      </section>

      {d.people.some((p) => p.yesterday) && (
        <section style={{ marginBottom: 20 }}>
          <div className="sec-head"><h2 className="t-h2">Done yesterday</h2></div>
          <div className="card list">
            {d.people.filter((p) => p.yesterday).map((p) => (
              <div key={p.person_id} className="li">
                <span className="t-sm" style={{ width: 150, flex: "none", fontWeight: 500 }}>{p.name}</span>
                <div className="li-main t-sm t-2"><Md text={p.yesterday} /></div>
              </div>
            ))}
          </div>
        </section>
      )}
      <div className="t-xs t-3">AI overview is not configured. It is planned for a later phase and only runs when an AI key is set.</div>
    </div>
  );
}
