import { ADMIN_ROLES, requireRole } from '@/lib/auth';
import { careersUrl } from '@/lib/services/core';
import { SubmitButton, CopyButton } from '@/components/client';
import { PageHead } from '@/components/ui';
import { Icon } from '@/components/brand';
import { saveSite } from '../actions';

export default async function SiteSettings({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const session = await requireRole(ADMIN_ROLES);
  const sp = await searchParams;
  const { org } = session;
  const url = careersUrl(org);
  return (
    <>
      <PageHead title="Careers site" sub="Your brand leads on these pages. Hirewise only shows a small “Powered by” link in the footer.">
        <a href={`/c/${org.slug}`} target="_blank" rel="noopener" className="btn btn-ghost">
          <Icon name="external" size={14} /> Open site
        </a>
      </PageHead>
      {sp.saved && (
        <div className="alert alert-success" style={{ marginBottom: 14 }}>
          <Icon name="check" size={16} /> Saved. The careers site is updated.
        </div>
      )}
      <div className="copy-box rise" style={{ marginBottom: 16 }}>
        <code>{url}</code>
        <CopyButton text={url} />
      </div>
      <form action={saveSite} className="two-col">
        <div className="card form-section rise rise-1">
          <label className="field">
            <span>Company name</span>
            <input className="input" name="name" defaultValue={org.name} />
          </label>
          <label className="field">
            <span>Headline</span>
            <input className="input" name="tagline" defaultValue={org.tagline} maxLength={160} />
          </label>
          <label className="field">
            <span>About us</span>
            <textarea className="textarea" name="about" defaultValue={org.about} />
          </label>
          <label className="field">
            <span>Life at {org.name}</span>
            <textarea className="textarea" name="life_at" defaultValue={org.life_at} />
          </label>
          <label className="field">
            <span>
              Perks <span className="hint">one per line: Title | description</span>
            </span>
            <textarea className="textarea" name="perks" defaultValue={org.perks.map((p) => `${p.title} | ${p.body}`).join('\n')} style={{ minHeight: 140 }} />
          </label>
        </div>
        <div className="card form-section rise rise-2">
          <label className="field">
            <span>Brand colour</span>
            <div className="row">
              <input type="color" name="brand_color" defaultValue={org.brand_color} style={{ width: 48, height: 40, border: 0, background: 'none', padding: 0 }} />
              <span className="mono muted">{org.brand_color}</span>
            </div>
          </label>
          <label className="field">
            <span>Office locations <span className="hint">comma separated</span></span>
            <input className="input" name="locations" defaultValue={org.locations.join(', ')} />
          </label>
          <label className="field">
            <span>Keep applications for (months)</span>
            <input className="input" type="number" name="retention_months" min={1} max={60} defaultValue={org.retention_months} />
            <span className="hint">Shown to applicants in the consent text. Data is deleted automatically after this.</span>
          </label>
          <label className="check">
            <input type="checkbox" name="leaderboard_enabled" defaultChecked={org.leaderboard_enabled} /> Show the referral leaderboard to employees
          </label>
          <div className="alert alert-info" style={{ fontSize: 13 }}>
            Custom domains, cover images and extra themes are coming later. Today every site uses the light theme.
          </div>
          <SubmitButton>Save site</SubmitButton>
        </div>
      </form>
    </>
  );
}
