'use client';
import { useEffect, useRef, useState } from 'react';

type Status = 'upcoming' | 'due_soon' | 'filed' | 'verified' | 'overdue';
interface Item { day: number; label: string; short: string; final: Status; title: string }

/** December 2026 for the fictional Kaveri AgroTech. Dates follow the starter rules (to verify). */
const ITEMS: Item[] = [
  { day: 7, label: 'TDS · Nov', short: 'TDS', final: 'verified', title: 'TDS deposit for November' },
  { day: 15, label: 'Adv. tax · Q3', short: 'ADV', final: 'verified', title: 'Advance tax, third instalment' },
  { day: 15, label: 'ESI · Nov', short: 'ESI', final: 'verified', title: 'ESI contribution for November' },
  { day: 15, label: 'PF · Nov', short: 'PF', final: 'filed', title: 'EPF contribution + ECR for November' },
  { day: 20, label: 'PT KA · Nov', short: 'PT', final: 'due_soon', title: 'Professional tax, Karnataka, for November' },
  { day: 31, label: 'PT MH · Nov', short: 'PT', final: 'upcoming', title: 'Professional tax, Maharashtra, for November' },
];
const PF = 3;
const LEAD = 1; // 1 Dec 2026 is a Tuesday; the grid starts on Monday
const DAYS = 31;
const TODAY = 14;

const LABEL: Record<Status, string> = { upcoming: 'Upcoming', due_soon: 'Due soon', filed: 'Filed', verified: 'Verified', overdue: 'Overdue' };

/**
 * The hero's live product moment: obligations slot into their days, settle into
 * their statuses, then November's PF gets stamped "Filed" with its challan.
 */
export function HeroCalendar() {
  const [shown, setShown] = useState(0);
  const [settled, setSettled] = useState(false);
  const [stamped, setStamped] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { setShown(ITEMS.length); setSettled(true); setStamped(true); return; }
    const timers: number[] = [];
    ITEMS.forEach((_, i) => timers.push(window.setTimeout(() => setShown(i + 1), 500 + i * 260)));
    timers.push(window.setTimeout(() => setSettled(true), 500 + ITEMS.length * 260 + 350));
    timers.push(window.setTimeout(() => setStamped(true), 500 + ITEMS.length * 260 + 1300));
    return () => timers.forEach(clearTimeout);
  }, []);

  // Scroll-linked depth: the card drifts up and the ledger line slides as the hero scrolls away.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const p = Math.min(1, Math.max(0, window.scrollY / 700));
        el.style.setProperty('--p', p.toFixed(3));
      });
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(raf); };
  }, []);

  const status = (i: number): Status => {
    if (i === PF) return stamped ? 'filed' : settled ? 'due_soon' : 'upcoming';
    return settled ? ITEMS[i].final : 'upcoming';
  };
  const filedCount = ITEMS.filter((_, i) => i < shown && ['filed', 'verified'].includes(status(i))).length;

  const cells = Array.from({ length: 35 }, (_, i) => i - LEAD + 1);
  return (
    <div className="hc" ref={ref} aria-label="Duedate calendar for December 2026, showing a fictional company's filings" role="img">
      <div className="hc-card">
        <div className="hc-top">
          <div>
            <div className="hc-month">December <span>2026</span></div>
            <div className="hc-org">Kaveri AgroTech Pvt Ltd · Karnataka &amp; Maharashtra</div>
          </div>
          <div className="hc-count" aria-hidden>
            <div><b className="num">{shown}</b><span>due</span></div>
            <div><b className="num">{filedCount}</b><span>filed</span></div>
          </div>
        </div>
        <div className="hc-grid" aria-hidden>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="hc-dow">{d}</div>)}
          {cells.map((d, ci) => {
            const valid = d >= 1 && d <= DAYS;
            const here = ITEMS.map((it, i) => ({ it, i })).filter(({ it, i }) => valid && it.day === d && i < shown);
            return (
              <div key={ci} className={`hc-cell ${valid ? '' : 'out'} ${d === TODAY ? 'today' : ''} ${ci % 7 >= 5 ? 'we' : ''}`}>
                <span className="hc-n">{valid ? d : d < 1 ? 30 + d : d - DAYS}</span>
                {here.map(({ it, i }) => (
                  <span key={i} className={`hc-entry s-${status(i)} ${i === PF && stamped ? 'pf' : ''}`} title={it.title}>
                    <span className="full">{it.label}</span><span className="short">{it.short}</span>
                  </span>
                ))}
                {d === 15 && stamped && <span className="hc-stamp">Filed · challan 0510308…</span>}
              </div>
            );
          })}
        </div>
        <div className={`hc-ledger ${stamped ? 'on' : ''}`} aria-hidden>
          <span className="hc-tick">✓</span>
          <span className="hc-l-main"><b>EPF contribution + ECR</b> · November 2026</span>
          <span className="hc-l-meta">Meera Iyer · filed 14 Dec · <span className="mono">TRRN 0510308…</span></span>
          <span className="hc-l-status">{LABEL.filed}, on time</span>
        </div>
      </div>
      <div className="hc-caption">Fictional demo company. Dates come from the starter rules, which are marked “to verify”.</div>
    </div>
  );
}
