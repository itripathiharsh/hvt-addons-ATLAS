"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { submitAnswer, type AnswerState } from "@/app/actions";
import { Icon, Kbd } from "./ui";
import { ModKey } from "./nav";

export interface AnswerFormProps {
  checkinId: string;
  token?: string;
  personFirst: string;
  teamName: string;
  dayLabel: string;
  lockLabel: string;
  locked: boolean;
  alreadySubmitted: boolean;
  questions: { id: string; label: string }[];
  moodEnabled: boolean;
  initial: { yesterday: string; today: string; extra: Record<string, string>; mood: number | null; todayTasks: string[]; yesterdayTasks: string[] };
  prefilledFrom: string | null;
  tasks: { ref: string; title: string; project_ref: string | null; project_name: string | null }[];
  yesterdayOptions: { ref: string; title: string }[];
  carried: { id: string; text: string; severity: "slow" | "blocked"; age: number; unblocker: string | null }[];
  teammates: { id: string; name: string }[];
  blocker: { text: string; severity: "slow" | "blocked"; unblocker: string; project: string } | null;
  doneHref: string;
  inApp?: boolean;
}

const MOODS = ["Rough", "Meh", "Okay", "Good", "Great"];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function AnswerForm(p: AnswerFormProps) {
  const [state, action, pending] = useActionState<AnswerState | null, FormData>(submitAnswer, null);
  const [editing, setEditing] = useState(true);
  const [yesterday, setYesterday] = useState(p.initial.yesterday);
  const [today, setToday] = useState(p.initial.today);
  const [mood, setMood] = useState<number | null>(p.initial.mood);
  const [picked, setPicked] = useState<string[]>(p.initial.todayTasks);
  const [doneY, setDoneY] = useState<string[]>(p.initial.yesterdayTasks.length ? p.initial.yesterdayTasks : p.yesterdayOptions.map((t) => t.ref));
  const [query, setQuery] = useState("");
  const [hl, setHl] = useState(0);
  const [hasBlocker, setHasBlocker] = useState(Boolean(p.blocker?.text));
  const [bText, setBText] = useState(p.blocker?.text ?? "");
  const [still, setStill] = useState<Record<string, boolean>>(Object.fromEntries(p.carried.map((c) => [c.id, true])));
  const [elapsed, setElapsed] = useState(0);
  const [took, setTook] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const todayRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (state?.ok) { setTook(elapsed); setEditing(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  useEffect(() => {
    if (!editing) return;
    // Yesterday is prefilled, so the cursor starts in "today".
    const el = todayRef.current;
    if (el) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length); }
  }, [editing]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return p.tasks.filter((t) => !q || t.title.toLowerCase().includes(q) || t.ref.toLowerCase().includes(q) || (t.project_name ?? "").toLowerCase().includes(q));
  }, [p.tasks, query]);
  useEffect(() => setHl(0), [query]);

  const projects = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of p.tasks) if (t.project_ref) m.set(t.project_ref, t.project_name ?? t.project_ref);
    return [...m.entries()];
  }, [p.tasks]);
  const defaultProject = p.blocker?.project || p.tasks.find((t) => picked.includes(t.ref))?.project_ref || "";

  const q1 = yesterday.trim().length > 0;
  const q2 = today.trim().length > 0 || picked.length > 0;
  const q3 = !hasBlocker || bText.trim().length > 0;
  const parts = [q1, q2, q3];
  const progress = parts.filter(Boolean).length / parts.length;
  const ready = q2;
  const R = 17;
  const C = 2 * Math.PI * R;

  const togglePick = (ref: string) => setPicked((x) => (x.includes(ref) ? x.filter((r) => r !== ref) : [...x, ref]));

  if (!editing && state?.ok) {
    return (
      <div className="done-wrap enter">
        <div className="done-check"><Icon name="check" size={22} stroke={2.4} /></div>
        <div className="overline">{p.teamName} · {p.dayLabel}</div>
        <h1 className="ans-hello">{state.first ? <>Done in {fmt(took)}.</> : <>Updated.</>} See you tomorrow, {p.personFirst}.</h1>
        <p className="t-body" style={{ maxWidth: 480, margin: "8px 0 0" }}>
          {state.blocker ? "Your blocker is on the board, and the person who can unblock it has been told. " : ""}
          {state.locked ? (state.first ? `Answers lock at ${p.lockLabel}, so any change from here on shows as edited.` : `This was after the ${p.lockLabel} lock, so it shows as edited.`) : `You can change it until ${p.lockLabel}.`}
        </p>
        <div className="row wrap" style={{ marginTop: 28, gap: 8 }}>
          <a className="btn btn-primary" href={p.doneHref}>See today&apos;s standup<Icon name="arrow" size={14} /></a>
          <button className="btn" onClick={() => setEditing(true)}><Icon name="pen" size={14} />Edit answer</button>
        </div>
      </div>
    );
  }

  return (
    <form
      ref={formRef}
      action={action}
      className="ans"
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          if (ready) formRef.current?.requestSubmit();
        }
      }}
    >
      <input type="hidden" name="checkin_id" value={p.checkinId} />
      {p.token && <input type="hidden" name="token" value={p.token} />}

      <div className="enter" style={{ marginBottom: 20 }}>
        <div className="overline">{p.teamName} · {p.dayLabel}</div>
        <h1 className="ans-hello">Morning, {p.personFirst}.</h1>
        <div className="row wrap t-sm t-2" style={{ gap: 8 }}>
          <span>{p.alreadySubmitted ? "You've checked in. Change anything you like." : "Three questions, about a minute."}</span>
          {p.locked ? <span className="pill pill-amber">Locked at {p.lockLabel} · edits are marked</span> : <span className="t-3">Editable until {p.lockLabel}.</span>}
        </div>
      </div>

      {state?.error && <div className="alert" role="alert" style={{ marginBottom: 16 }}>{state.error}</div>}

      {p.carried.length > 0 && (
        <div className="enter" style={{ marginBottom: 12 }}>
          {p.carried.map((c) => (
            <div key={c.id} className={`carried${still[c.id] ? "" : " cleared"}`}>
              <input type="hidden" name="carried" value={c.id} />
              <div className="grow">
                <div className="t-xs mono" style={{ color: still[c.id] ? "var(--red)" : "var(--green)" }}>Still blocked? · open {c.age} day{c.age === 1 ? "" : "s"}{c.unblocker ? ` · ${c.unblocker} is on it` : ""}</div>
                <div className="t-sm" style={{ marginTop: 3 }}>{c.text}</div>
              </div>
              <label className="row t-sm" style={{ gap: 8, cursor: "pointer", flex: "none" }}>
                <span className="t-2">{still[c.id] ? "Yes" : "Resolved"}</span>
                <span className="switch">
                  <input type="checkbox" name={`still_${c.id}`} checked={still[c.id]} onChange={(e) => setStill((s) => ({ ...s, [c.id]: e.target.checked }))} aria-label={`Still blocked: ${c.text}`} />
                  <span />
                </span>
              </label>
            </div>
          ))}
        </div>
      )}

      <section className={`q enter enter-2${q1 ? " done" : ""}`}>
        <span className="q-n">{q1 ? <Icon name="check" size={12} stroke={2.6} /> : 1}</span>
        <div className="q-head">
          <label htmlFor="yesterday" className="q-label">What did you do yesterday?</label>
          {p.prefilledFrom && yesterday === p.initial.yesterday && <span className="prefill"><Icon name="history" size={12} />From your plan on {p.prefilledFrom}</span>}
        </div>
        <textarea id="yesterday" name="yesterday" className="textarea" value={yesterday} onChange={(e) => setYesterday(e.target.value)} placeholder="- Shipped the arrears endpoint" rows={3} />
        {p.yesterdayOptions.length > 0 && (
          <div className="row wrap" style={{ gap: 6, marginTop: 10 }}>
            <span className="t-xs t-3">Planned tasks, tick what got done</span>
            {p.yesterdayOptions.map((t) => (
              <label key={t.ref} className={`opt opt-inline${doneY.includes(t.ref) ? " on" : ""}`}>
                <input type="checkbox" name="task_yesterday" value={t.ref} checked={doneY.includes(t.ref)} onChange={() => setDoneY((x) => (x.includes(t.ref) ? x.filter((r) => r !== t.ref) : [...x, t.ref]))} />
                <span className="box" />
                <span className="t-xs">{t.title}</span>
              </label>
            ))}
          </div>
        )}
      </section>

      <section className={`q enter enter-3${q2 ? " done" : ""}`}>
        <span className="q-n">{q2 ? <Icon name="check" size={12} stroke={2.6} /> : 2}</span>
        <div className="q-head">
          <label htmlFor="today" className="q-label">What will you do today?</label>
          <span className="q-hint">- bullets, `code` and links work</span>
        </div>
        <textarea ref={todayRef} id="today" name="today" className="textarea" value={today} onChange={(e) => setToday(e.target.value)} placeholder="- Start the HDFC payout export" rows={3} />
        {p.tasks.length > 0 && (
          <div className="picker">
            <div className="picker-head">
              <Icon name="search" size={14} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Pick from your Atlas tasks"
                aria-label="Filter your Atlas tasks"
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(filtered.length - 1, h + 1)); }
                  else if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(0, h - 1)); }
                  else if (e.key === "Enter" && !(e.metaKey || e.ctrlKey)) { e.preventDefault(); const t = filtered[hl]; if (t) togglePick(t.ref); }
                  else if (e.key === "Escape") { setQuery(""); }
                }}
              />
              {picked.length > 0 ? <span className="pill pill-amber num">{picked.length} linked</span> : <span className="kbds hide-sm"><Kbd>↑</Kbd><Kbd>↓</Kbd><Kbd>⏎</Kbd></span>}
            </div>
            <div className="picker-list" role="listbox" aria-label="Your Atlas tasks" aria-multiselectable="true">
              {filtered.map((t, i) => (
                <label key={t.ref} className={`opt${picked.includes(t.ref) ? " on" : ""}${i === hl ? " hl" : ""}`} onMouseMove={() => setHl(i)}>
                  <input type="checkbox" name="task_today" value={t.ref} checked={picked.includes(t.ref)} onChange={() => togglePick(t.ref)} tabIndex={-1} />
                  <span className="box" />
                  <span className="grow trunc">{t.title}</span>
                  {t.project_name && <span className="proj hide-sm">{t.project_name}</span>}
                  <span className="ref">{t.ref}</span>
                </label>
              ))}
              {filtered.length === 0 && <div className="t-sm t-3" style={{ padding: "8px 10px" }}>No task matches “{query}”.</div>}
            </div>
          </div>
        )}
      </section>

      <section className={`q enter enter-4${q3 ? " done" : ""}`}>
        <span className="q-n">{q3 ? <Icon name="check" size={12} stroke={2.6} /> : 3}</span>
        <div className="q-head">
          <span className="q-label" id="q3">Anything blocking you?</span>
          <div className="seg" role="radiogroup" aria-labelledby="q3">
            <label><input type="radio" name="has_blocker" checked={!hasBlocker} onChange={() => setHasBlocker(false)} />Nope</label>
            <label className="danger"><input type="radio" name="has_blocker" checked={hasBlocker} onChange={() => setHasBlocker(true)} />Yes, I&apos;m blocked</label>
          </div>
        </div>
        {hasBlocker && (
          <div className="stack-sm enter">
            <textarea name="blocker_text" className="textarea" value={bText} onChange={(e) => setBText(e.target.value)} placeholder="What's in the way? e.g. Waiting on the bank file format from HDFC" rows={2} autoFocus aria-label="What is blocking you" style={{ minHeight: 64 }} />
            <div className="row wrap" style={{ gap: 8 }}>
              <div className="seg" role="radiogroup" aria-label="Severity">
                <label className="warn"><input type="radio" name="blocker_severity" value="slow" defaultChecked={p.blocker?.severity === "slow"} />Slowing me down</label>
                <label className="danger"><input type="radio" name="blocker_severity" value="blocked" defaultChecked={p.blocker?.severity !== "slow"} />Fully blocked</label>
              </div>
              <select name="blocker_unblocker" className="select select-sm" defaultValue={p.blocker?.unblocker ?? ""} aria-label="Who can unblock this?">
                <option value="">Who can unblock this?</option>
                {p.teammates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
              {projects.length > 0 && (
                <select name="blocker_project" className="select select-sm" defaultValue={defaultProject} key={defaultProject} aria-label="Project">
                  <option value="">No project</option>
                  {projects.map(([ref, name]) => <option key={ref} value={ref}>{name}</option>)}
                </select>
              )}
            </div>
            <div className="t-xs t-3">The person you pick is told straight away. With Atlas connected, a blocker linked to a project counts in that project&apos;s health until it&apos;s resolved.</div>
          </div>
        )}
      </section>

      {p.questions.map((q, i) => (
        <section key={q.id} className="q">
          <span className="q-n">{4 + i}</span>
          <div className="q-head"><label htmlFor={`extra_${q.id}`} className="q-label">{q.label}</label><span className="q-hint">optional</span></div>
          <textarea id={`extra_${q.id}`} name={`extra_${q.id}`} className="textarea" defaultValue={p.initial.extra[q.id] ?? ""} rows={2} style={{ minHeight: 52 }} />
        </section>
      ))}

      {p.moodEnabled && (
        <section className="q">
          <span className="q-n">{4 + p.questions.length}</span>
          <div className="q-head"><span className="q-label" id="mood-l">How&apos;s your day looking?</span><span className="q-hint">optional · only a team average is shown</span></div>
          <div className="moods" role="radiogroup" aria-labelledby="mood-l">
            {MOODS.map((m, i) => (
              <label key={m} className="mood">
                <input type="radio" name="mood" value={i + 1} checked={mood === i + 1} onChange={() => setMood(i + 1)} onClick={() => mood === i + 1 && setMood(null)} />
                <b>{i + 1}</b><span>{m}</span>
              </label>
            ))}
          </div>
        </section>
      )}

      <div className="ans-bar" style={p.inApp ? { left: "var(--bar-left, 0px)" } : undefined}>
        <div className="ans-bar-in">
          <div className="ring" aria-label={`${Math.round(progress * 100)}% answered, ${fmt(elapsed)} elapsed`} role="img">
            <svg viewBox="0 0 40 40">
              <circle cx="20" cy="20" r={R} fill="none" stroke="var(--line-2)" strokeWidth="3" />
              <circle cx="20" cy="20" r={R} fill="none" stroke={progress >= 1 ? "var(--amber)" : "var(--text-2)"} strokeWidth="3" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} />
            </svg>
            <b>{fmt(elapsed)}</b>
          </div>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="t-sm" style={{ fontWeight: 550 }}>{progress >= 1 ? "Ready to send" : `${parts.filter(Boolean).length} of 3 answered`}</div>
            <div className="t-xs t-3 row hint-keys" style={{ gap: 4 }}><span className="kbds"><ModKey /><Kbd>⏎</Kbd></span>to send · <Kbd>Tab</Kbd> next box</div>
          </div>
          <button className="btn btn-primary btn-lg" disabled={pending || !ready} title={ready ? undefined : "Add today's plan first"}>
            {pending ? "Sending…" : p.alreadySubmitted ? "Update" : "Send check-in"}<Kbd>⏎</Kbd>
          </button>
        </div>
      </div>
    </form>
  );
}
