import Link from "next/link";
import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { breakdown, groupResults, latestPeriod, surveysForPeriod, trend, type BreakdownBy } from "@/lib/results";
import { responseRate } from "@/lib/surveys";
import { SCORED_THEMES, THEME_LABEL, questionText } from "@/lib/library";
import { TENURE_BANDS, type GroupFilters } from "@/lib/anonymity";
import type { TenureBand, Theme } from "@/lib/db/types";
import { periodLabel } from "@/lib/util";
import { Delta, HiddenNote, PageHead } from "@/components/ui";
import { EnpsGauge, Heatmap, HeatLegend, Sparkline, TrendChart } from "@/components/charts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Results" };

type SP = Record<string, string | undefined>;

export default async function ResultsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { org } = await requireSession(["owner", "admin", "leadership"]);
  const store = getStore();
  const all = await store.all("surveys", { orgId: org.id });
  const people = await store.all("people", { orgId: org.id });
  const departments = [...new Set(people.map((p) => p.department))].sort();
  const locations = [...new Set(people.map((p) => p.location))].sort();

  const pulsePeriods = [...new Set(all.filter((s) => (s.kind === "pulse" || s.kind === "enps") && s.status !== "draft" && s.status !== "scheduled").map((s) => s.period))].sort().reverse();
  const others = all.filter((s) => s.kind !== "pulse" && s.kind !== "enps" && s.status !== "draft");

  const latest = (await latestPeriod(org.id)) ?? pulsePeriods[0];
  const surveyParam = sp.survey;
  const period = sp.period && pulsePeriods.includes(sp.period) ? sp.period : latest;
  const single = surveyParam ? all.find((s) => s.id === surveyParam) : undefined;
  const ids = single ? [single.id] : period ? (await surveysForPeriod(org.id, period)).map((s) => s.id) : [];
  const scopeLabel = single ? single.title : period ? `${periodLabel(period, true)} pulse` : "No surveys yet";

  const filters: GroupFilters = {
    department: sp.department || undefined,
    location: sp.location || undefined,
    tenureBand: (TENURE_BANDS.includes(sp.tenure as TenureBand) ? sp.tenure : undefined) as TenureBand | undefined,
  };
  const view = sp.view ?? "overview";
  const by = (["department", "location", "tenureBand"].includes(sp.by ?? "") ? sp.by : "department") as BreakdownBy;

  const [res, heat, rate, tr] = await Promise.all([
    groupResults(org.id, ids, filters),
    breakdown(org.id, ids, by, filters),
    responseRate(org.id, ids),
    single || !period ? Promise.resolve([]) : trend(org.id, period, 6, filters),
  ]);
  const prev = tr.at(-2);
  const keep = (extra: SP) => {
    const q = new URLSearchParams();
    const merged = { ...sp, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v) q.set(k, v);
    return `/app/results?${q.toString()}`;
  };
  const filterCount = Object.values(filters).filter(Boolean).length;
  const kw = (sp.q ?? "").trim().toLowerCase();
  const comments = res.ok ? res.comments.filter((c) => !kw || c.text.toLowerCase().includes(kw)) : [];
  const commentsByTheme = new Map<Theme, typeof comments>();
  for (const c of comments) commentsByTheme.set(c.theme, [...(commentsByTheme.get(c.theme) ?? []), c]);

  return (
    <>
      <PageHead title="Results" sub={<>{scopeLabel}. Filters can be combined; any group under {heat.threshold} responses, or one that would reveal a smaller group, shows nothing.</>} />

      <form className="card card-tight rise" method="get" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 16 }}>
        <input type="hidden" name="view" value={view} />
        <div className="field" style={{ minWidth: 200 }}>
          <label className="label" htmlFor="scope">Survey</label>
          <select className="select" id="scope" name={single ? "survey" : "period"} defaultValue={single ? single.id : period} disabled={false}>
            {single ? (
              <>
                {others.map((s) => (<option key={s.id} value={s.id}>{s.title}</option>))}
              </>
            ) : (
              pulsePeriods.map((p) => (<option key={p} value={p}>{periodLabel(p, true)} pulse</option>))
            )}
          </select>
        </div>
        <div className="field" style={{ minWidth: 160 }}>
          <label className="label" htmlFor="department">Department</label>
          <select className="select" id="department" name="department" defaultValue={filters.department ?? ""}>
            <option value="">All departments</option>
            {departments.map((d) => (<option key={d}>{d}</option>))}
          </select>
        </div>
        <div className="field" style={{ minWidth: 140 }}>
          <label className="label" htmlFor="location">Location</label>
          <select className="select" id="location" name="location" defaultValue={filters.location ?? ""}>
            <option value="">All locations</option>
            {locations.map((d) => (<option key={d}>{d}</option>))}
          </select>
        </div>
        <div className="field" style={{ minWidth: 130 }}>
          <label className="label" htmlFor="tenure">Tenure</label>
          <select className="select" id="tenure" name="tenure" defaultValue={filters.tenureBand ?? ""}>
            <option value="">Any tenure</option>
            {TENURE_BANDS.map((d) => (<option key={d}>{d}</option>))}
          </select>
        </div>
        <button className="btn btn-ink" type="submit">Apply</button>
        {filterCount > 0 && <Link className="btn btn-ghost" href={keep({ department: undefined, location: undefined, tenure: undefined })}>Clear filters</Link>}
        <div style={{ marginLeft: "auto" }} className="row wrap">
          <span className="muted" style={{ fontSize: 12 }}>Other surveys:</span>
          {single && <Link className="chip" href={`/app/results?view=${view}`}>Monthly pulse</Link>}
          {others.map((s) => (
            <Link key={s.id} className="chip" aria-pressed={single?.id === s.id} href={`/app/results?survey=${s.id}&view=${view}`}>{s.title.replace("Onboarding · ", "")}</Link>
          ))}
        </div>
      </form>

      <div className="underline-tabs" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <div className="row" style={{ gap: 20 }}>
          {[["overview", "Overview"], ["heatmap", "Heatmap"], ["comments", "Comments"], ["questions", "Questions"]].map(([v, l]) => (
            <Link key={v} href={keep({ view: v })} aria-current={view === v ? "page" : undefined}>{l}</Link>
          ))}
        </div>
        <div className="row hide-sm" style={{ fontSize: 12.5, gap: 8 }}>
          <span className="muted">Response rate</span>
          <strong className="tabular">{rate.rate}%</strong>
          <span className="muted tabular">{rate.responded}/{rate.invited}</span>
          {res.ok && <span className="badge">{res.n} responses in this group</span>}
        </div>
      </div>

      {view === "heatmap" ? (
        <div className="card rise">
          <div className="card-head">
            <h3>Themes by {by === "tenureBand" ? "tenure" : by}</h3>
            <div className="tabs">
              {[["department", "Department"], ["location", "Location"], ["tenureBand", "Tenure"]].map(([v, l]) => (
                <Link key={v} href={keep({ by: v })} aria-current={by === v ? "page" : undefined}>{l}</Link>
              ))}
            </div>
          </div>
          {!heat.overall.ok ? (
            <HiddenNote reason={heat.overall.reason} threshold={heat.threshold} />
          ) : (
            <>
              <Heatmap
                columns={heat.columns}
                themes={SCORED_THEMES.filter((t) => heat.overall.ok && heat.overall.themes.some((x) => x.theme === t))}
                overall={{ group: filterCount ? "This group" : "Company", hidden: null, n: heat.overall.n, enps: heat.overall.enps?.score ?? null, themes: Object.fromEntries(heat.overall.themes.map((t) => [t.theme, t.score])) }}
              />
              <div style={{ marginTop: 14 }}><HeatLegend /></div>
              <p className="muted" style={{ fontSize: 12.5, marginTop: 10, maxWidth: 760 }}>
                When the hidden groups in a row add up to fewer than {heat.threshold} responses, the next-smallest group is hidden as well, so nobody can work out the small group by subtracting the others from the total. You can change this in Settings.
              </p>
            </>
          )}
        </div>
      ) : !res.ok ? (
        <HiddenNote reason={res.reason} threshold={heat.threshold} />
      ) : view === "comments" ? (
        <div className="card rise">
          <div className="card-head">
            <h3>Comments ({comments.length})</h3>
            <form method="get" className="row">
              {Object.entries(sp).filter(([k]) => k !== "q").map(([k, v]) => (<input key={k} type="hidden" name={k} value={v} />))}
              <input className="input" name="q" placeholder="Filter by keyword, e.g. Wi-Fi" defaultValue={sp.q} style={{ width: 240 }} />
              <button className="btn">Filter</button>
            </form>
          </div>
          <p className="muted" style={{ fontSize: 12.5, marginBottom: 14 }}>Shown as written, without names, newest period first. Comments only appear once a group has {heat.threshold} or more responses.</p>
          {comments.length === 0 ? <div className="empty">No comments{kw ? ` mention “${sp.q}”` : " yet"}.</div> : (
            <div className="grid g-2">
              {[...commentsByTheme].map(([theme, list]) => (
                <div key={theme} className="stack" style={{ gap: 8 }}>
                  <div className="eyebrow">{THEME_LABEL[theme]} · {list.length}</div>
                  {list.map((c, i) => (
                    <div key={i} className="comment" style={{ ["--i" as string]: i } as CSSProperties}>
                      “{c.text}”
                      <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>{c.question} · {periodLabel(c.period, true)}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : view === "questions" ? (
        <div className="stack">
          {res.questions.map((q, i) => {
            const total = q.distribution.reduce((s, d) => s + d.count, 0) || 1;
            return (
              <div key={q.questionId} className="card rise" style={{ ["--i" as string]: i } as CSSProperties}>
                <div className="row between" style={{ marginBottom: 10, alignItems: "flex-start" }}>
                  <div>
                    <div className="eyebrow">{THEME_LABEL[q.theme]} · {q.kind === "scale5" ? "1–5 scale" : q.kind === "nps" ? "0–10" : q.kind}</div>
                    <div style={{ fontWeight: 600, marginTop: 4 }}>{questionText(q, "en", org.name)}</div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    {q.score !== null && <div className="kpi-value" style={{ fontSize: 22 }}>{q.score}</div>}
                    {q.enps && <div className="kpi-value" style={{ fontSize: 22 }}>{q.enps.score > 0 ? "+" : ""}{q.enps.score}</div>}
                    <div className="muted" style={{ fontSize: 12 }}>{q.answered} answered</div>
                  </div>
                </div>
                {q.kind !== "text" && (
                  <div className="row" style={{ gap: 4, alignItems: "flex-end", height: 56 }}>
                    {q.distribution.map((d) => (
                      <div key={d.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }} title={`${d.label}: ${d.count}`}>
                        <div style={{ width: "100%", height: Math.max(3, (d.count / total) * 44), borderRadius: 5, background: "var(--rose)", opacity: 0.18 + (d.count / total) * 1.4 }} />
                        <span className="muted" style={{ fontSize: 10.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{d.label}</span>
                      </div>
                    ))}
                  </div>
                )}
                {q.kind === "text" && <span className="muted" style={{ fontSize: 12.5 }}>Free text: see Comments.</span>}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid g-3">
          <div className="card rise" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="card-head" style={{ marginBottom: 0 }}><h3>eNPS</h3><Delta value={res.enps && prev?.enps != null ? res.enps.score - prev.enps : null} /></div>
            <div style={{ display: "grid", placeItems: "center" }}><EnpsGauge score={res.enps?.score ?? null} size={220} caption={res.enps ? `${res.enps.n} answers` : "Not enough answers"} /></div>
            {res.enps && <span className="muted tabular" style={{ fontSize: 12, textAlign: "center" }}>{res.enps.promoters} promoters · {res.enps.passives} passives · {res.enps.detractors} detractors</span>}
          </div>
          <div className="card span-2 rise" style={{ ["--i" as string]: 1 } as CSSProperties}>
            <div className="card-head"><h3>Theme scores</h3><span className="muted" style={{ fontSize: 12 }}>0–100, from 1–5 answers · % favourable</span></div>
            <div className="theme-rows">
              {res.themes.map((t) => {
                const before = prev?.themes[t.theme];
                return (
                  <div key={t.theme} className="theme-row" style={{ gridTemplateColumns: "minmax(0,1fr) 88px 64px 36px 48px" }}>
                    <span className="t-name">{THEME_LABEL[t.theme]}</span>
                    <Sparkline values={tr.map((p) => p.themes[t.theme] ?? null)} />
                    <span className="muted tabular" style={{ fontSize: 12, textAlign: "right" }}>{t.favourable}% fav.</span>
                    <span className="t-score">{t.score}</span>
                    <Delta value={before !== undefined ? t.score - before : null} />
                  </div>
                );
              })}
            </div>
          </div>
          {tr.length > 0 && (
            <div className="card span-2 rise" style={{ ["--i" as string]: 2 } as CSSProperties}>
              <div className="card-head"><h3>eNPS trend{filterCount ? " for this group" : ""}</h3><span className="muted" style={{ fontSize: 12 }}>Hidden periods show as gaps</span></div>
              <TrendChart points={tr.map((t) => ({ label: periodLabel(t.period), value: t.enps }))} min={-50} max={50} unit="enps" />
            </div>
          )}
          {tr.length > 0 && (
            <div className="card rise" style={{ ["--i" as string]: 3 } as CSSProperties}>
              <div className="card-head"><h3>Engagement trend</h3></div>
              <TrendChart points={tr.map((t) => ({ label: periodLabel(t.period), value: t.engagement }))} min={40} max={90} height={200} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
