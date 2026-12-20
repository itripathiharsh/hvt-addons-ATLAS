import Link from 'next/link';
import { ByHVT, Icon, Wordmark } from '@/components/brand';
import { DEMO_USERS, DEMO_ORG_SLUG } from '@/lib/db/seed';
import { ROLE_LABEL } from '@/lib/auth';
import { initials } from '@/lib/format';
import { isSupabaseMode } from '@/lib/db';
import { resetDemo, signInAs } from '../app/actions';

export const metadata = { title: 'Sign in · Hirewise demo' };
export const dynamic = 'force-dynamic';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; reset?: string }> }) {
  const sp = await searchParams;
  return (
    <div className="login">
      <section className="login-left">
        <div className="between">
          <Wordmark />
          <Link href={`/c/${DEMO_ORG_SLUG}`} className="btn btn-ghost btn-sm">
            Careers site <Icon name="arrow" size={13} />
          </Link>
        </div>
        <h1 className="rise">Pick who you want to be.</h1>
        <p className="rise rise-1">
          This demo runs on your machine with sample data for Sahyadri Labs, a fictional company in Pune. Each person sees Hirewise the way their role
          allows. No password needed.
        </p>
        <div className="row" style={{ marginTop: 32, gap: 16, flexWrap: 'wrap' }}>
          <ByHVT label />
          {!isSupabaseMode() && (
            <form action={resetDemo}>
              <button className="btn btn-quiet btn-sm" type="submit">
                Reset demo data
              </button>
            </form>
          )}
        </div>
      </section>
      <section className="login-right">
        {sp.error && (
          <div className="alert alert-error" style={{ maxWidth: 560 }}>
            That demo user wasn’t found. Try resetting the demo data.
          </div>
        )}
        {sp.reset && (
          <div className="alert alert-success" style={{ maxWidth: 560 }}>
            <Icon name="check" size={16} /> Demo data reset to a fresh copy.
          </div>
        )}
        <div className="eyebrow">Sign in as</div>
        <div className="login-grid">
          {DEMO_USERS.map((u, i) => (
            <form key={u.email} action={signInAs} className={`rise rise-${i + 1}`}>
              <input type="hidden" name="email" value={u.email} />
              <button type="submit" className="card card-hover role-card">
                <div className="avatar avatar-lg">{initials(u.name)}</div>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ fontWeight: 600, fontSize: 15 }}>{u.name}</b>
                    <span className="badge">{ROLE_LABEL[u.role]}</span>
                  </div>
                  <p className="muted" style={{ fontSize: 13, marginTop: 3 }}>
                    {u.blurb}
                  </p>
                </div>
                <span className="go">
                  <Icon name="arrow" size={16} />
                </span>
              </button>
            </form>
          ))}
        </div>
      </section>
    </div>
  );
}
