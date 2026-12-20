import Link from 'next/link';
import type { Job, Organisation } from '@/lib/types';
import { EMPLOYMENT_LABEL, experienceRange, initials, isClosingSoon, locationLabel, salaryRange } from '@/lib/format';
import { Icon, PoweredByHirewise } from './brand';

export function CompanyLogo({ org, size = 30 }: { org: Organisation; size?: number }) {
  if (org.logo_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={org.logo_url} alt="" width={size} height={size} style={{ borderRadius: 8 }} />;
  }
  return (
    <span className="tile" style={{ width: size, height: size }}>
      {initials(org.name)}
    </span>
  );
}

export function CareersNav({ org, base }: { org: Organisation; base: string }) {
  return (
    <header className="c-nav">
      <div className="wrap">
        <Link href={base} className="c-logo">
          <CompanyLogo org={org} />
          <span>{org.name}</span>
        </Link>
        <nav aria-label="Careers">
          <Link href={`${base}#life`} className="top-hide-sm">
            Life at {org.name.split(' ')[0]}
          </Link>
          <Link href={`${base}#roles`} className="btn btn-ink btn-sm">
            Open roles
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function CareersFooter({ org }: { org: Organisation }) {
  return (
    <footer className="c-footer">
      <div className="wrap">
        <span>
          © {new Date().getFullYear()} {org.name}
          {org.locations.length ? ` · ${org.locations.join(' · ')}` : ''}
        </span>
        <PoweredByHirewise />
      </div>
    </footer>
  );
}

export function JobRow({ job, href, now }: { job: Job; href: string; now: Date }) {
  const salary = salaryRange(job);
  const exp = experienceRange(job);
  return (
    <Link href={href} className="job-row">
      <div style={{ minWidth: 0 }}>
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <h3>{job.title}</h3>
          {isClosingSoon(job, now) && <span className="badge badge-amber">Closing soon</span>}
        </div>
        <div className="meta">
          <span>{locationLabel(job)}</span>
          <span>{EMPLOYMENT_LABEL[job.employment_type]}</span>
          {exp && <span>{exp}</span>}
          {salary && <span className="pay">{salary}</span>}
        </div>
      </div>
      <span className="arrow" aria-hidden>
        <Icon name="arrow" size={15} />
      </span>
    </Link>
  );
}

/** Pass ref/source through links so attribution survives navigation without cookies or JS. */
export function trackingQuery(sp: Record<string, string | string[] | undefined>): string {
  const q = new URLSearchParams();
  const pick = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined);
  const ref = pick('ref');
  const src = pick('utm_source') ?? pick('src');
  const detail = pick('utm_campaign') ?? pick('src_detail');
  if (ref) q.set('ref', ref.slice(0, 40));
  if (src) q.set('src', src.slice(0, 40));
  if (detail) q.set('src_detail', detail.slice(0, 120));
  const s = q.toString();
  return s ? `?${s}` : '';
}
