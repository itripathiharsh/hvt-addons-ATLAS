"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Role } from "@/lib/db/types";
import {
  IconArrowRight, IconBook, IconChart, IconCheck, IconGrid, IconHome, IconInbox, IconKey, IconMegaphone, IconMessage, IconPlus,
  IconSearch, IconSelector, IconSend, IconSettings, IconSwitch, IconUsers,
} from "./icons";

type Item = { href: string; label: string; icon: React.ReactNode; roles: Role[]; localOnly?: boolean; group: string };

const ADMIN: Role[] = ["owner", "admin"];
const COMPANY: Role[] = ["owner", "admin", "leadership"];
const ALL: Role[] = ["owner", "admin", "leadership", "manager", "employee"];

const ITEMS: Item[] = [
  { group: "Insights", href: "/app", label: "Dashboard", icon: <IconHome />, roles: COMPANY },
  { group: "Insights", href: "/app/results", label: "Results", icon: <IconChart />, roles: COMPANY },
  { group: "Insights", href: "/app/team", label: "My team", icon: <IconUsers />, roles: ["manager"] },
  { group: "Surveys", href: "/app/surveys", label: "Surveys", icon: <IconSend />, roles: ADMIN },
  { group: "Surveys", href: "/app/questions", label: "Question library", icon: <IconBook />, roles: ADMIN },
  { group: "Surveys", href: "/app/outbox", label: "Outbox", icon: <IconInbox />, roles: ADMIN, localOnly: true },
  { group: "Follow-through", href: "/app/actions", label: "Actions", icon: <IconCheck />, roles: ["owner", "admin", "leadership", "manager"] },
  { group: "Follow-through", href: "/app/feed", label: "You said, we did", icon: <IconMegaphone />, roles: ALL },
  { group: "Workspace", href: "/app/people", label: "People", icon: <IconUsers />, roles: ADMIN },
  { group: "Workspace", href: "/app/settings", label: "Settings & API", icon: <IconSettings />, roles: ADMIN },
];

export function navFor(role: Role, local: boolean) {
  return ITEMS.filter((i) => i.roles.includes(role) && (!i.localOnly || local));
}

function isActive(path: string, href: string) {
  return href === "/app" ? path === "/app" : path === href || path.startsWith(`${href}/`);
}

export function SideNav({ role, local }: { role: Role; local: boolean }) {
  const path = usePathname();
  const items = navFor(role, local);
  const groups = [...new Set(items.map((i) => i.group))];
  return (
    <nav className="nav" aria-label="Main">
      {groups.map((g, gi) => (
        <div key={g} className={gi ? "nav-group" : undefined}>
          {items.length > 3 && <div className="nav-label">{g}</div>}
          {items
            .filter((i) => i.group === g)
            .map((i) => (
              <Link key={i.href} href={i.href} aria-current={isActive(path, i.href) ? "page" : undefined}>
                {i.icon}
                {i.label}
              </Link>
            ))}
        </div>
      ))}
    </nav>
  );
}

export function MobileNav({ role, local }: { role: Role; local: boolean }) {
  const path = usePathname();
  return (
    <nav className="mobile-nav" aria-label="Main">
      {navFor(role, local).map((i) => (
        <Link key={i.href} href={i.href} aria-current={isActive(path, i.href) ? "page" : undefined}>
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

export function Crumb({ org }: { org: string }) {
  const path = usePathname();
  const all = ITEMS.filter((i) => isActive(path, i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  const sub = path.startsWith("/app/surveys/new") ? "New survey" : path.match(/^\/app\/surveys\/.+/) ? "Survey" : null;
  return (
    <div className="crumbs">
      <span className="hide-sm">{org}</span>
      <span className="hide-sm" aria-hidden>/</span>
      <b>{all?.label ?? "Pulse"}</b>
      {sub && (
        <>
          <span aria-hidden>/</span>
          <b>{sub}</b>
        </>
      )}
    </div>
  );
}

export function WorkspaceSwitcher({ org, role, local }: { org: string; role: string; local: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details className="ws" ref={ref}>
      <summary className="ws-btn" aria-label="Workspace and role">
        <span className="ws-logo" aria-hidden>{org.slice(0, 1)}</span>
        <span style={{ minWidth: 0, flex: 1 }}>
          <span className="ws-name" style={{ display: "block" }}>{org}</span>
          <span className="ws-sub">{role}{local ? " · demo data" : ""}</span>
        </span>
        <IconSelector width={14} height={14} style={{ color: "var(--text-3)" }} />
      </summary>
      <div className="ws-menu" role="menu">
        <div className="ws-label">Signed in as {role.toLowerCase()}</div>
        <Link href="/demo" role="menuitem"><IconSwitch width={14} height={14} /> Switch role</Link>
        <Link href="/" role="menuitem"><IconArrowRight width={14} height={14} /> Pulse home page</Link>
      </div>
    </details>
  );
}

type Cmd = { id: string; label: string; group: string; href: string; icon: React.ReactNode; hint?: string };

export function CommandPalette({ role, local }: { role: Role; local: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const cmds = useMemo<Cmd[]>(() => {
    const nav = navFor(role, local).map((i) => ({ id: i.href, label: i.label, group: "Go to", href: i.href, icon: i.icon }));
    const acts: Cmd[] = [];
    if (role === "owner" || role === "admin") {
      acts.push({ id: "new", label: "New survey", group: "Actions", href: "/app/surveys/new", icon: <IconPlus /> });
      acts.push({ id: "key", label: "Create an API key", group: "Actions", href: "/app/settings#api-keys", icon: <IconKey /> });
    }
    if (COMPANY.includes(role)) {
      acts.push({ id: "heat", label: "Open the heatmap", group: "Actions", href: "/app/results?view=heatmap", icon: <IconGrid /> });
      acts.push({ id: "comments", label: "Read comments", group: "Actions", href: "/app/results?view=comments", icon: <IconMessage /> });
    }
    acts.push({ id: "role", label: "Switch role", group: "Actions", href: "/demo", icon: <IconSwitch /> });
    return [...nav, ...acts];
  }, [role, local]);

  const shown = cmds.filter((c) => c.label.toLowerCase().includes(q.trim().toLowerCase()));

  const toggle = useCallback((v?: boolean) => {
    setOpen((o) => (v === undefined ? !o : v));
    setQ("");
    setSel(0);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      } else if (e.key === "Escape") toggle(false);
    };
    const onOpen = () => toggle(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pulse:cmdk", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pulse:cmdk", onOpen);
    };
  }, [toggle]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 10);
  }, [open]);

  if (!open) return null;
  const run = (c: Cmd | undefined) => {
    if (!c) return;
    toggle(false);
    router.push(c.href);
  };
  let idx = -1;
  const groups = [...new Set(shown.map((c) => c.group))];
  return (
    <div className="cmdk-backdrop" onMouseDown={(e) => e.target === e.currentTarget && toggle(false)}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu">
        <div className="cmdk-input">
          <IconSearch />
          <input
            ref={inputRef}
            value={q}
            placeholder="Search pages and actions…"
            aria-label="Search pages and actions"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            onChange={(e) => {
              setQ(e.target.value);
              setSel(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(shown.length - 1, s + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(0, s - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                run(shown[sel]);
              }
            }}
          />
          <span className="kbd">esc</span>
        </div>
        <div className="cmdk-list" id="cmdk-list" role="listbox">
          {shown.length === 0 && <div className="cmdk-empty">Nothing matches “{q}”.</div>}
          {groups.map((g) => (
            <div key={g}>
              <div className="cmdk-group">{g}</div>
              {shown
                .filter((c) => c.group === g)
                .map((c) => {
                  idx++;
                  const me = idx;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="option"
                      className="cmdk-item"
                      aria-selected={sel === me}
                      onMouseMove={() => setSel(me)}
                      onClick={() => run(c)}
                    >
                      {c.icon}
                      {c.label}
                      {sel === me && <span className="kbd">↵</span>}
                    </button>
                  );
                })}
            </div>
          ))}
        </div>
        <div className="cmdk-foot">
          <span><span className="kbd">↑</span><span className="kbd">↓</span> to move</span>
          <span><span className="kbd">↵</span> to open</span>
          <span><span className="kbd">⌘</span><span className="kbd">K</span> to close</span>
        </div>
      </div>
    </div>
  );
}

export function SearchButton() {
  return (
    <button type="button" className="search-btn" onClick={() => window.dispatchEvent(new Event("pulse:cmdk"))}>
      <IconSearch width={14} height={14} />
      <span>Search or jump to…</span>
      <span className="kbd">⌘K</span>
    </button>
  );
}

export function TopSearch() {
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.dispatchEvent(new Event("pulse:cmdk"))} aria-label="Open command menu">
      <IconSearch />
      <span className="kbd hide-sm">⌘K</span>
    </button>
  );
}
