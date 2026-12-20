import { Suspense } from "react";
import { pickTeam, requireViewer } from "@/lib/server/session";
import { sortBoard } from "@/lib/domain/blockers";
import { teamToday } from "@/lib/domain/checkins";
import { BlockerCard } from "@/components/blocker-card";
import { TeamTabs } from "@/components/nav";
import { Empty, PageHead } from "@/components/ui";

export const metadata = { title: "Blocker board" };

export default async function BlockersPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  const team = pickTeam(v, sp.team);
  if (!team) return <div className="card"><Empty title="No team to show" icon="users" /></div>;
  const day = teamToday(v.db, team, v.now);
  const all = v.db.blockers.filter((b) => b.team_id === team.id);
  const open = sortBoard(all.filter((b) => b.status !== "resolved"));
  const resolved = all.filter((b) => b.status === "resolved").sort((a, b) => (b.resolved_at ?? "").localeCompare(a.resolved_at ?? "")).slice(0, 12);
  const timed = all.filter((b) => b.status === "resolved" && b.resolved_at);
  const avgHrs = timed.length ? timed.reduce((s, b) => s + (Date.parse(b.resolved_at!) - Date.parse(b.created_at)) / 3600000, 0) / timed.length : null;

  return (
    <div>
      <PageHead
        overline={team.name}
        title="Blocker board"
        desc="Everything unresolved, oldest first. An open blocker carries into the raiser's next standup as “Still blocked?” until someone resolves it."
        actions={<Suspense><TeamTabs teams={v.teams} current={team.id} base="/app/blockers" /></Suspense>}
      />
      <div className="grid-3 stagger" style={{ marginBottom: 24 }}>
        <div className="card stat"><div className="overline">Open</div><div className="v" style={{ color: open.some((b) => b.status === "open") ? "var(--red)" : undefined }}>{open.filter((b) => b.status === "open").length}</div></div>
        <div className="card stat"><div className="overline">Acknowledged</div><div className="v">{open.filter((b) => b.status === "acknowledged").length}</div></div>
        <div className="card stat"><div className="overline">Avg. time to resolve</div><div className="v">{avgHrs === null ? <span className="t-3">—</span> : avgHrs < 48 ? <>{Math.round(avgHrs)}<small> h</small></> : <>{Math.round(avgHrs / 24)}<small> days</small></>}</div></div>
      </div>
      <section style={{ marginBottom: 28 }}>
        <div className="sec-head"><h2 className="t-h2">Unresolved <span className="sec-count">{open.length}</span></h2></div>
        <div className="card list stagger">
          {open.length ? open.map((b) => <BlockerCard key={b.id} b={b} v={v} today={day} />) : <Empty title="Nothing is blocked">New blockers from check-ins land here, with the person who can unblock them.</Empty>}
        </div>
      </section>
      {resolved.length > 0 && (
        <section>
          <div className="sec-head"><h2 className="t-h2">Recently resolved <span className="sec-count">{resolved.length}</span></h2></div>
          <div className="card list">{resolved.map((b) => <BlockerCard key={b.id} b={b} v={v} today={day} compact />)}</div>
        </section>
      )}
    </div>
  );
}
