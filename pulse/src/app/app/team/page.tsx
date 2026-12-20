import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { latestPeriod, surveysForPeriod, teamResults } from "@/lib/results";
import { SCORED_THEMES, THEME_LABEL } from "@/lib/library";
import { effectiveThreshold } from "@/lib/anonymity";
import { addMonths, periodLabel } from "@/lib/util";
import { Delta, HiddenNote, PageHead } from "@/components/ui";
import { EnpsGauge, Sparkline, TrendChart } from "@/components/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "My team" };

export default async function Team() {
  const { org, member } = await requireSession(["manager", "owner", "admin"]);
  const store = getStore();
  const threshold = effectiveThreshold(org);
  if (!member.personId) return <HiddenNote reason="small" threshold={threshold} />;
  const reports = (await store.all("people", { orgId: org.id, active: true })).filter((p) => p.managerPersonId === member.personId);
  const period = await latestPeriod(org.id);
  const periods = period ? Array.from({ length: 6 }, (_, i) => addMonths(period, i - 5)) : [];
  const series: { period: string; r: Awaited<ReturnType<typeof teamResults>> | null }[] = [];
  for (const p of periods) {
    const ids = (await surveysForPeriod(org.id, p)).map((s) => s.id);
    series.push({ period: p, r: ids.length ? await teamResults(org.id, member.personId, ids) : null });
  }
  // The latest month the team passed the threshold on its own. Months that didn't show nothing.
  const latestShown = [...series].reverse().find((s) => s.r?.ok);
  const current = series.at(-1)?.r;
  const shownAt = latestShown ? series.indexOf(latestShown) : -1;
  const now = latestShown?.r ?? current;
  const before = shownAt > 0 ? series[shownAt - 1].r : undefined;
  const shownPeriod = latestShown?.period ?? period;
  const shownPeriods = series.filter((s) => s.r?.ok).length;
  return (
    <>
      <PageHead title="My team" sub={<>Results for the {reports.length} people who report to you. Shown only when {threshold} or more of them have answered. You never see who said what.</>} />
      {current && !current.ok && now?.ok && (
        <div className="notice rise" style={{ marginBottom: 16 }}>
          {period && periodLabel(period, true)} is hidden for your team: fewer than {threshold} of your reports have answered so far. Below is {shownPeriod && periodLabel(shownPeriod, true)}, the latest month with enough answers.
        </div>
      )}
      {!now ? (
        <div className="empty">No pulse yet.</div>
      ) : !now.ok ? (
        <HiddenNote reason={now.reason} threshold={threshold} />
      ) : (
        <div className="grid g-3">
          <div className="card rise" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="card-head" style={{ marginBottom: 0 }}><h3>Team eNPS</h3><Delta value={before?.ok && now.enps && before.enps ? now.enps.score - before.enps.score : null} /></div>
            <div style={{ display: "grid", placeItems: "center" }}><EnpsGauge score={now.enps?.score ?? null} size={220} caption={`${now.n} responses · ${shownPeriod ? periodLabel(shownPeriod, true) : ""}`} /></div>
          </div>
          <div className="card span-2 rise" style={{ ["--i" as string]: 1 } as CSSProperties}>
            <div className="card-head"><div><h3>Team themes</h3><p>0–100, change vs the month before</p></div></div>
            <div className="theme-rows">
              {now.themes.filter((t) => SCORED_THEMES.includes(t.theme)).map((t) => {
                const old = before?.ok ? before.themes.find((x) => x.theme === t.theme) : undefined;
                return (
                  <div key={t.theme} className="theme-row">
                    <span className="t-name">{THEME_LABEL[t.theme]}</span>
                    <Sparkline values={series.map((x) => (x.r?.ok ? (x.r.themes.find((y) => y.theme === t.theme)?.score ?? null) : null))} />
                    <span className="t-score">{t.score}</span>
                    <Delta value={old ? t.score - old.score : null} />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="card span-2 rise" style={{ ["--i" as string]: 2 } as CSSProperties}>
            <div className="card-head"><h3>Team eNPS trend</h3><span className="muted" style={{ fontSize: 12 }}>{shownPeriods} of {series.length} months had enough responses</span></div>
            <TrendChart points={series.map((s) => ({ label: periodLabel(s.period), value: s.r?.ok ? (s.r.enps?.score ?? null) : null }))} min={-50} max={100} unit="enps" />
          </div>
          <div className="card rise" style={{ ["--i" as string]: 3 } as CSSProperties}>
            <div className="card-head"><h3>What your team said</h3></div>
            <div className="stack" style={{ gap: 8 }}>
              {now.comments.slice(0, 6).map((c, i) => (<div key={i} className="comment" style={{ ["--i" as string]: i } as CSSProperties}>“{c.text}”</div>))}
              {now.comments.length === 0 && <span className="muted">No comments this month.</span>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
