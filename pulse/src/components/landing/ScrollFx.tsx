"use client";

import { useEffect } from "react";

/**
 * Calm scroll motion for the landing page:
 * - [data-reveal] fades up once when it enters the viewport (children stagger via --i).
 * - [data-parallax] drifts a few pixels with scroll, via --p (0..1 while it crosses the viewport).
 * - [data-count] ticks its number up once when seen.
 * Everything is skipped for prefers-reduced-motion.
 */
export function ScrollFx() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reveal = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    const counters = [...document.querySelectorAll<HTMLElement>("[data-count]")];
    if (reduce) {
      reveal.forEach((el) => el.classList.add("is-in"));
      return;
    }
    document.documentElement.classList.add("fx");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const el = e.target as HTMLElement;
          el.classList.add("is-in");
          io.unobserve(el);
          if (el.dataset.count !== undefined) {
            const to = Number(el.dataset.count);
            const prefix = el.dataset.prefix ?? "";
            const t0 = performance.now();
            const step = () => {
              const p = Math.min(1, (performance.now() - t0) / 900);
              el.textContent = `${prefix}${Math.round(to * (1 - Math.pow(1 - p, 3)))}`;
              if (p < 1) requestAnimationFrame(step);
            };
            step();
          }
        }
      },
      { threshold: 0.18, rootMargin: "0px 0px -6% 0px" },
    );
    reveal.forEach((el) => io.observe(el));
    counters.forEach((el) => io.observe(el));

    const par = [...document.querySelectorAll<HTMLElement>("[data-parallax]")];
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const vh = window.innerHeight;
        for (const el of par) {
          const r = el.getBoundingClientRect();
          const p = Math.max(0, Math.min(1, 1 - (r.top + r.height) / (vh + r.height)));
          el.style.setProperty("--p", p.toFixed(3));
        }
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}
