"use client";

import { useEffect, useRef, useState } from "react";

/*
 * The hero: a real check-in playing out, then the lead's digest assembling.
 * Everything is a pure function of `t` (ms into the loop), so the frame is always consistent.
 */

const LOOP = 15500;
const TODAY = "- Finish the HDFC payout export\n- Review Divya's test plan";
const QUERY = "hdfc";
const BLOCKER = "Waiting on HDFC to confirm the payout file format";

// Timeline (ms)
const T = {
  typeToday: [700, 2700],
  tab1: 2900,
  query: [3150, 3650],
  down: 3900,
  pick: 4250,
  tab2: 4700,
  yes: 4950,
  typeBlocker: [5200, 6900],
  unblocker: 7200,
  submit: 7800,
  sent: 8150,
  digest: 8700,
  tick: [8900, 9700],
  newBlocker: 9900,
  plan: 10500,
};

const span = (t: number, [a, b]: number[]) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const typed = (s: string, t: number, r: number[]) => s.slice(0, Math.round(s.length * span(t, r)));

const TASKS = [
  { ref: "TSK-1412", title: "Arrears calculation for mid-month revisions" },
  { ref: "TSK-1440", title: "HDFC bulk payout file export" },
  { ref: "TSK-1431", title: "Bonus run invoice totals mismatch" },
];

const PLAN = [
  { n: "Ananya Rao", t: "Review Arjun's arrears PR, chase HDFC on the file format" },
  { n: "Arjun Shetty", t: "Finish the HDFC payout export", task: "TSK-1440" },
  { n: "Divya Subramanian", t: "Regression run on payslip generation" },
  { n: "Kavya Nair", t: "Data-retention settings page" },
];

function Av({ n, s = 20 }: { n: string; s?: number }) {
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hue = [28, 200, 150, 260, 340, 50, 180, 300][h % 8];
  return (
    <span className="lh-av" style={{ width: s, height: s, color: `hsl(${hue} 70% 82%)`, background: `hsl(${hue} 22% 18%)` }}>
      {n.split(" ").map((w) => w[0]).slice(0, 2).join("")}
    </span>
  );
}

function Key({ k, on }: { k: string; on: boolean }) {
  return <span className={`lh-key${on ? " on" : ""}`}>{k}</span>;
}

export function LandingHero() {
  const [t, setT] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const visible = useRef(true);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setT(LOOP - 2000); return; }
    const el = ref.current;
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; }, { threshold: 0.05 });
    if (el) io.observe(el);
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      if (visible.current && !document.hidden) { acc = (acc + dt) % LOOP; setT(acc); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // Scroll-linked: the stage flattens and the digest rises as the hero scrolls away.
    const onScroll = () => {
      const p = Math.max(0, Math.min(1, window.scrollY / 420));
      el?.style.setProperty("--sp", p.toFixed(3));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener("scroll", onScroll); };
  }, []);

  const today = typed(TODAY, t, T.typeToday);
  const focus = t < T.tab1 ? "today" : t < T.tab2 ? "picker" : t < T.submit ? "blocker" : "none";
  const query = t < T.query[0] ? "" : typed(QUERY, t, T.query);
  const filtered = query ? TASKS.filter((x) => x.title.toLowerCase().includes(query)) : TASKS;
  const hl = t >= T.down ? 0 : -1;
  const picked = t >= T.pick;
  const yes = t >= T.yes;
  const blocker = typed(BLOCKER, t, T.typeBlocker);
  const unblocker = t >= T.unblocker;
  const pressed = t >= T.submit && t < T.submit + 260;
  const sent = t >= T.sent;
  const q1 = true;
  const q2 = today.length > 4;
  const q3 = !yes || blocker.length > 8;
  const progress = sent ? 1 : [q1, q2, q3].filter(Boolean).length / 3;
  const secs = Math.min(41, Math.floor(span(t, [0, T.submit]) * 41));
  const digestOn = t >= T.digest;
  const count = Math.round(span(t, T.tick) * 4);
  const newB = t >= T.newBlocker;
  const planN = t < T.plan ? 0 : Math.min(PLAN.length, 1 + Math.floor((t - T.plan) / 180));

  // Which key is "pressed" right now.
  const keyOn = (k: string) => {
    const at: Record<string, number[]> = { Tab: [T.tab1, T.tab2], "↓": [T.down], "⏎": [T.pick, T.submit], "⌘": [150, T.submit], K: [150] };
    return (at[k] ?? []).some((x) => t >= x && t < x + 320);
  };
  const R = 15;
  const C = 2 * Math.PI * R;

  return (
    <div className="lh" ref={ref} aria-label="A check-in being answered in about forty seconds, then the lead's digest with blockers on top" role="img">
      <div className="lh-stage">
        {/* The check-in */}
        <div className="lh-win lh-checkin">
          <div className="lh-bar">
            <span className="lh-bar-title">Payroll squad · Fri 18 Dec</span>
            <span className="lh-mono">09:41 IST</span>
          </div>
          <div className="lh-body">
            <div className="lh-hello">Morning, Arjun.</div>
            <div className="lh-q done">
              <span className="lh-n">✓</span>
              <div className="lh-qh"><span>What did you do yesterday?</span><span className="lh-prefill">From your plan on Thu</span></div>
              <div className="lh-field">
                <div>- Finished the arrears calculation endpoint</div>
                <div>- Paired with Ananya on the cut-over checklist</div>
              </div>
            </div>
            <div className={`lh-q${q2 ? " done" : ""}`}>
              <span className="lh-n">{q2 ? "✓" : 2}</span>
              <div className="lh-qh"><span>What will you do today?</span></div>
              <div className={`lh-field${focus === "today" ? " focus" : ""}`}>
                {today.split("\n").map((l, i, a) => <div key={i}>{l}{i === a.length - 1 && focus === "today" && <i className="lh-caret" />}</div>)}
                {!today && focus !== "today" && <div className="lh-ph">- Start the HDFC payout export</div>}
              </div>
              <div className={`lh-picker${focus === "picker" ? " focus" : ""}`}>
                <div className="lh-picker-q">
                  <span className="lh-ph">⌕</span>
                  <span>{query || <span className="lh-ph">Pick from your Atlas tasks</span>}{focus === "picker" && <i className="lh-caret" />}</span>
                  {picked && <span className="lh-pill amber">1 linked</span>}
                </div>
                {filtered.slice(0, query ? 1 : 2).map((x, i) => (
                  <div key={x.ref} className={`lh-opt${(picked && x.ref === "TSK-1440") ? " on" : ""}${hl === i && focus === "picker" ? " hl" : ""}`}>
                    <span className="lh-box" />
                    <span className="lh-trunc">{x.title}</span>
                    <span className="lh-mono lh-dim">{x.ref}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className={`lh-q${yes && q3 ? " done" : ""}`}>
              <span className="lh-n">{yes && q3 ? "✓" : 3}</span>
              <div className="lh-qh">
                <span>Anything blocking you?</span>
                <span className="lh-seg"><span className={!yes ? "on" : ""}>Nope</span><span className={yes ? "on red" : ""}>Yes</span></span>
              </div>
              {yes && (
                <div className="lh-blk">
                  <div className={`lh-field${focus === "blocker" ? " focus" : ""}`}>{blocker}{focus === "blocker" && <i className="lh-caret" />}</div>
                  <div className="lh-row">
                    <span className="lh-pill red">Fully blocked</span>
                    <span className={`lh-select${unblocker ? " set" : ""}`}>{unblocker ? <><Av n="Ananya Rao" s={14} />Ananya Rao</> : "Who can unblock this?"}</span>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="lh-foot">
            <span className="lh-ring">
              <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r={R} fill="none" stroke="#2c2c30" strokeWidth="3" /><circle cx="18" cy="18" r={R} fill="none" stroke={progress >= 1 ? "#FFB020" : "#a0a0a8"} strokeWidth="3" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - progress)} /></svg>
              <b>0:{String(secs).padStart(2, "0")}</b>
            </span>
            <span className="lh-foot-t">{sent ? "Sent. See you tomorrow." : progress >= 1 ? "Ready to send" : `${[q1, q2, q3].filter(Boolean).length} of 3 answered`}</span>
            <span className={`lh-send${pressed ? " pressed" : ""}${sent ? " sent" : ""}`}>{sent ? "✓ Sent" : <>Send <span className="lh-k">⏎</span></>}</span>
          </div>
        </div>

        {/* The lead's digest */}
        <div className={`lh-win lh-digest${digestOn ? " on" : ""}`}>
          <div className="lh-bar">
            <span className="lh-bar-title">Digest · Payroll squad</span>
            <span className="lh-mono">11:00 IST</span>
          </div>
          <div className="lh-body">
            <div className="lh-part">
              <span className="lh-big lh-mono">{count}<span className="lh-dim"> of 5</span></span>
              <span className="lh-dim">checked in · Rohan on leave</span>
            </div>
            <div className="lh-meter"><i style={{ width: `${count * 25}%` }} /></div>
            <div className="lh-sec"><span className="lh-red">●</span> Blockers first <span className="lh-dim lh-mono">{newB ? 2 : 1}</span></div>
            <div className="lh-blist">
              {newB && (
                <div className="lh-bi new">
                  <Av n="Arjun Shetty" />
                  <div className="lh-bi-m">
                    <div className="lh-bi-t">Waiting on HDFC to confirm the payout file format</div>
                    <div className="lh-dim lh-sm">Arjun · since today · unblocker <b>Ananya</b></div>
                  </div>
                  <span className="lh-pill red">Blocked</span>
                </div>
              )}
              <div className="lh-bi">
                <Av n="Divya Subramanian" />
                <div className="lh-bi-m">
                  <div className="lh-bi-t">Can&apos;t finish the payout test cases until the file format lands</div>
                  <div className="lh-dim lh-sm">Divya · 5 days · carried over 3×</div>
                </div>
                <span className="lh-pill red">Blocked</span>
              </div>
            </div>
            <div className="lh-sec">Today&apos;s plan</div>
            <div className="lh-plan">
              {PLAN.slice(0, planN).map((p) => (
                <div key={p.n} className="lh-pi">
                  <Av n={p.n} s={16} />
                  <span className="lh-pn">{p.n.split(" ")[0]}</span>
                  <span className="lh-trunc lh-dim">{p.t}</span>
                  {p.task && <span className="lh-mono lh-chip">{p.task}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="lh-keys" aria-hidden="true">
        <Key k="⌘" on={keyOn("⌘")} />
        <Key k="K" on={keyOn("K")} />
        <span className="lh-keys-sep" />
        <Key k="Tab" on={keyOn("Tab")} />
        <Key k="↓" on={keyOn("↓")} />
        <Key k="⏎" on={keyOn("⏎")} />
        <span className="lh-keys-cap">{t < 600 ? "⌘K, check in" : t < T.tab1 ? "typing today's plan" : t < T.tab2 ? "picking an Atlas task" : t < T.submit ? "adding a blocker" : t < T.digest ? "⌘ ⏎ sends" : "the lead's digest, blockers on top"}</span>
      </div>
    </div>
  );
}
