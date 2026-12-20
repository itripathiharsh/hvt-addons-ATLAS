import Link from "next/link";
import { Fragment, Suspense } from "react";
import { pickTeam, requireViewer } from "@/lib/server/session";
import { membersOf, scheduleFor } from "@/lib/domain/checkins";
import { formatDay } from "@/lib/time";
import { TeamTabs } from "@/components/nav";
import { Avatar, Empty, Icon, Md, PageHead } from "@/components/ui";

export const metadata = { title: "History" };

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const parts = text.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "ig"));
  return <>{parts.map((p, i) => (p.toLowerCase() === q.toLowerCase() ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))}</>;
}

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ team?: string; person?: string; q?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  const team = pickTeam(v, sp.team);
  if (!team) return <div className="card"><Empty title="No team to show" icon="users" /></div>;
  const q = (sp.q ?? "").trim().slice(0, 80);
  const members = membersOf(v.db, team.id);
  const person = members.find((m) => m.id === sp.person) ?? null;
  const name = (id: string) => v.db.people.find((p) => p.id === id)?.name ?? "—";
  const sched = scheduleFor(v.db, team.id);
  const visible = new Set(v.teams.map((t) => t.id));

  // Search covers every team you can see; the timeline is per team, optionally per person.
  const ql = q.toLowerCase();
  const hits = q
    ? v.db.checkins
        .filter((c) => visible.has(c.team_id) && c.status === "submitted")
        .filter((c) => [c.answers.yesterday, c.answers.today, ...c.answers.extra.map((e) => e.answer), ...v.db.checkin_tasks.filter((t) => t.checkin_id === c.id).flatMap((t) => [t.task_ref, t.title_snapshot])].join("\n").toLowerCase().includes(ql))
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, 60)
    : [];
  const blockerHits = q ? v.db.blockers.filter((b) => visible.has(b.team_id) && b.text.toLowerCase().includes(ql)) : [];

  const rows = v.db.checkins.filter((c) => c.team_id === team.id && (!person || c.person_id === person.id) && c.status !== "pending");
  const days = [...new Set(rows.map((c) => c.day))].sort().reverse().slice(0, 15);

  // Team-level insight only: participation per standup day (never per person).
  const allDays = [...new Set(v.db.checkins.filter((c) => c.team_id === team.id).map((c) => c.day))].sort().slice(-12);
  const rate = (d: string) => {
    const r = v.db.checkins.filter((c) => c.team_id === team.id && c.day === d);
    const exp = r.filter((c) => c.status !== "skipped").length;
    return exp ? r.filter((c) => c.status === "submitted").length / exp : 0;
  };
  const avg = allDays.length ? allDays.reduce((s, d) => s + rate(d), 0) / allDays.length : null;

  return (
    <div>
      <PageHead
        overline={team.name}
        title={person ? <>History <span className="t-3" style={{ fontWeight: 400 }}>/</span> {person.name}</> : "History"}
        desc="A searchable work log, by day. Useful for 1:1s and self-reviews."
        actions={<Suspense><TeamTabs teams={v.teams} current={team.id} base="/app/history" /></Suspense>}
      />

      <form className="row enter" style={{ gap: 8, marginBottom: 24 }} action="/app/history" role="search">
        <input type="hidden" name="team" value={team.id} />
        {person && <input type="hidden" name="person" value={person.id} />}
        <div className="grow field-search">
          <Icon name="search" size={15} />
          <input name="q" defaultValue={q} className="input" placeholder="Search every standup: “payout file”, “invoice bug”, TSK-1440" style={{ height: 38 }} aria-label="Search standups" />
        </div>
        <button className="btn" style={{ height: 38 }}>Search</button>
        {q && <Link className="btn btn-ghost" style={{ height: 38 }} href={`/app/history?team=${team.id}`}>Clear</Link>}
      </form>

      {q ? (
        <section>
          <div className="sec-head"><h2 className="t-h2">{hits.length + blockerHits.length} result{hits.length + blockerHits.length === 1 ? "" : "s"} for “{q}”</h2></div>
          <div className="card list stagger">
            {blockerHits.map((b) => (
              <div key={b.id} className="li">
                <span className="pill pill-red">Blocker</span>
                <div className="li-main">
                  <div className="t-sm" style={{ color: "var(--text)" }}><Highlight text={b.text} q={q} /></div>
                  <div className="li-meta">{name(b.raised_by)} · <span className="mono">{formatDay(b.opened_on)}</span> · {b.status}</div>
                </div>
              </div>
            ))}
            {hits.map((c) => (
              <div key={c.id} className="li">
                <Avatar name={name(c.person_id)} size="sm" />
                <div className="li-main">
                  <div className="li-title"><span>{name(c.person_id)}</span><span className="mono t-xs t-3" style={{ fontWeight: 400 }}>{formatDay(c.day)} · {v.db.teams.find((t) => t.id === c.team_id)?.name}</span></div>
                  <dl className="qa">
                    {c.answers.yesterday && <><dt>Yesterday</dt><dd style={{ whiteSpace: "pre-wrap" }}><Highlight text={c.answers.yesterday} q={q} /></dd></>}
                    {c.answers.today && <><dt>Today</dt><dd style={{ whiteSpace: "pre-wrap" }}><Highlight text={c.answers.today} q={q} /></dd></>}
                  </dl>
                </div>
              </div>
            ))}
            {!hits.length && !blockerHits.length && <Empty title="Nothing found" icon="search">Try a shorter phrase, or a task id like TSK-1440.</Empty>}
          </div>
        </section>
      ) : (
        <div className="grid-main">
          <section className="tl">
            {days.length === 0 && <div className="card"><Empty title="No history yet" icon="history">Check-ins show up here, one day at a time.</Empty></div>}
            {days.map((d) => {
              const dayRows = rows.filter((c) => c.day === d);
              return (
                <div key={d} className="tl-day enter">
                  <div className="tl-date">
                    <div className="d">{formatDay(d, { day: "numeric", month: "short" })}</div>
                    <div className="w">{formatDay(d, { weekday: "long" })}</div>
                    <Link href={`/app/summary?team=${team.id}&day=${d}`}>Digest<Icon name="chev" size={11} /></Link>
                  </div>
                  <div className="card list">
                    {dayRows.map((c) =>
                      c.status === "skipped" ? (
                        <div key={c.id} className="li t-sm t-3" style={{ alignItems: "center" }}><Avatar name={name(c.person_id)} size="sm" />{name(c.person_id)}<span className="pill">{c.skip_reason}</span></div>
                      ) : (
                        <div key={c.id} className="li">
                          <Avatar name={name(c.person_id)} size="sm" />
                          <div className="li-main">
                            <div className="li-title"><span>{name(c.person_id)}</span>{c.edited_after_lock && <span className="pill">edited</span>}</div>
                            <dl className="qa"><dt>Done</dt><dd><Md text={c.answers.yesterday} /></dd><dt>Plan</dt><dd><Md text={c.answers.today} /></dd></dl>
                          </div>
                        </div>
                      ),
                    )}
                  </div>
                </div>
              );
            })}
          </section>
          <aside className="stack">
            <div className="card">
              <div className="card-head"><span className="t-h3">People</span><span className="sec-count">{members.length}</span></div>
              <div style={{ padding: 6 }}>
                <Link href={`/app/history?team=${team.id}`} className={`nav-item${!person ? " active" : ""}`}><Icon name="users" />Whole team</Link>
                {members.map((m) => (
                  <Link key={m.id} href={`/app/history?team=${team.id}&person=${m.id}`} className={`nav-item${person?.id === m.id ? " active" : ""}`}>
                    <Avatar name={m.name} size="sm" /><span className="grow trunc">{m.name}</span><span className="t-xs t-3">{m.city}</span>
                  </Link>
                ))}
              </div>
            </div>
            <div className="card card-pad">
              <div className="row between"><span className="overline">Team participation</span>{avg !== null && <span className="mono t-xs t-2">{Math.round(avg * 100)}% avg</span>}</div>
              <div className="row" style={{ alignItems: "flex-end", gap: 4, height: 64, marginTop: 14 }} role="img" aria-label="Team participation per standup day">
                {allDays.map((d) => (
                  <div key={d} title={`${formatDay(d)} · ${Math.round(rate(d) * 100)}%`} style={{ flex: 1, height: `${Math.max(4, rate(d) * 100)}%`, background: d === allDays[allDays.length - 1] ? "var(--amber)" : "var(--line-3)", borderRadius: 2 }} />
                ))}
              </div>
              <div className="row between mono t-3" style={{ fontSize: 10.5, marginTop: 6 }}>
                {allDays.length > 0 && <><span>{formatDay(allDays[0], { day: "numeric", month: "short" })}</span><span>{formatDay(allDays[allDays.length - 1], { day: "numeric", month: "short" })}</span></>}
              </div>
              <div className="t-xs t-3" style={{ marginTop: 10 }}>Last {allDays.length} standup days, {sched.weekdays.length} a week. Team rate only, never per person.</div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
