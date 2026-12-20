import Link from 'next/link';
import type { Metadata } from 'next';
import { Lockup, Wordmark } from '@/components/brand';
import { Icon } from '@/components/icons';
import { Avatar } from '@/components/ui';
import { DEMO_USERS } from '@/lib/data/seed';
import { usingSupabase } from '@/lib/data/db';
import { demoSignIn, startFreshCompany } from './actions';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

const ROLES: { key: keyof typeof DEMO_USERS; role: string; desc: string }[] = [
  { key: 'owner', role: 'Owner', desc: 'Everything: setup, rules on or off, team, API keys' },
  { key: 'preparer', role: 'Preparer', desc: 'Files the items assigned to her and uploads proof' },
  { key: 'reviewer', role: 'Reviewer', desc: 'Checks filed items against the portal and verifies them' },
  { key: 'ca', role: 'CA', desc: 'Files and verifies; can’t change company settings' },
  { key: 'viewer', role: 'Viewer', desc: 'Read-only, for founders and auditors' },
];

export default function SignIn() {
  return (
    <div className="auth">
      <aside className="auth-side">
        <Link href="/" aria-label="Duedate home"><Wordmark size={17} /></Link>
        <h1 className="rise">A calm December, <em>on record.</em></h1>
        <p className="rise" style={{ ['--i' as string]: 1 }}>
          The demo company, Kaveri AgroTech Pvt Ltd, is fictional: 41 staff in Karnataka, 12 in Maharashtra, and a December of filings in mixed states.
        </p>
        <div className="auth-ledger rise" style={{ ['--i' as string]: 2 }} aria-label="December at Kaveri AgroTech">
          <div><b>7 Dec</b><span>TDS deposit for November</span><span className="pill t-filed"><span className="dot" />Filed</span></div>
          <div><b>15 Dec</b><span>EPF contribution + ECR</span><span className="pill t-danger"><span className="dot" />Overdue</span></div>
          <div><b>20 Dec</b><span>Professional tax, Karnataka</span><span className="pill t-info"><span className="dot" />In progress</span></div>
        </div>
        <div className="tiny muted" style={{ marginTop: 20, display: 'flex', gap: 8, alignItems: 'center' }}>
          <Icon name="info" size={14} /> Based on official sources — verify before filing.
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-box">
          <div className="caps">Local demo</div>
          <h2 style={{ marginTop: 8 }}>Choose who you are</h2>
          <p className="secondary" style={{ marginTop: 8 }}>One click, no passwords. Each person sees what their role allows.</p>
          {usingSupabase() && <div className="form-error">Supabase is configured, but Supabase Auth sign-in isn’t wired yet. Demo roles work only if the demo rows are seeded in your project.</div>}
          <div className="roles">
            {ROLES.map((r, i) => {
              const u = DEMO_USERS[r.key];
              return (
                <form key={r.key} action={demoSignIn} className="rise" style={{ ['--i' as string]: i + 1 }}>
                  <input type="hidden" name="role" value={r.key} />
                  <button className="role-btn" type="submit" data-role={r.key}>
                    <Avatar name={u.name} large />
                    <span style={{ minWidth: 0 }}>
                      <span className="rn">{u.name} <span className="chip">{r.role}</span></span>
                      <span className="rd">{u.title} · {r.desc}</span>
                    </span>
                    <span className="go"><Icon name="arrowRight" size={16} /></span>
                  </button>
                </form>
              );
            })}
          </div>
          <details style={{ marginTop: 20 }}>
            <summary className="btn btn-ghost" style={{ paddingLeft: 0 }}><Icon name="plus" size={14} />Start a fresh, empty company instead</summary>
            <form action={startFreshCompany} className="panel panel-body" style={{ marginTop: 10, display: 'grid', gap: 12 }}>
              <label className="field"><span>Company name</span><input className="input" name="name" placeholder="e.g. Nilgiri Labs Pvt Ltd" required /></label>
              <label className="field"><span>Your name</span><input className="input" name="you" placeholder="e.g. Priya" /></label>
              <button className="btn btn-primary" type="submit">Create and start setup <span className="arrow">→</span></button>
            </form>
          </details>
          <div style={{ marginTop: 40 }}><Lockup height={18} /></div>
        </div>
      </main>
    </div>
  );
}
