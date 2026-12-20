'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fade/slide children in when they scroll into view. */
export function Reveal({ children, i = 0, className = '', as: Tag = 'div', id }: { children: ReactNode; i?: number; className?: string; as?: 'div' | 'section' | 'li'; id?: string }) {
  const ref = useRef<HTMLElement>(null);
  const [inView, setIn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduced()) { setIn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setIn(true); io.disconnect(); } }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const Comp = Tag as 'div';
  return <Comp ref={ref as React.Ref<HTMLDivElement>} id={id} className={`reveal ${inView ? 'in' : ''} ${className}`} style={{ ['--i' as string]: i }}>{children}</Comp>;
}

/** Count up to a number once, eased. With `onView`, waits until it scrolls into view. */
export function CountUp({ to, duration = 900, onView = false, format }: { to: number; duration?: number; onView?: boolean; format?: (n: number) => string }) {
  const [n, setN] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reduced()) { setN(to); return; }
    let raf = 0;
    const run = () => {
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / duration);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    if (!onView || !ref.current) { run(); return () => cancelAnimationFrame(raf); }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(); io.disconnect(); } }, { rootMargin: '0px 0px -10% 0px' });
    io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, duration, onView]);
  return <span ref={ref} className="num">{format ? format(n) : n}</span>;
}
