'use client';
import { useRouter, usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export interface PaletteObligation { id: string; title: string; period: string; due: string; status: string }

interface Cmd { id: string; group: string; label: string; icon: IconName; href: string; meta?: string; keywords?: string }

/** Sidebar drawer on small screens + the ⌘K command palette. */
export function Shell({ sidebar, children, obligations, admin }: { sidebar: ReactNode; children: ReactNode; obligations: PaletteObligation[]; admin: boolean }) {
  const [navOpen, setNavOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => { setNavOpen(false); setOpen(false); }, [path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { e.preventDefault(); setOpen(true); }
    };
    const onOpen = () => setOpen(true);
    const onNav = () => setNavOpen((v) => !v);
    window.addEventListener('keydown', onKey);
    window.addEventListener('dd:palette', onOpen);
    window.addEventListener('dd:nav', onNav);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('dd:palette', onOpen); window.removeEventListener('dd:nav', onNav); };
  }, []);
  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      {sidebar}
      {navOpen && <div className="nav-scrim" onClick={() => setNavOpen(false)} aria-hidden />}
      <div className="main">{children}</div>
      {open && <Palette onClose={() => setOpen(false)} obligations={obligations} admin={admin} />}
    </div>
  );
}

export function PaletteButton({ className = 'top-search', label = 'Search or jump to…' }: { className?: string; label?: string }) {
  const [mac, setMac] = useState(true);
  useEffect(() => { setMac(/Mac|iPhone|iPad/.test(navigator.platform)); }, []);
  return (
    <button type="button" className={className} onClick={() => window.dispatchEvent(new Event('dd:palette'))} aria-label="Open command palette">
      <Icon name="search" size={15} />
      <span>{label}</span>
      <span className="kbd">{mac ? '⌘' : 'Ctrl'}</span><span className="kbd">K</span>
    </button>
  );
}

export function MenuButton() {
  return (
    <button type="button" className="icon-btn menu-btn" onClick={() => window.dispatchEvent(new Event('dd:nav'))} aria-label="Open navigation">
      <Icon name="menu" size={18} />
    </button>
  );
}

function Palette({ onClose, obligations, admin }: { onClose: () => void; obligations: PaletteObligation[]; admin: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const all: Cmd[] = useMemo(() => {
    const nav: Cmd[] = [
      { id: 'n-dash', group: 'Go to', label: 'Dashboard', icon: 'home', href: '/app' },
      { id: 'n-cal', group: 'Go to', label: 'Calendar · month', icon: 'calendar', href: '/app/calendar' },
      { id: 'n-list', group: 'Go to', label: 'Calendar · list', icon: 'list', href: '/app/calendar?view=list' },
      { id: 'n-board', group: 'Go to', label: 'Calendar · board', icon: 'columns', href: '/app/calendar?view=board' },
      { id: 'n-inbox', group: 'Go to', label: 'Inbox', icon: 'inbox', href: '/app/inbox' },
      { id: 'n-vault', group: 'Go to', label: 'Document vault', icon: 'vault', href: '/app/vault' },
      { id: 'n-setup', group: 'Go to', label: 'Setup & applicability', icon: 'building', href: '/app/setup' },
      { id: 'n-rules', group: 'Go to', label: 'Rule library', icon: 'rules', href: '/app/rules' },
      { id: 'n-settings', group: 'Go to', label: 'Settings', icon: 'settings', href: '/app/settings' },
      { id: 'n-team', group: 'Go to', label: 'Team & roles', icon: 'users', href: '/app/settings/team' },
    ];
    const actions: Cmd[] = [
      { id: 'a-overdue', group: 'Actions', label: 'Show overdue items', icon: 'alert', href: '/app/calendar?view=list&status=overdue', keywords: 'late' },
      { id: 'a-open', group: 'Actions', label: 'Show everything still open', icon: 'clock', href: '/app/calendar?view=list&status=upcoming,in_progress,overdue', keywords: 'todo pending' },
      { id: 'a-review', group: 'Actions', label: 'Show items awaiting review', icon: 'checkCircle', href: '/app/calendar?view=list&status=filed,late_filed', keywords: 'verify' },
      { id: 'a-applies', group: 'Actions', label: 'See which filings apply', icon: 'check', href: '/app/setup/result', keywords: 'applicability wizard' },
      ...(admin ? [
        { id: 'a-key', group: 'Actions', label: 'Create an API key', icon: 'key', href: '/app/settings/api', keywords: 'atlas webhook' } as Cmd,
        { id: 'a-owners', group: 'Actions', label: 'Set default owners', icon: 'users', href: '/app/settings/rules', keywords: 'assign' } as Cmd,
      ] : []),
      { id: 'a-role', group: 'Actions', label: 'Switch demo role', icon: 'logout', href: '/signin', keywords: 'sign in user' },
    ];
    const obs: Cmd[] = obligations.map((o) => ({ id: o.id, group: 'Obligations', label: `${o.title} · ${o.period}`, icon: 'file', href: `/app/obligations/${o.id}`, meta: o.due, keywords: o.status }));
    return [...nav, ...actions, ...obs];
  }, [obligations, admin]);

  const items = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [...all.filter((c) => c.group !== 'Obligations'), ...all.filter((c) => c.group === 'Obligations').slice(0, 6)];
    const words = t.split(/\s+/);
    return all.filter((c) => words.every((w) => `${c.label} ${c.keywords ?? ''} ${c.meta ?? ''}`.toLowerCase().includes(w))).slice(0, 40);
  }, [q, all]);

  useEffect(() => { setSel(0); }, [q]);
  const go = useCallback((c: Cmd | undefined) => { if (!c) return; onClose(); router.push(c.href); }, [router, onClose]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${sel}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(items[sel]); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  let lastGroup = '';
  return (
    <div className="cmdk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command palette" onKeyDown={onKey}>
        <div className="cmdk-input">
          <Icon name="search" size={17} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search obligations, pages and actions…" aria-label="Search" role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={items[sel] ? `cmdk-${items[sel].id}` : undefined} />
          <span className="kbd">Esc</span>
        </div>
        <div className="cmdk-list" id="cmdk-list" role="listbox" ref={listRef}>
          {items.length === 0 && <div className="cmdk-empty">Nothing matches “{q}”.</div>}
          {items.map((c, i) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            return (
              <div key={c.id}>
                {head && <div className="cmdk-group">{head}</div>}
                <button type="button" id={`cmdk-${c.id}`} data-idx={i} role="option" aria-selected={i === sel} className="cmdk-item" onMouseMove={() => setSel(i)} onClick={() => go(c)}>
                  <Icon name={c.icon} size={16} />
                  <span className="truncate">{c.label}</span>
                  {c.meta && <span className="meta">{c.meta}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span><span className="kbd">↑</span><span className="kbd">↓</span> move</span>
          <span><span className="kbd">↵</span> open</span>
          <span style={{ marginLeft: 'auto' }}>Open items are searchable by name and period</span>
        </div>
      </div>
    </div>
  );
}
