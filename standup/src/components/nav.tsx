"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Icon, Kbd } from "./ui";
import { nextDemoDay, openInAppCheckin, runSchedulerNow, setDemoClock, signOut } from "@/app/actions";

export interface NavItem { href: string; label: string; icon: string; count?: number; key?: string; keepTeam?: boolean }
export interface NavGroup { label: string; items: NavItem[] }

function withTeam(href: string, team: string | null, keep?: boolean) {
  return team && keep ? `${href}?team=${team}` : href;
}

export function NavLinks({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const sp = useSearchParams();
  const team = sp.get("team");
  return (
    <nav aria-label="Main">
      {groups.map((g) => (
        <div key={g.label} className="nav-group">
          <div className="nav-label">{g.label}</div>
          {g.items.map((it) => {
            const active = path === it.href || (it.href === "/app/today" && path === "/app/checkin");
            return (
              <Link key={it.href} href={withTeam(it.href, team, it.keepTeam)} className={`nav-item${active ? " active" : ""}`} aria-current={active ? "page" : undefined}>
                <Icon name={it.icon} />
                <span>{it.label}</span>
                {it.count ? <span className="count">{it.count}</span> : null}
                {it.key && <span className="hint kbds"><Kbd>G</Kbd><Kbd>{it.key}</Kbd></span>}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function TeamTabs({ teams, current, base }: { teams: { id: string; name: string }[]; current: string; base: string }) {
  const sp = useSearchParams();
  if (teams.length < 2) return null;
  return (
    <div className="seg" role="tablist" aria-label="Team">
      {teams.map((t) => {
        const q = new URLSearchParams(sp.toString());
        q.set("team", t.id);
        return (
          <Link key={t.id} href={`${base}?${q.toString()}`} className={t.id === current ? "active" : ""} role="tab" aria-selected={t.id === current}>
            {t.name}
          </Link>
        );
      })}
    </div>
  );
}

interface Cmd { id: string; group: string; label: string; icon: string; keys?: string[]; run: () => void | Promise<void>; hint?: string }

const isTyping = (el: EventTarget | null) => {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
};

/**
 * The app chrome: ⌘K palette, G-then-key navigation, C to check in, and the mobile sidebar.
 */
export function AppChrome({
  groups, teams, checkinTeam, demo, children, sideTop, sideFoot, topLeft, topRight, footer,
}: {
  groups: NavGroup[];
  teams: { id: string; name: string }[];
  checkinTeam: string | null;
  demo: boolean;
  children: ReactNode;
  sideTop: ReactNode;
  sideFoot: ReactNode;
  topLeft: ReactNode;
  topRight: ReactNode;
  footer: ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const team = sp.get("team");
  const [open, setOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [, start] = useTransition();
  const gAt = useRef(0);

  useEffect(() => setNavOpen(false), [path]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  const go = useCallback((href: string) => router.push(href), [router]);
  const checkIn = useCallback(() => {
    if (!checkinTeam) return setToast("You're not a member of a team, so there's nothing to check in to.");
    const fd = new FormData();
    fd.set("team", checkinTeam);
    start(() => openInAppCheckin(fd));
  }, [checkinTeam]);

  const cmds = useMemo<Cmd[]>(() => {
    const list: Cmd[] = [];
    if (checkinTeam) list.push({ id: "checkin", group: "Actions", label: "Check in for today", icon: "pen", keys: ["C"], run: checkIn });
    for (const g of groups) for (const it of g.items) list.push({ id: it.href, group: "Go to", label: it.label, icon: it.icon, keys: it.key ? ["G", it.key] : undefined, run: () => go(withTeam(it.href, team, it.keepTeam)) });
    if (teams.length > 1) {
      const base = path.startsWith("/app/") && !path.startsWith("/app/settings") && !path.startsWith("/app/outbox") && path !== "/app/checkin" ? path : "/app/today";
      for (const t of teams) list.push({ id: `team-${t.id}`, group: "Switch team", label: t.name, icon: "users", run: () => go(`${base}?team=${t.id}`) });
    }
    if (demo) {
      list.push({
        id: "tick", group: "Demo", label: "Run the scheduler now", icon: "play", hint: "Sends due prompts and digests",
        run: async () => {
          const r = await runSchedulerNow();
          setToast(`${r.prompted.length} prompt${r.prompted.length === 1 ? "" : "s"} sent · ${r.skipped.length} skipped · ${r.summaries.length} digest${r.summaries.length === 1 ? "" : "s"}`);
          router.refresh();
        },
      });
      for (const t of ["09:35", "11:05"]) list.push({ id: `clock-${t}`, group: "Demo", label: `Set the demo clock to ${t} IST`, icon: "clock", run: async () => { const fd = new FormData(); fd.set("hhmm", t); await setDemoClock(fd); router.refresh(); setToast(`Demo clock set to ${t} IST`); } });
      list.push({ id: "clock-next", group: "Demo", label: "Jump to 09:35 on the next working day", icon: "arrow", run: async () => { await nextDemoDay(); router.refresh(); setToast("Next working day, 09:35 IST. Run the scheduler to send prompts."); } });
      list.push({ id: "clock-real", group: "Demo", label: "Use real time", icon: "clock", run: async () => { const fd = new FormData(); fd.set("hhmm", ""); await setDemoClock(fd); router.refresh(); setToast("Demo clock off"); } });
    }
    list.push({ id: "signout", group: "Account", label: "Switch role / sign out", icon: "out", run: () => start(() => signOut()) });
    return list;
  }, [groups, teams, checkinTeam, demo, team, path, go, checkIn, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
        return;
      }
      if (open || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (Date.now() - gAt.current < 900) {
        gAt.current = 0;
        const hit = groups.flatMap((g) => g.items).find((i) => i.key?.toLowerCase() === k);
        if (hit) { e.preventDefault(); go(withTeam(hit.href, team, hit.keepTeam)); }
        return;
      }
      if (k === "g") { gAt.current = Date.now(); return; }
      if (k === "c" && checkinTeam) { e.preventDefault(); checkIn(); }
      if (k === "/") { e.preventDefault(); setOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, groups, team, go, checkIn, checkinTeam]);

  return (
    <div className={`shell${navOpen ? " nav-open" : ""}`}>
      <aside className="side">
        {sideTop}
        <button type="button" className="side-search" onClick={() => setOpen(true)} aria-label="Open command menu">
          <Icon name="search" size={14} /><span>Search or jump to…</span><span className="kbds"><ModKey /><Kbd>K</Kbd></span>
        </button>
        <NavLinks groups={groups} />
        <div className="side-foot">{sideFoot}</div>
      </aside>
      {navOpen && <div className="side-scrim" onClick={() => setNavOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-sm btn-icon menu-btn" onClick={() => setNavOpen(true)} aria-label="Open navigation"><Icon name="menu" /></button>
          <div className="grow crumbs">{topLeft}</div>
          {topRight}
          <button type="button" className="btn btn-ghost btn-sm btn-icon menu-btn" onClick={() => setOpen(true)} aria-label="Search"><Icon name="search" /></button>
        </header>
        <main className="content">{children}</main>
        {footer}
      </div>
      {open && <Palette cmds={cmds} onClose={() => setOpen(false)} />}
      {toast && <div className="toast" role="status"><Icon name="check" size={14} />{toast}</div>}
    </div>
  );
}

function Palette({ cmds, onClose }: { cmds: Cmd[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? cmds.filter((c) => `${c.group} ${c.label}`.toLowerCase().includes(s)) : cmds;
  }, [cmds, q]);
  useEffect(() => setI(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  }, [i]);

  const run = async (c: Cmd | undefined) => {
    if (!c || busy) return;
    setBusy(true);
    try { await c.run(); } finally { setBusy(false); onClose(); }
  };

  let lastGroup = "";
  return (
    <div className="cmdk-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu">
        <div className="cmdk-input">
          <Icon name="search" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Type a command or page…"
            aria-label="Command"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(shown.length - 1, x + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); void run(shown[i]); }
              else if (e.key === "Escape") { e.preventDefault(); onClose(); }
            }}
          />
          <Kbd>esc</Kbd>
        </div>
        <div className="cmdk-list" ref={listRef} role="listbox">
          {shown.length === 0 && <div className="cmdk-empty">No command matches “{q}”.</div>}
          {shown.map((c, idx) => {
            const head = c.group !== lastGroup ? <div className="cmdk-group">{c.group}</div> : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {head}
                <button type="button" data-i={idx} role="option" aria-selected={idx === i} className={`cmdk-item${idx === i ? " on" : ""}`} onMouseMove={() => setI(idx)} onClick={() => void run(c)}>
                  <Icon name={c.icon} />
                  <span className="trunc">{c.label}</span>
                  {c.hint && <span className="t-3 t-xs hide-sm">{c.hint}</span>}
                  {c.keys && <span className="kbds">{c.keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span><Kbd>↑</Kbd><Kbd>↓</Kbd> move</span>
          <span><Kbd>⏎</Kbd> run</span>
          <span style={{ marginLeft: "auto" }}>{busy ? "Working…" : "Standup"}</span>
        </div>
      </div>
    </div>
  );
}

/** "⌘" on Apple platforms, "Ctrl" elsewhere. Renders ⌘ on the server and corrects after mount. */
export function ModKey() {
  const [k, setK] = useState("⌘");
  useEffect(() => {
    if (!/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) setK("Ctrl");
  }, []);
  return <kbd className="kbd">{k}</kbd>;
}
