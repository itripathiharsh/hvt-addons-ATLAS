import Link from "next/link";
import type { ReactNode } from "react";
import { mdLite } from "@/lib/md";

/** The Standup mark: a keycap holding three lines (yesterday, today, blockers), the last one lit. */
export function Mark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <rect x="0.5" y="0.5" width="19" height="19" rx="5" fill="#18181b" stroke="#34343a" />
      <rect x="1" y="16.5" width="18" height="2.5" rx="1.2" fill="#0e0e10" opacity="0.6" />
      <rect x="5" y="5" width="10" height="1.8" rx="0.9" fill="#a0a0a8" />
      <rect x="5" y="8.6" width="6.5" height="1.8" rx="0.9" fill="#6c6c74" />
      <rect x="5" y="12.2" width="8" height="1.8" rx="0.9" fill="#FFB020" />
    </svg>
  );
}

export function Brand({ href = "/", size = 16 }: { href?: string; size?: number }) {
  return (
    <Link href={href} className="wordmark" aria-label="Standup home" style={{ fontSize: size }}>
      <Mark size={Math.round(size * 1.3)} />
      standup
    </Link>
  );
}

export function ByHvt() {
  return (
    <a className="byhvt-link" href="https://harshdev.pages.dev/" target="_blank" rel="noopener noreferrer" aria-label="by HVT" title="by HVT">
      <span className="byhvt" aria-hidden="true" />
    </a>
  );
}

export function Footer({ note }: { note?: ReactNode }) {
  return (
    <footer className="app-foot">
      <span>{note ?? <>© 2026 Standup · A product by HVT</>}</span>
      <ByHvt />
    </footer>
  );
}

export function Kbd({ children, on = false, lg = false }: { children: ReactNode; on?: boolean; lg?: boolean }) {
  return <kbd className={`kbd${lg ? " kbd-lg" : ""}${on ? " on" : ""}`}>{children}</kbd>;
}

export function Keys({ keys }: { keys: string[] }) {
  return <span className="kbds">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>;
}

export function Avatar({ name, size = "" }: { name: string; size?: "" | "sm" | "lg" }) {
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hues = [28, 200, 150, 260, 340, 50, 180, 300];
  return (
    <span className={`avatar ${size ? `avatar-${size}` : ""}`} style={{ ["--h" as string]: hues[h % hues.length] }} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Md({ text, className = "" }: { text: string; className?: string }) {
  if (!text?.trim()) return <span className="t-3">—</span>;
  return <div className={`md ${className}`} dangerouslySetInnerHTML={{ __html: mdLite(text) }} />;
}

export function Empty({ title, children, icon = "check", action }: { title: string; children?: ReactNode; icon?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={16} /></span>
      <div className="empty-title">{title}</div>
      {children && <div className="empty-body">{children}</div>}
      {action}
    </div>
  );
}

export function PageHead({ title, desc, actions, overline }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; overline?: ReactNode }) {
  return (
    <div className="page-head enter">
      <div style={{ minWidth: 0 }}>
        {overline && <div className="overline" style={{ marginBottom: 8 }}>{overline}</div>}
        <h1 className="t-title">{title}</h1>
        {desc && <p className="page-desc">{desc}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

const paths: Record<string, ReactNode> = {
  today: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2.5v3M16 2.5v3" /><path d="m9 15 2 2 4-4" /></>,
  blockers: <><circle cx="12" cy="12" r="9" /><path d="M5.6 5.6l12.8 12.8" /></>,
  history: <><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5M12 8v4l3 2" /></>,
  summary: <><path d="M4 6h16M4 11h16M4 16h9" /></>,
  outbox: <><path d="M3 13h5l1.5 2.5h5L16 13h5" /><path d="M5.5 5.5 3 13v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5l-2.5-7.5A2 2 0 0 0 16.6 4H7.4a2 2 0 0 0-1.9 1.5Z" /></>,
  settings: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l3 3" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3.5 7 8.5 6 8.5-6" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  bolt: <path d="M13 2 4 14h8l-1 8 9-12h-8l1-8Z" />,
  cal: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M3 9h18M8 2.5v3M16 2.5v3" /></>,
  plug: <><path d="M9 7V3M15 7V3M6 7h12v4a6 6 0 0 1-12 0V7ZM12 17v4" /></>,
  shield: <path d="M12 21s7.5-3.5 7.5-9.5V5L12 2.5 4.5 5v6.5C4.5 17.5 12 21 12 21Z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowl: <path d="M19 12H5M11 6l-6 6 6 6" />,
  chev: <path d="m9 6 6 6-6 6" />,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  out: <><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" /></>,
  play: <path d="M7 4.5v15l12-7.5-12-7.5Z" />,
  reset: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  off: <><path d="M17 12a5 5 0 1 1-10 0" /><path d="M12 3v7" /></>,
  inbox: <><path d="M3 13h5l1.5 2.5h5L16 13h5" /><path d="M5.5 5.5 3 13v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5l-2.5-7.5A2 2 0 0 0 16.6 4H7.4a2 2 0 0 0-1.9 1.5Z" /></>,
  webhook: <><path d="M9 14.5a4 4 0 1 1 5.5-5.2M12 8.5l-4 7h8M15 20a4 4 0 0 1-3-6.5" /></>,
};
export function Icon({ name, size = 16, stroke = 1.6 }: { name: keyof typeof paths | string; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function SeverityPill({ severity }: { severity: "slow" | "blocked" }) {
  return severity === "blocked" ? <span className="pill pill-red">Fully blocked</span> : <span className="pill pill-amber">Slowing down</span>;
}

export function StatusPill({ status }: { status: "open" | "acknowledged" | "resolved" }) {
  if (status === "resolved") return <span className="pill pill-green"><Icon name="check" size={11} stroke={2.2} />Resolved</span>;
  if (status === "acknowledged") return <span className="pill pill-blue"><span className="dot" />Acknowledged</span>;
  return <span className="pill"><span className="dot" style={{ color: "var(--red)" }} />Open</span>;
}
