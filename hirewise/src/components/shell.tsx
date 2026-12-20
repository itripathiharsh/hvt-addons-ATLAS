'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon, type IconName } from './brand';

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  count?: number;
  exact?: boolean;
}

export interface Command {
  id: string;
  group: string;
  label: string;
  href: string;
  icon: IconName;
  sub?: string;
  external?: boolean;
  keywords?: string;
}

function isActive(path: string, it: NavItem) {
  return it.exact ? path === it.href : path === it.href || path.startsWith(it.href + '/');
}

export function NavLinks({ groups }: { groups: { title: string; items: NavItem[] }[] }) {
  const path = usePathname();
  // The most specific match wins, so /app/referrals/mine does not also light up /app/referrals.
  const all = groups.flatMap((g) => g.items);
  const best = all.filter((it) => isActive(path, it)).sort((a, b) => b.href.length - a.href.length)[0];
  return (
    <nav aria-label="Main">
      {groups.map((g) => (
        <div key={g.title}>
          <div className="nav-group">{g.title}</div>
          {g.items.map((it) => {
            const active = best?.href === it.href;
            return (
              <Link key={it.href} href={it.href} className={`nav-link${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
                <Icon name={it.icon} size={16} />
                {it.label}
                {!!it.count && <span className="count">{it.count}</span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Opens the mobile sidebar by toggling a class on the shell. */
export function MenuButton() {
  const path = usePathname();
  useEffect(() => {
    document.querySelector('.shell')?.classList.remove('nav-open');
  }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      const shell = document.querySelector('.shell');
      if (!shell?.classList.contains('nav-open')) return;
      const t = e.target as HTMLElement;
      if (!t.closest('.sidebar') && !t.closest('.menu-btn')) shell.classList.remove('nav-open');
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  return (
    <button type="button" className="btn btn-quiet btn-sm btn-icon menu-btn" aria-label="Open navigation" onClick={() => document.querySelector('.shell')?.classList.toggle('nav-open')}>
      <Icon name="menu" size={17} />
    </button>
  );
}

export function SearchTrigger({ variant = 'side' }: { variant?: 'side' | 'top' }) {
  const open = () => window.dispatchEvent(new CustomEvent('hw:cmdk'));
  if (variant === 'top') {
    return (
      <button type="button" className="btn btn-ghost btn-sm" onClick={open} aria-label="Search and commands">
        <Icon name="search" size={14} />
        <span className="top-hide-sm">Search</span>
        <span className="kbd top-hide-sm">⌘K</span>
      </button>
    );
  }
  return (
    <button type="button" className="side-search" onClick={open}>
      <Icon name="search" size={14} />
      Search or jump to…
      <span className="kbd">⌘K</span>
    </button>
  );
}

/** ⌘K / Ctrl+K command palette: navigation, actions and records. Fully keyboard driven. */
export function CommandPalette({ commands }: { commands: Command[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === '/' && !open) {
        const t = e.target as HTMLElement;
        if (t.closest('input, textarea, select, [contenteditable]')) return;
        e.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('hw:cmdk', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hw:cmdk', onOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQ('');
      setI(0);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const hits = commands.filter((c) => {
      const hay = `${c.label} ${c.sub ?? ''} ${c.group} ${c.keywords ?? ''}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
    return terms.length ? hits.slice(0, 40) : hits.filter((c) => c.group !== 'Candidates' && c.group !== 'Jobs').concat(hits.filter((c) => c.group === 'Jobs').slice(0, 4));
  }, [q, commands]);

  useEffect(() => setI(0), [q]);
  useEffect(() => {
    list.current?.querySelector('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' });
  }, [i]);

  const run = useCallback(
    (c: Command) => {
      setOpen(false);
      if (c.external) window.open(c.href, '_blank', 'noopener');
      else router.push(c.href);
    },
    [router],
  );

  if (!open) return null;
  let lastGroup = '';
  return (
    <div className="cmdk-scrim" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu">
        <div className="cmdk-input">
          <Icon name="search" size={17} style={{ color: 'var(--ink-4)' }} />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search candidates, jobs and pages…"
            aria-label="Search"
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setI((x) => Math.min(results.length - 1, x + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setI((x) => Math.max(0, x - 1));
              } else if (e.key === 'Enter' && results[i]) {
                e.preventDefault();
                run(results[i]!);
              } else if (e.key === 'Escape') {
                setOpen(false);
              }
            }}
          />
          <span className="kbd">esc</span>
        </div>
        <div className="cmdk-list" ref={list}>
          {results.length === 0 && <div className="cmdk-empty">Nothing matches “{q}”.</div>}
          {results.map((c, idx) => {
            const head = c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {head && <div className="cmdk-group">{head}</div>}
                <button type="button" className={`cmdk-item${idx === i ? ' on' : ''}`} onMouseMove={() => setI(idx)} onClick={() => run(c)}>
                  <Icon name={c.icon} size={16} />
                  {c.label}
                  {c.sub && <span className="sub">{c.sub}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> to move
          </span>
          <span>
            <kbd>↵</kbd> to open
          </span>
          <span>
            <kbd>/</kbd> opens this from anywhere
          </span>
        </div>
      </div>
    </div>
  );
}

/** "Sahyadri Labs / Candidate inbox" from the current path and the nav. */
export function Crumbs({ org, items }: { org: string; items: { href: string; label: string }[] }) {
  const path = usePathname();
  const best = items.filter((it) => path === it.href || path.startsWith(it.href + '/')).sort((a, b) => b.href.length - a.href.length)[0];
  const deeper = best && path !== best.href;
  return (
    <div className="crumbs">
      <span className="top-hide-sm">{org}</span>
      <Icon name="chevron" size={13} className="top-hide-sm" />
      {best ? (
        deeper ? (
          <>
            <Link href={best.href} className="secondary">
              {best.label}
            </Link>
            <Icon name="chevron" size={13} />
            <b>{path.endsWith('/new') ? 'New' : 'Details'}</b>
          </>
        ) : (
          <b>{best.label}</b>
        )
      ) : (
        <b>Hirewise</b>
      )}
    </div>
  );
}
