"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, toast, useLiveVersion } from "./client";
import { Avatar } from "./Avatar";
import { Mark } from "./Brand";
import {
  IconArrow, IconBell, IconBolt, IconChart, IconCheck, IconChevron, IconDesk, IconGuest, IconHome, IconInfo, IconKey, IconLogout,
  IconMail, IconMenu, IconPlan, IconPlus, IconRoom, IconScan, IconSearch, IconSliders, IconX,
} from "./Icons";
import type { NavGroup, NavIconKey, NavItem } from "@/lib/nav";

const ICONS: Record<NavIconKey, (p: React.SVGProps<SVGSVGElement>) => React.ReactElement> = {
  home: IconHome, desk: IconDesk, room: IconRoom, guest: IconGuest, scan: IconScan, plan: IconPlan, chart: IconChart, key: IconKey, sliders: IconSliders, mail: IconMail,
};

export type ShellMe = { name: string; hue: number; role: string; roleLabel: string; team: string; isManager: boolean };
export type ShellOrg = { name: string; office: string; city: string };

function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path === href || path.startsWith(href + "/");
}

function signOut() {
  const f = document.createElement("form");
  f.method = "post";
  f.action = "/api/auth/signout";
  document.body.appendChild(f);
  f.submit();
}

export function AppShell({ groups, me, org, demo, children }: { groups: NavGroup[]; me: ShellMe; org: ShellOrg; demo: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cmdk, setCmdk] = useState(false);
  const [ws, setWs] = useState(false);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const current = flat.filter((i) => isActive(path, i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const group = groups.find((g) => g.items.includes(current!))?.label;

  useEffect(() => setOpen(false), [path]);

  // ⌘K / Ctrl+K opens the palette; "g" then a letter jumps (Linear-style).
  useEffect(() => {
    let g = 0;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdk((v) => !v);
        return;
      }
      if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        setCmdk(true);
        return;
      }
      if (e.key.toLowerCase() === "g") {
        g = Date.now();
        return;
      }
      if (Date.now() - g < 900) {
        const hit = flat.find((i) => i.hint?.toLowerCase() === `g ${e.key.toLowerCase()}`);
        if (hit) router.push(hit.href);
        g = 0;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flat, router]);

  return (
    <div className="shell">
      <aside className={`side ${open ? "open" : ""}`} aria-label="Main">
        <div style={{ position: "relative" }}>
          <button className="ws" onClick={() => setWs((v) => !v)} aria-expanded={ws} aria-haspopup="menu">
            <span className="ws-mark" aria-hidden>{org.name.slice(0, 1)}</span>
            <span className="grow">
              <span className="ws-name truncate" style={{ display: "block" }}>{org.name}</span>
              <span className="ws-sub truncate" style={{ display: "block" }}>{org.office} · {org.city}</span>
            </span>
            <IconChevron width={14} height={14} style={{ color: "var(--text-3)" }} />
          </button>
          {ws && (
            <div className="popover" style={{ left: 0, right: "auto", width: 236 }} role="menu" onMouseLeave={() => setWs(false)}>
              <div className="eyebrow" style={{ padding: "8px 10px 4px" }}>Offices</div>
              <button className="menu-item" role="menuitem" onClick={() => setWs(false)}>
                <span className="grow truncate">{org.office}, {org.city}</span> <IconCheck width={13} height={13} style={{ color: "var(--accent)" }} />
              </button>
              <div className="divider" style={{ margin: "6px 0" }} />
              <button className="menu-item" role="menuitem" onClick={signOut}><IconLogout /> Switch demo role</button>
            </div>
          )}
        </div>
        <button className="side-search" onClick={() => setCmdk(true)}>
          <IconSearch /> <span>Search or jump to</span> <span className="kbd">⌘K</span>
        </button>
        <nav aria-label="Sections">
          {groups.map((g, gi) => (
            <div key={gi}>
              {g.label && <div className="nav-group eyebrow">{g.label}</div>}
              {g.items.map((it) => {
                const I = ICONS[it.icon];
                const on = current?.href === it.href;
                return (
                  <Link key={it.href} href={it.href} className={`nav-link ${on ? "active" : ""}`} aria-current={on ? "page" : undefined}>
                    <I /> {it.label}
                    {it.hint && <span className="kbd" aria-hidden>{it.hint}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="side-foot">
          {demo && (
            <div className="demo-note">
              <IconInfo />
              <span>Demo company. Data is saved on this machine in <span className="mono">.data/db.json</span>.</span>
            </div>
          )}
          <div className="me">
            <Avatar name={me.name} hue={me.hue} />
            <div className="grow">
              <div className="me-name truncate">{me.name}</div>
              <div className="me-role truncate">{me.roleLabel} · {me.team}</div>
            </div>
            <button className="btn btn-ghost btn-icon btn-sm" onClick={signOut} title="Switch role" aria-label="Sign out and switch demo role"><IconLogout /></button>
          </div>
        </div>
      </aside>
      {open && <div className="side-scrim" onClick={() => setOpen(false)} aria-hidden />}

      <div className="main">
        <header className="topbar">
          <button className="btn btn-ghost btn-icon menu-btn" onClick={() => setOpen(true)} aria-label="Open menu"><IconMenu /></button>
          <div className="crumbs">
            <span className="hide-sm truncate">{org.name}</span>
            {group && <><span className="sep hide-sm">/</span><span className="hide-sm">{group}</span></>}
            <span className="sep hide-sm">/</span>
            <b className="truncate">{current?.label ?? "Deskly"}</b>
          </div>
          <div className="topbar-right">
            <button className="btn btn-ghost btn-icon" onClick={() => setCmdk(true)} aria-label="Search (⌘K)" title="Search  ⌘K"><IconSearch /></button>
            <LivePill />
            <Bell />
          </div>
        </header>
        {children}
      </div>

      {cmdk && <CommandPalette items={flat} isManager={me.isManager} onClose={() => setCmdk(false)} />}
    </div>
  );
}

type Cmd = { id: string; label: string; group: string; icon: (p: React.SVGProps<SVGSVGElement>) => React.ReactElement; hint?: string; run: () => void | Promise<void> };

function CommandPalette({ items, isManager, onClose }: { items: NavItem[]; isManager: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const go = useCallback((href: string) => () => { router.push(href); onClose(); }, [router, onClose]);
  const has = (href: string) => items.some((x) => x.href === href);

  const cmds: Cmd[] = useMemo(() => {
    const out: Cmd[] = [];
    if (has("/app/desks")) out.push({ id: "book", label: "Book my office days", group: "Actions", icon: IconPlus, hint: "Desks", run: go("/app/desks") });
    if (has("/app/rooms")) out.push({ id: "room", label: "Find a room now", group: "Actions", icon: IconBolt, hint: "Rooms", run: go("/app/rooms#find") });
    if (has("/app/visitors")) out.push({ id: "invite", label: "Invite a visitor", group: "Actions", icon: IconGuest, hint: "Visitors", run: go("/app/visitors#invite") });
    if (has("/app/front-desk")) out.push({ id: "scan", label: "Scan a visitor pass", group: "Actions", icon: IconScan, hint: "Front desk", run: go("/app/front-desk") });
    if (has("/app/desks")) out.push({ id: "checkin", label: "Check in at my desk", group: "Actions", icon: IconCheck, run: async () => {
      onClose();
      try {
        const r = await api<{ desk: { code: string }; already: boolean }>("/api/app/checkin", { method: "POST", json: {} });
        toast(r.already ? `Already checked in at ${r.desk.code}.` : `Checked in at ${r.desk.code}.`);
        router.refresh();
      } catch (e) {
        toast((e as Error).message, "error");
      }
    } });
    if (isManager) out.push({ id: "jobs", label: "Run scheduled jobs now", group: "Actions", icon: IconBolt, hint: "no-shows, rooms, retention", run: async () => {
      onClose();
      try {
        const r = await api<{ desks_released: number; rooms_released: number; visitors_purged: number; recurring_booked: number }>("/api/app/jobs", { method: "POST", json: {} });
        toast(`Jobs ran: ${r.desks_released} desks released, ${r.rooms_released} rooms freed, ${r.visitors_purged} visitors' data deleted, ${r.recurring_booked} repeat bookings made.`, "info");
        router.refresh();
      } catch (e) {
        toast((e as Error).message, "error");
      }
    } });
    for (const it of items) out.push({ id: it.href, label: it.label, group: "Go to", icon: ICONS[it.icon], hint: it.hint, run: go(it.href) });
    out.push({ id: "switch", label: "Switch demo role", group: "Account", icon: IconLogout, run: signOut });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, isManager]);

  const shown = cmds.filter((c) => !q || `${c.label} ${c.group} ${c.hint ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  useEffect(() => setI(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({ block: "nearest" });
  }, [i]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(shown.length - 1, x + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); void shown[i]?.run(); }
  };

  let lastGroup = "";
  return (
    <div className="cmdk-scrim" onMouseDown={onClose}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="cmdk-input">
          <IconSearch />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type a command or search…" aria-label="Command" />
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close"><IconX /></button>
        </div>
        <div className="cmdk-list" ref={listRef} role="listbox">
          {shown.length === 0 && <div className="muted small" style={{ padding: 18, textAlign: "center" }}>Nothing matches “{q}”.</div>}
          {shown.map((c, n) => {
            const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
            const I = c.icon;
            return (
              <div key={c.id}>
                {head && <div className="cmdk-group eyebrow">{head}</div>}
                <button data-i={n} className={`cmdk-item ${n === i ? "on" : ""}`} role="option" aria-selected={n === i} onMouseMove={() => setI(n)} onClick={() => void c.run()}>
                  <I /> {c.label} {c.hint && <span className="hint">{c.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span><span className="kbd">↑</span><span className="kbd">↓</span> move</span>
          <span><span className="kbd">↵</span> open</span>
          <span><span className="kbd">esc</span> close</span>
          <span style={{ marginLeft: "auto" }}>Tip: <span className="kbd">G</span> then <span className="kbd">D</span> jumps to Desks</span>
        </div>
      </div>
    </div>
  );
}

type Notif = { id: string; subject: string; body: string; created_at: string; read_at: string | null; kind: string };

/** In-app notifications (the local outbox). Toasts when a new one arrives. */
export function Bell() {
  const v = useLiveVersion();
  const [items, setItems] = useState<Notif[]>([]);
  const [open, setOpen] = useState(false);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    api<Notif[]>("/api/app/notifications")
      .then((list) => {
        if (seen.current) for (const n of list) if (!seen.current.has(n.id) && !n.read_at) toast(n.subject, "info");
        seen.current = new Set(list.map((n) => n.id));
        setItems(list);
      })
      .catch(() => {});
  }, [v]);
  const unread = items.filter((n) => !n.read_at).length;
  const toggle = () => {
    setOpen((o) => !o);
    if (!open && unread) api("/api/app/notifications", { method: "POST", json: {} }).catch(() => {});
  };
  return (
    <div className="bell">
      <button className="btn btn-ghost btn-icon" onClick={toggle} aria-expanded={open} aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <IconBell />
      </button>
      {unread > 0 && <span className="bell-count" key={unread}>{unread}</span>}
      {open && (
        <div className="popover" onMouseLeave={() => setOpen(false)}>
          <div className="row between" style={{ padding: "8px 10px" }}>
            <span className="eyebrow">Notifications</span>
            <Link href="/app/outbox" className="tiny accent" onClick={() => setOpen(false)}>All emails <IconArrow width={11} height={11} style={{ verticalAlign: -1 }} /></Link>
          </div>
          {items.length === 0 && <div className="empty" style={{ margin: 6, padding: 20 }}><p>Nothing yet. You’ll hear here when a guest reaches reception.</p></div>}
          {items.map((n) => (
            <div key={n.id} className={`notif ${n.read_at ? "" : "unread"}`}>
              <b style={{ fontSize: 13, fontWeight: 500 }}>{n.subject}</b>
              <span className="tiny secondary">{n.body}</span>
              <span className="micro muted mono">{new Date(n.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" })}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LivePill() {
  useLiveVersion();
  return <span className="live" title="Updates live when anyone books"><i /> Live</span>;
}
