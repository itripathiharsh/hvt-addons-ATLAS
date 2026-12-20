'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Wordmark } from '../brand';

/** Sticky marketing nav; a hairline appears once the page scrolls. */
export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <nav className={`lp-nav ${scrolled ? 'scrolled' : ''}`} aria-label="Duedate">
      <div className="lp-wrap lp-nav-in">
        <Link href="/" aria-label="Duedate home"><Wordmark size={17} /></Link>
        <div className="lp-nav-links">
          <a href="#ledger">Ledger</a>
          <a href="#applicability">Applicability</a>
          <a href="#how">How it works</a>
          <a href="#api">Atlas &amp; API</a>
          <a href="#faq">Questions</a>
        </div>
        <div className="lp-nav-end">
          <Link href="/signin" className="lp-textlink lp-hide-sm">Sign in</Link>
          <Link href="/signin" className="btn btn-sm btn-ink">Try the demo</Link>
        </div>
      </div>
    </nav>
  );
}
