import type { Metadata } from 'next';
import Link from 'next/link';
import { can, ROLE_LABELS, requireSession } from '@/lib/auth';
import { db, usingSupabase } from '@/lib/data/db';
import { formatDate, fyLabel, fyStartYear, todayIST, weekdayShort } from '@/lib/dates';
import { obligationViews } from '@/lib/services/repo';
import { OPEN } from '@/lib/status';
import { ByHVT, Wordmark } from '@/components/brand';
import { Crumb, NavItem } from '@/components/nav';
import { Icon } from '@/components/icons';
import { Avatar } from '@/components/ui';
import { MenuButton, PaletteButton, Shell } from '@/components/shell';
import { signOut } from '../signin/actions';
import { switchOrg } from './actions';

export const metadata: Metadata = { title: 'App' };
export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const today = todayIST();
  const [obs, notes] = await Promise.all([
    obligationViews(s.org.id, {}, today),
    db().list('notifications', { org_id: s.org.id, user_id: s.user.id }),
  ]);
  const overdue = obs.filter((o) => o.display === 'overdue').length;
  const unread = notes.filter((n) => !n.read_at).length;
  const palette = obs.filter((o) => OPEN.includes(o.status) || o.status === 'filed' || o.status === 'late_filed')
    .slice(0, 60)
    .map((o) => ({ id: o.id, title: o.title, period: o.period_display, due: formatDate(o.due_date), status: o.display }));
  const admin = can(s.role, 'settings');

  const sidebar = (
    <aside className="sidebar" aria-label="Main navigation">
      <form action={switchOrg} className="ws" title={s.orgs.length > 1 ? 'Switch organisation' : s.org.name}>
        <span className="ws-mark" aria-hidden>{s.org.name.slice(0, 1)}</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="ws-name truncate">{s.org.name}</div>
          <div className="ws-role">{ROLE_LABELS[s.role]} · {fyLabel(fyStartYear(today))}</div>
        </div>
        {s.orgs.length > 1 ? (
          <>
            <Icon name="chevronsUpDown" size={14} className="faint" />
            <select name="org_id" defaultValue={s.org.id} aria-label="Switch organisation">
              {s.orgs.map((o) => <option key={o.org.id} value={o.org.id}>{o.org.name}</option>)}
            </select>
            <button type="submit" className="sr-only">Switch</button>
          </>
        ) : null}
      </form>
      <PaletteButton className="side-search" label="Search" />

      <div className="nav-group">Workspace</div>
      <NavItem href="/app" icon="home" label="Dashboard" />
      <NavItem href="/app/calendar" icon="calendar" label="Calendar" count={overdue} />
      <NavItem href="/app/inbox" icon="inbox" label="Inbox" count={unread} tone="neutral" />
      <NavItem href="/app/vault" icon="vault" label="Document vault" />

      <div className="nav-group">Compliance</div>
      <NavItem href="/app/setup" icon="building" label="Setup & applicability" />
      <NavItem href="/app/rules" icon="rules" label="Rule library" />

      <div className="nav-group">Organisation</div>
      <NavItem href="/app/settings" icon="settings" label="Settings" exact />
      <NavItem href="/app/settings/team" icon="users" label="Team & roles" />
      <NavItem href="/app/settings/api" icon="key" label="API & webhooks" />

      <div className="side-foot">
        {!usingSupabase() && (
          <div className="side-note">
            Local demo with a fictional company. Data lives in <span className="mono">.data/db.json</span>. <Link href="/signin">Switch role</Link>
          </div>
        )}
        <div className="me">
          <Avatar name={s.user.name} large />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="me-name truncate">{s.user.name}</div>
            <div className="tiny muted truncate">{s.user.title}</div>
          </div>
          <form action={signOut}><button className="icon-btn" title="Sign out" aria-label="Sign out"><Icon name="logout" size={16} /></button></form>
        </div>
      </div>
    </aside>
  );

  return (
    <Shell sidebar={sidebar} obligations={palette} admin={admin}>
      <header className="topbar">
        <MenuButton />
        <div className="crumbs">
          <span className="hide-xs truncate">{s.org.name}</span>
          <span className="sep hide-xs">/</span>
          <Crumb />
        </div>
        <PaletteButton />
        <span className="today" title="Today in India (IST)"><i aria-hidden />{weekdayShort(today)}, {formatDate(today)} · IST</span>
        <Link href="/app/inbox" className="icon-btn" aria-label={`Inbox${unread ? `, ${unread} unread` : ''}`}>
          <Icon name="bell" size={17} />
          {unread > 0 && <span className="badge-dot" />}
        </Link>
      </header>
      <main className="content" id="main">{children}</main>
      <footer className="app-foot">
        <span className="lockup"><Wordmark size={13} /><span className="lockup-sep" /><ByHVT height={16} /></span>
        <span>Based on official sources — verify before filing. Rules marked “To verify” haven’t been checked yet.</span>
      </footer>
    </Shell>
  );
}
