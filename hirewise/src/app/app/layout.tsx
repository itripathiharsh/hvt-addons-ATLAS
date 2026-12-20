import Link from 'next/link';
import { ByHVT, Icon, Wordmark } from '@/components/brand';
import { CommandPalette, Crumbs, MenuButton, NavLinks, SearchTrigger, type Command, type NavItem } from '@/components/shell';
import { ADMIN_ROLES, HIRING_ROLES, JOB_EDIT_ROLES, ROLE_LABEL, can, requireSession } from '@/lib/auth';
import { isSupabaseMode } from '@/lib/db';
import { visibleApplicants, visibleJobs } from '@/lib/scope';
import { initials } from '@/lib/format';
import { signOut } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Hirewise', robots: { index: false } };

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const { org, person } = session;
  const hiringRole = can(session, HIRING_ROLES);
  // Hiring managers only ever count and search their own jobs and candidates.
  const jobs = hiringRole ? await visibleJobs(session) : [];
  const applicants = hiringRole ? await visibleApplicants(session, jobs) : [];
  const newCount = applicants.filter((a) => a.status === 'received').length;

  const hiring: NavItem[] = [];
  if (hiringRole) {
    hiring.push({ href: '/app', label: 'Overview', icon: 'home', exact: true });
    hiring.push({ href: '/app/inbox', label: 'Candidates', icon: 'inbox', count: newCount });
    hiring.push({ href: '/app/jobs', label: can(session, JOB_EDIT_ROLES) ? 'Jobs' : 'My jobs', icon: 'briefcase' });
  }
  const refer: NavItem[] = [
    { href: '/app/referrals/mine', label: 'My referrals', icon: 'gift' },
    ...(org.leaderboard_enabled ? [{ href: '/app/leaderboard', label: 'Leaderboard', icon: 'trophy' as const }] : []),
  ];
  if (can(session, ADMIN_ROLES)) refer.push({ href: '/app/referrals', label: 'Programme', icon: 'rupee', exact: true });
  const admin: NavItem[] = can(session, ADMIN_ROLES)
    ? [
        { href: '/app/settings', label: 'Careers site', icon: 'globe', exact: true },
        { href: '/app/settings/api', label: 'API & webhooks', icon: 'key' },
        { href: '/app/outbox', label: 'Email outbox', icon: 'mail' },
      ]
    : [];
  const groups = [
    ...(hiring.length ? [{ title: 'Hiring', items: hiring }] : []),
    { title: 'Referrals', items: refer },
    ...(admin.length ? [{ title: 'Workspace', items: admin }] : []),
  ];
  const allNav = groups.flatMap((g) => g.items);

  const commands: Command[] = [
    ...(can(session, JOB_EDIT_ROLES) ? [{ id: 'a-new-job', group: 'Actions', label: 'Create a job', href: '/app/jobs/new', icon: 'plus' as const }] : []),
    { id: 'a-refer', group: 'Actions', label: 'Refer someone', href: '/app/referrals/mine#refer', icon: 'gift', keywords: 'invite friend' },
    ...(can(session, ADMIN_ROLES) ? [{ id: 'a-key', group: 'Actions', label: 'Create an API key', href: '/app/settings/api', icon: 'key' as const, keywords: 'atlas connect' }] : []),
    { id: 'a-site', group: 'Actions', label: 'Open the careers site', href: `/c/${org.slug}`, icon: 'external', external: true },
    ...allNav.map((n) => ({ id: `n-${n.href}`, group: 'Go to', label: n.label, href: n.href, icon: n.icon })),
    ...jobs.map((j) => ({ id: `j-${j.id}`, group: 'Jobs', label: j.title, sub: `${j.department} · ${j.status}`, href: `/app/jobs/${j.id}`, icon: 'briefcase' as const })),
    ...applicants.slice(0, 300).map((a) => ({
      id: `c-${a.id}`,
      group: 'Candidates',
      label: a.name,
      sub: jobs.find((j) => j.id === a.job_id)?.title,
      href: `/app/inbox?id=${a.id}`,
      icon: 'user' as const,
      keywords: `${a.email} ${a.city}`,
    })),
    { id: 'a-switch', group: 'Account', label: 'Switch demo role', href: '/login', icon: 'users' },
  ];

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="ws">
          <span className="ws-logo" style={{ background: org.brand_color }}>
            {initials(org.name)}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="ws-name">{org.name}</div>
            <a href={`/c/${org.slug}`} target="_blank" rel="noopener" className="ws-sub row" style={{ gap: 3 }}>
              Careers site <Icon name="external" size={11} />
            </a>
          </div>
        </div>
        <SearchTrigger />
        <NavLinks groups={groups} />
        <div className="sidebar-foot">
          <div className="me">
            <div className="avatar">{initials(person.name)}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="me-name">{person.name}</div>
              <div className="me-role">{ROLE_LABEL[session.role]}</div>
            </div>
            <form action={signOut}>
              <button className="btn btn-quiet btn-sm btn-icon" title="Sign out" aria-label="Sign out">
                <Icon name="logout" size={15} />
              </button>
            </form>
          </div>
          <div className="side-sign">
            <Wordmark href="/" />
            <ByHVT />
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="row" style={{ minWidth: 0 }}>
            <MenuButton />
            <Crumbs org={org.name} items={allNav} />
          </div>
          <div className="row">
            {isSupabaseMode() ? (
              <span className="badge badge-green badge-dot top-hide-sm">Supabase</span>
            ) : (
              <span className="badge badge-outline top-hide-sm" title="Data is stored in .data/db.json">
                Local demo data
              </span>
            )}
            <SearchTrigger variant="top" />
            <Link href="/login" className="btn btn-quiet btn-sm">
              Switch role
            </Link>
          </div>
        </header>
        <main className="content">{children}</main>
        <footer className="app-footer">
          <span>Hirewise · careers site and referrals for {org.name}</span>
          <ByHVT label />
        </footer>
      </div>
      <CommandPalette commands={commands} />
    </div>
  );
}
