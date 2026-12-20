'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon, type IconName } from './icons';

export function NavItem({ href, icon, label, count, tone, exact }: { href: string; icon: IconName; label: string; count?: number; tone?: 'neutral'; exact?: boolean }) {
  const path = usePathname();
  const active = href === '/app' || exact ? path === href : path.startsWith(href);
  return (
    <Link href={href} className={`nav-item ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined}>
      <Icon name={icon} size={17} />
      <span>{label}</span>
      {count ? <span className={`count ${tone ?? ''}`} aria-label={`${count}`}>{count}</span> : null}
    </Link>
  );
}

export function Tabs({ items }: { items: { href: string; label: string; exact?: boolean }[] }) {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Sections">
      {items.map((t) => {
        const on = t.exact ? path === t.href : path.startsWith(t.href);
        return <Link key={t.href} href={t.href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{t.label}</Link>;
      })}
    </nav>
  );
}

const TITLES: [string, string][] = [
  ['/app/calendar', 'Calendar'], ['/app/obligations', 'Obligation'], ['/app/vault', 'Document vault'], ['/app/inbox', 'Inbox'],
  ['/app/setup/result', 'Applicability'], ['/app/setup', 'Setup'], ['/app/rules', 'Rule library'], ['/app/settings', 'Settings'],
];

export function Crumb() {
  const path = usePathname();
  const t = TITLES.find(([p]) => path.startsWith(p))?.[1] ?? 'Dashboard';
  return <span className="truncate" style={{ color: 'var(--ink)' }}>{t}</span>;
}
