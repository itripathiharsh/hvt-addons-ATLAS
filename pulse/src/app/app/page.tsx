import Link from "next/link";
import type { CSSProperties } from "react";
import { requireSession, canAdmin } from "@/lib/auth";
import { breakdown, groupResults, latestPeriod, surveysForPeriod, trend, whatChanged } from "@/lib/results";
import { responseRate } from "@/lib/surveys";
import { THEME_LABEL, SCORED_THEMES } from "@/lib/library";
import type { Theme } from "@/lib/db/types";
import { formatDay, periodLabel } from "@/lib/util";
import { Delta, EmptyState, HiddenNote, PageHead } from "@/components/ui";
import { EnpsGauge, Heatmap, HeatLegend, Sparkline, TrendChart } from "@/components/charts";
import { IconArrowRight, IconChart, IconPlus } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longMonth = (p: string) => `${MONTHS[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const v = (i: number) => ({ ["--i" as string]: i }) as CSSProperties;

export default async function Dashboard() {
  const { member, org } = await requireSession(["owner", "admin", "leadership"]);
  const period = await latestPeriod(org.id);
  if (!period)
    return (
      <>
        <PageHead title="Overview" sub="No pulse has run yet." />
        <EmptyState icon={<IconChart />} title="Nothing to show yet" action={canAdmin(member.role) ? { href: "/app/surveys/new", label: "Create your first pulse" } : undefined}>
          Results appear here once a pulse has run and at least 5 people in a group have answered.
        </EmptyState>
      </>
    );
  const surveys = await surveysForPeriod(org.id, period);
  const ids = surveys.map((s) => s.id);
  const [overall, tr, heat, rate, movers] = await Promise.all([
    groupResults(org.id, ids),
    trend(org.id, period, 6),
    breakdown(org.id, ids, "department"),
    responseRate(org.id, ids),
    whatChanged(org.id, period),
  ]);
  const prev = tr.at(-2);
  const open = surveys.find((s) => s.status === "open");
  const T = heat.threshold;
  const themes = overall.ok ? overall.themes.filter((t) => SCORED_THEMES.includes(t.theme)) : [];
  const e = overall.ok ? overall.enps : null;
  const byTheme = new Map<Theme, string[]>();
  if (overall.ok) for (const c of overall.comments) byTheme.set(c.theme, [...(byTheme.get(c.theme) ?? []), c.text]);
  const commentGroups = [...byTheme].sort((a, b) => b[1].length - a[1].length).slice(0, 3);

  return (
    <>
      <PageHead
        title={`${longMonth(period)} pulse`}
        sub={
          <>
            {open ? <>Open until {formatDay(open.closesAt)}. </> : "Closed. "}
            Every number comes from a group of {T} or more{open ? "; today's answers are added tomorrow" : ""}.
          </>
        }
      >
        <Link href="/app/results" className="btn">Explore results</Link>
        {canAdmin(member.role) && (
          <Link href="/app/surveys/new" className="btn btn-primary"><IconPlus /> New survey</Link>
        )}
      </PageHead>

      <div className="grid dash-top">
        <section className="card rise" style={v(0)} aria-label="eNPS">
          <div className="card-head" style={{ marginBottom: 4 }}>
            <h3>eNPS</h3>
            <span className="row" style={{ gap: 6 }}>
              <Delta value={e && prev?.enps != null ? e.score - prev.enps : null} />
              <span className="muted" style={{ fontSize: 12 }}>vs {prev ? periodLabel(prev.period) : "last month"}</span>
            </span>
          </div>
          <div style={{ display: "grid", placeItems: "center", padding: "4px 0 8px" }}>
            <EnpsGauge score={e?.score ?? null} size={220} caption={e ? `${e.n} answers` : "Not enough answers"} />
          </div>
          {e && (
            <>
              <div className="split" aria-hidden>
                <span style={{ width: `${pct(e.promoters, e.n)}%`, background: "var(--rose)" }} />
                <span style={{ width: `${pct(e.passives, e.n)}%`, background: "var(--sunken-2)" }} />
                <span style={{ width: `${pct(e.detractors, e.n)}%`, background: "var(--ink)" }} />
              </div>
              <div className="row between" style={{ marginTop: 10, fontSize: 12 }}>
                <span><span className="legend-dot" style={{ background: "var(--rose)" }} />Promoters <b className="tabular">{pct(e.promoters, e.n)}%</b></span>
                <span><span className="legend-dot" style={{ background: "var(--sunken-2)" }} />Passives <b className="tabular">{pct(e.passives, e.n)}%</b></span>
                <span><span className="legend-dot" style={{ background: "var(--ink)" }} />Detractors <b className="tabular">{pct(e.detractors, e.n)}%</b></span>
              </div>
            </>
          )}
        </section>

        <section className="card rise kpi" style={v(1)} aria-label="Response rate">
          <div className="card-head" style={{ marginBottom: 6 }}>
            <h3>Response rate</h3>
            <span className="muted" style={{ fontSize: 12 }}>live</span>
          </div>
          <div className="row" style={{ alignItems: "baseline", gap: 8 }}>
            <span className="kpi-value" data-testid="response-rate">{rate.rate}%</span>
            <span className="kpi-unit">{rate.responded} of {rate.invited} invited</span>
          </div>
          <div className="bar bar-rose" style={{ margin: "10px 0 16px" }}><span style={{ width: `${rate.rate}%` }} /></div>
          <div className="stack" style={{ gap: 10 }}>
            {rate.byDepartment.map((d, i) => (
              <div key={d.department} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 72px 36px", alignItems: "center", gap: 10, fontSize: 12.5 }}>
                <span className="secondary" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.department}</span>
                <span className="bar"><span style={{ width: `${d.rate}%`, ...v(i) }} /></span>
                <span className="tabular" style={{ textAlign: "right" }}>{d.rate}%</span>
              </div>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 12, marginTop: 14, lineHeight: 1.5 }}>From who was asked and whether they answered. It never touches what anyone said.</p>
        </section>

        <section className="card rise" style={v(2)} aria-label="What changed">
          <div className="card-head">
            <h3>What changed</h3>
            <span className="muted" style={{ fontSize: 12 }}>vs {prev ? periodLabel(prev.period) : "last month"}</span>
          </div>
          {movers.length === 0 ? (
            <p className="muted" style={{ fontSize: 13 }}>Nothing to compare yet. Movers appear when a group passes the threshold in both months.</p>
          ) : (
            <div className="stack" style={{ gap: 0 }}>
              {movers.slice(0, 5).map((m, i) => (
                <div key={i} className="row between" style={{ padding: "10px 0", borderTop: i ? "1px solid var(--hair)" : 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500, fontSize: 13 }}>{m.theme === "enps" ? "eNPS" : THEME_LABEL[m.theme]}</div>
                    <div className="muted" style={{ fontSize: 12 }}>{m.group ?? "Whole company"} · now {m.theme === "enps" && m.now > 0 ? `+${m.now}` : m.now}</div>
                  </div>
                  <Delta value={m.delta} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid dash-mid" style={{ marginTop: 16 }}>
        <section className="card rise" style={v(3)}>
          <div className="card-head">
            <div>
              <h3>eNPS, last 6 months</h3>
              <p>Promoters (9–10) minus detractors (0–6). Months below the threshold show as gaps.</p>
            </div>
          </div>
          <TrendChart points={tr.map((t) => ({ label: periodLabel(t.period), value: t.enps, note: t.n ? `${t.n} responses` : undefined }))} min={-50} max={50} unit="enps" height={236} />
        </section>

        <section className="card rise" style={v(4)}>
          <div className="card-head">
            <div>
              <h3>Themes</h3>
              <p>0–100 from 1–5 answers, last 6 months</p>
            </div>
            <span className="kpi-unit">Engagement <b className="tabular" style={{ color: "var(--ink)" }}>{overall.ok ? (overall.engagement ?? "—") : "—"}</b></span>
          </div>
          {!overall.ok ? (
            <HiddenNote reason={overall.reason} threshold={T} />
          ) : (
            <div className="theme-rows">
              {themes.map((t) => {
                const before = prev?.themes[t.theme];
                return (
                  <div key={t.theme} className="theme-row">
                    <span className="t-name">{THEME_LABEL[t.theme]}</span>
                    <Sparkline values={tr.map((p) => p.themes[t.theme] ?? null)} />
                    <span className="t-score">{t.score}</span>
                    <Delta value={before !== undefined ? t.score - before : null} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="card rise" style={{ marginTop: 16, ...v(5) }}>
        <div className="card-head">
          <div>
            <h3>Departments × themes</h3>
            <p>A department under {T} responses is hidden. So is the next-smallest one when it could be worked out by subtraction.</p>
          </div>
          <Link href="/app/results?view=heatmap" className="btn btn-sm hide-sm">Full heatmap <IconArrowRight /></Link>
        </div>
        <Heatmap
          columns={heat.columns}
          themes={themes.map((t) => t.theme)}
          overall={overall.ok ? { group: "Company", hidden: null, n: overall.n, enps: overall.enps?.score ?? null, themes: Object.fromEntries(overall.themes.map((t) => [t.theme, t.score])) } : undefined}
        />
        <div style={{ marginTop: 16 }}><HeatLegend /></div>
      </section>

      <section className="card rise" style={{ marginTop: 16, ...v(6) }}>
        <div className="card-head">
          <div>
            <h3>What people wrote</h3>
            <p>Grouped by theme, shown as written and without names, only for groups of {T} or more.</p>
          </div>
          <Link href="/app/results?view=comments" className="btn btn-sm">All comments <IconArrowRight /></Link>
        </div>
        {commentGroups.length === 0 ? (
          <p className="muted" style={{ fontSize: 13 }}>No comments this month yet.</p>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(240px, 1fr))` }}>
            {commentGroups.map(([theme, list]) => (
              <div key={theme} className="stack" style={{ gap: 8 }}>
                <div className="row between">
                  <span style={{ fontSize: 12.5, fontWeight: 500 }}>{THEME_LABEL[theme]}</span>
                  <span className="muted tabular" style={{ fontSize: 12 }}>{list.length}</span>
                </div>
                {[...new Map(list.map((c) => [c, list.filter((x) => x === c).length])).entries()].slice(0, 2).map(([c, times], i) => (
                  <blockquote key={i} className="comment" style={{ margin: 0, ...v(i) }}>
                    {c}
                    {times > 1 && <span className="muted" style={{ fontSize: 12, marginLeft: 6 }}>· said {times} times</span>}
                  </blockquote>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
