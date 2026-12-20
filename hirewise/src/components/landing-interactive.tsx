'use client';

import { useEffect, useRef, useState } from 'react';

const ease = 'cubic-bezier(0.16, 1, 0.3, 1)';

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

/** Adds .in to every [data-reveal] element when it scrolls into view; children stagger via --i. */
export function RevealRoot() {
  useEffect(() => {
    const els = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
    );
    els.forEach((e) => io.observe(e));
    document.documentElement.classList.add('reveal-ready');
    return () => io.disconnect();
  }, []);
  return null;
}

/** Counts up to `to` the first time it is visible (shows the final value straight away with reduced motion). */
export function Tick({ to, prefix = '', suffix = '', format = 'en-IN' }: { to: number; prefix?: string; suffix?: string; format?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [v, setV] = useState(to);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    setV(0);
    let timer: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      const start = Date.now();
      timer = setInterval(() => {
        const p = Math.min(1, (Date.now() - start) / 1100);
        setV(Math.round(to * (1 - Math.pow(1 - p, 4))));
        if (p >= 1) clearInterval(timer);
      }, 16);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) clearInterval(timer);
      setV(to);
    };
  }, [to]);
  return (
    <span ref={ref} className="tnum">
      {prefix}
      {v.toLocaleString(format)}
      {suffix}
    </span>
  );
}

const ROLES = [
  { t: 'Senior Backend Engineer', m: 'Engineering · Pune or remote', p: '₹28–42 LPA' },
  { t: 'Product Designer', m: 'Design · Bengaluru', p: '₹18–26 LPA' },
  { t: 'Field Operations Lead', m: 'Operations · Coimbatore', p: '₹12–16 LPA' },
];

/**
 * The hero: a careers page for a fictional company (Kaveri Robotics) builds itself, a referral link is
 * shared, and the link turns into an applicant card with the referral credited.
 * Steps: 0 empty · 1 cover · 2 title · 3–5 roles · 6 share sheet · 7 link sent · 8 applicant card.
 */
export function HeroStage() {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced) {
      setStep(8);
      return;
    }
    const timings = [500, 650, 450, 380, 380, 900, 1100, 1300, 4200];
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const run = () => {
      t = setTimeout(() => {
        i = i >= 8 ? 0 : i + 1;
        setStep(i);
        run();
      }, timings[i]);
    };
    run();
    return () => clearTimeout(t);
  }, [reduced]);

  // Scroll-linked: the stage tilts back slightly as the hero scrolls away.
  useEffect(() => {
    if (reduced) return;
    const el = root.current;
    if (!el) return;
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const p = Math.min(1, Math.max(0, window.scrollY / 700));
        el.style.transform = `translateY(${p * -24}px) scale(${1 - p * 0.03})`;
        el.style.opacity = String(1 - p * 0.25);
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [reduced]);

  const show = (n: number) => ({
    opacity: step >= n ? 1 : 0,
    transform: step >= n ? 'none' : 'translateY(8px)',
    transition: `opacity 380ms ${ease}, transform 420ms ${ease}`,
  });

  return (
    <div className="stage" ref={root} aria-label="An example careers page for a fictional company, Kaveri Robotics, being built, then a referral turning into an applicant" role="img">
      <div className="browser">
        <div className="browser-bar">
          <span className="dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="url">kaveri.hirewise.app</span>
        </div>
        <div className="kv-page">
          <div className="kv-cover" style={{ ...show(1), transform: step >= 1 ? 'none' : 'scale(0.98)' }}>
            <span className="kv-logo">KR</span>
            <span className="kv-cover-cap">Coimbatore · Pune</span>
          </div>
          <div style={show(2)}>
            <div className="kv-kicker">Careers at Kaveri Robotics</div>
            <div className="kv-title">Robots that weed a farm row by row.</div>
          </div>
          <div className="kv-roles">
            {ROLES.map((r, i) => (
              <div key={r.t} className="kv-role" style={show(3 + i)}>
                <div>
                  <b>{r.t}</b>
                  <span>{r.m}</span>
                </div>
                <em>{r.p}</em>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className={`share${step >= 6 && step < 8 ? ' on' : ''}`} aria-hidden>
        <div className="share-head">
          <span className="avatar avatar-sm">AR</span>
          <span>
            <b>Ananya</b> shared a role
          </span>
        </div>
        <div className={`bubble${step >= 7 ? ' sent' : ''}`}>
          We’re hiring a backend engineer. I think you’d like it:
          <span className="bubble-link">kaveri.hirewise.app/r/ananya-7k2/backend</span>
        </div>
      </div>

      <div className={`applicant${step >= 8 ? ' on' : ''}`} aria-hidden>
        <div className="applicant-top">
          <span className="avatar">AM</span>
          <div style={{ minWidth: 0 }}>
            <b>Arjun Mehta</b>
            <span>Senior Backend Engineer · Pune</span>
          </div>
          <span className="badge badge-violet">New</span>
        </div>
        <div className="applicant-grid">
          <div>
            <span>Source</span>
            <b>Referral · Ananya</b>
          </div>
          <div>
            <span>Notice</span>
            <b>30 days</b>
          </div>
          <div>
            <span>Expected</span>
            <b>₹36 LPA</b>
          </div>
        </div>
        <div className="applicant-foot">
          <span className="credit-dot" /> Credit locked to Ananya until 19 Mar 2027
        </div>
      </div>
    </div>
  );
}

/** "How a referral moves" as a scroll-linked sequence: the rail fills as you read. */
export function ReferralRail({ steps }: { steps: { when: string; title: string; body: string; tag: string }[] }) {
  const ref = useRef<HTMLOListElement>(null);
  const [p, setP] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) {
      setP(1);
      return;
    }
    const on = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      setP(Math.min(1, Math.max(0, (vh * 0.7 - r.top) / (r.height || 1))));
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [reduced]);
  return (
    <ol className="rail" ref={ref} style={{ ['--p' as string]: p }}>
      {steps.map((s, i) => {
        const on = p >= i / steps.length;
        return (
          <li key={s.title} className={on ? 'on' : ''}>
            <span className="rail-dot" aria-hidden />
            <div className="rail-when">{s.when}</div>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            <span className="rail-tag">{s.tag}</span>
          </li>
        );
      })}
    </ol>
  );
}
