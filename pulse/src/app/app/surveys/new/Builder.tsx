"use client";

import { useMemo, useState } from "react";
import { createSurveyAction } from "@/app/actions";

interface Q { id: string; theme: string; themeLabel: string; kind: string; text: string; hindi: boolean; custom: boolean }

const KIND_LABEL: Record<string, string> = { scale5: "1–5", nps: "0–10", single: "choice", multi: "multi", text: "text" };
const TEMPLATES: Record<string, { title: string; cadence: string; duration: number; pick: (qs: Q[], def: string[]) => string[] }> = {
  pulse: { title: "Fortnightly pulse", cadence: "biweekly", duration: 7, pick: (_q, def) => def },
  enps: { title: "Quarterly eNPS", cadence: "quarterly", duration: 14, pick: () => ["lib-enps", "lib-enps-why"] },
  custom: { title: "Return-to-office plan", cadence: "once", duration: 10, pick: () => ["lib-hybrid-1", "lib-hybrid-4", "lib-wellbeing-2", "lib-general-1"] },
};

export function Builder({ questions, defaultSet, departments, today, tomorrow }: { questions: Q[]; defaultSet: string[]; departments: string[]; today: string; tomorrow: string }) {
  const [kind, setKind] = useState<"pulse" | "enps" | "custom">("pulse");
  const [title, setTitle] = useState(TEMPLATES.pulse.title);
  const [cadence, setCadence] = useState(TEMPLATES.pulse.cadence);
  const [duration, setDuration] = useState(TEMPLATES.pulse.duration);
  const [picked, setPicked] = useState<string[]>(defaultSet);
  const [theme, setTheme] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [audience, setAudience] = useState<string[]>([]);
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const themes = useMemo(() => [...new Map(questions.map((q) => [q.theme, q.themeLabel]))], [questions]);
  const shown = questions.filter((q) => (theme === "all" || q.theme === theme) && (!search || q.text.toLowerCase().includes(search.toLowerCase())));
  const scaleCount = picked.filter((id) => byId.get(id)?.kind !== "text").length;
  const seconds = picked.reduce((s, id) => s + (byId.get(id)?.kind === "text" ? 20 : 7), 0);

  const applyKind = (k: "pulse" | "enps" | "custom") => {
    setKind(k);
    setTitle(TEMPLATES[k].title);
    setCadence(TEMPLATES[k].cadence);
    setDuration(TEMPLATES[k].duration);
    setPicked(TEMPLATES[k].pick(questions, defaultSet));
  };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const move = (i: number, d: number) => setPicked((p) => { const n = [...p]; const j = i + d; if (j < 0 || j >= n.length) return p; [n[i], n[j]] = [n[j], n[i]]; return n; });

  return (
    <form action={createSurveyAction} className="grid side-grid">
      <div className="stack">
        <div className="card rise">
          <div className="card-head"><h3><span className="muted tabular">1</span>&nbsp; What kind of survey?</h3></div>
          <div className="row wrap">
            {(["pulse", "enps", "custom"] as const).map((k) => (
              <button type="button" key={k} className="chip" aria-pressed={kind === k} onClick={() => applyKind(k)}>
                {k === "pulse" ? "Pulse (rotating 3–5 questions)" : k === "enps" ? "eNPS only" : "Custom one-off"}
              </button>
            ))}
          </div>
          <input type="hidden" name="kind" value={kind} />
          <div className="grid g-2" style={{ marginTop: 14 }}>
            <div className="field"><label className="label" htmlFor="title">Title</label><input className="input" id="title" name="title" value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
            <div className="field">
              <label className="label" htmlFor="cadence">Repeats</label>
              <select className="select" id="cadence" name="cadence" value={cadence} onChange={(e) => setCadence(e.target.value)}>
                <option value="once">Once</option><option value="weekly">Every week</option><option value="biweekly">Every 2 weeks</option><option value="every4weeks">Every 4 weeks</option><option value="quarterly">Every quarter</option>
              </select>
            </div>
          </div>
        </div>

        <div className="card rise" style={{ ["--i" as string]: 1 } as React.CSSProperties}>
          <div className="card-head">
            <h3><span className="muted tabular">2</span>&nbsp; Pick questions</h3>
            <span className="muted" style={{ fontSize: 12 }}>{questions.length} in the library</span>
          </div>
          <div className="row wrap" style={{ marginBottom: 12 }}>
            <input className="input" placeholder="Search questions" value={search} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 240 }} />
            <button type="button" className="chip" aria-pressed={theme === "all"} onClick={() => setTheme("all")}>All</button>
            {themes.map(([t, l]) => (<button type="button" key={t} className="chip" aria-pressed={theme === t} onClick={() => setTheme(t)}>{l}</button>))}
          </div>
          <div className="stack" style={{ gap: 6, maxHeight: 520, overflowY: "auto", paddingRight: 4 }}>
            {shown.map((q) => {
              const on = picked.includes(q.id);
              return (
                <button type="button" key={q.id} onClick={() => toggle(q.id)} className="card card-tight" style={{ textAlign: "left", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", borderColor: on ? "var(--line)" : "transparent", background: on ? "var(--surface-2)" : "transparent", boxShadow: "none", padding: "10px 12px", transition: "background 150ms, border-color 150ms" }} aria-pressed={on}>
                  <span style={{ width: 18, height: 18, borderRadius: 5, border: "1.5px solid", borderColor: on ? "var(--ink)" : "var(--border-strong)", background: on ? "var(--ink)" : "var(--surface)", color: "#fff", display: "grid", placeItems: "center", fontSize: 12, flex: "none" }}>{on ? "✓" : ""}</span>
                  <span style={{ flex: 1 }}>{q.text}</span>
                  <span className="badge">{q.themeLabel}</span>
                  <span className="badge">{KIND_LABEL[q.kind]}</span>
                  {q.hindi && <span className="badge" title="Has Hindi text" lang="hi">हि</span>}
                  {q.custom && <span className="badge badge-warn">Yours</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="stack">
        <div className="card rise" style={{ ["--i" as string]: 2 } as React.CSSProperties}>
          <div className="card-head"><h3><span className="muted tabular">3</span>&nbsp; Order</h3><span className="muted" style={{ fontSize: 12 }}>~{Math.max(30, seconds)} seconds</span></div>
          {kind === "pulse" && scaleCount > 6 && <div className="notice notice-warn" style={{ marginBottom: 10 }}>Pulses work best with 3–5 rated questions. Short and frequent beats long and yearly.</div>}
          {picked.length === 0 ? <div className="empty">No questions yet.</div> : (
            <ol className="stack" style={{ gap: 6, margin: 0, paddingLeft: 0, listStyle: "none" }}>
              {picked.map((id, i) => {
                const q = byId.get(id);
                if (!q) return null;
                return (
                  <li key={id} className="row" style={{ gap: 8, fontSize: 13, padding: "6px 8px", borderRadius: 10, background: "var(--surface-subtle)" }}>
                    <input type="hidden" name="questionIds" value={id} />
                    <span className="muted tabular" style={{ width: 18 }}>{i + 1}</span>
                    <span style={{ flex: 1, lineHeight: 1.35 }}>{q.text}</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggle(id)} aria-label="Remove">✕</button>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        <div className="card rise" style={{ ["--i" as string]: 3 } as React.CSSProperties}>
          <div className="card-head"><h3><span className="muted tabular">4</span>&nbsp; Who and when</h3></div>
          <div className="stack">
            <div>
              <span className="label">Audience</span>
              <div className="row wrap">
                <button type="button" className="chip" aria-pressed={audience.length === 0} onClick={() => setAudience([])}>Everyone</button>
                {departments.map((d) => (
                  <button type="button" key={d} className="chip" aria-pressed={audience.includes(d)} onClick={() => setAudience((a) => (a.includes(d) ? a.filter((x) => x !== d) : [...a, d]))}>{d}</button>
                ))}
              </div>
              {audience.map((d) => (<input key={d} type="hidden" name="departments" value={d} />))}
              <p className="hint">Results still need 5 responses per group, whoever you send to. Two surveys in the same month are each checked on their own.</p>
            </div>
            <div className="grid g-2" style={{ gap: 10 }}>
              <div className="field"><label className="label" htmlFor="opensAt">Opens on</label><input className="input" type="date" id="opensAt" name="opensAt" defaultValue={tomorrow} min={today} /></div>
              <div className="field"><label className="label" htmlFor="durationDays">Open for (days)</label><input className="input" type="number" id="durationDays" name="durationDays" value={duration} min={1} max={60} onChange={(e) => setDuration(Number(e.target.value))} /></div>
            </div>
            <div className="divider" style={{ margin: "4px 0" }} />
            <div className="row wrap">
              <button className="btn btn-primary" name="action" value="open" type="submit" disabled={!picked.length}>Send now</button>
              <button className="btn" name="action" value="schedule" type="submit" disabled={!picked.length}>Schedule</button>
              <button className="btn btn-ghost" name="action" value="draft" type="submit" disabled={!picked.length}>Save draft</button>
            </div>
            <p className="hint">“Send now” emails everyone a single-use link. In the local demo, the emails land in the Outbox.</p>
          </div>
        </div>
      </div>
    </form>
  );
}
