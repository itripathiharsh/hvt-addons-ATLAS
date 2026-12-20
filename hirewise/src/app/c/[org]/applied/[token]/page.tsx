import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { orgBySlug } from '@/lib/services/core';
import { publicStatus } from '@/lib/domain/applications';
import { formatDate } from '@/lib/format';
import { Icon } from '@/components/brand';

export const metadata: Metadata = { title: 'Application status', robots: { index: false } };

export default async function Applied({ params }: { params: Promise<{ org: string; token: string }> }) {
  const { org: o, token } = await params;
  const org = await orgBySlug(o);
  if (!org) notFound();

  // Honeypot catches land here too, with nothing stored.
  const applicant = token === 'thanks' ? null : await db().find('applicants', { org_id: org.id, status_token: token });
  if (!applicant && token !== 'thanks') notFound();
  const job = applicant ? await db().get('jobs', applicant.job_id) : null;
  const status = applicant ? publicStatus(applicant.status) : 'Received';
  const steps = ['Received', 'In review', 'Closed'] as const;
  const idx = status === 'Hired' ? 2 : steps.indexOf(status as (typeof steps)[number]);

  return (
    <div className="apply-wrap" style={{ textAlign: 'center', maxWidth: 640 }}>
      <div style={{ display: 'grid', placeItems: 'center', marginTop: 24 }}>
        <div className="success-mark">
          <Icon name="check" size={34} />
        </div>
      </div>
      <h1 className="rise rise-1 display" style={{ fontSize: 'clamp(32px,5vw,48px)', lineHeight: 1.05, marginTop: 28 }}>
        {applicant && applicant.status !== 'received' ? 'Your application' : 'We got your application'}
      </h1>
      <p className="secondary rise rise-2" style={{ marginTop: 10, fontSize: 16.5 }}>
        {job ? (
          <>
            Thanks, {applicant!.name.split(' ')[0]}. Your application for <b>{job.title}</b> at {org.name} is with the team. A person reads
            every one.
          </>
        ) : (
          <>Thanks for applying to {org.name}.</>
        )}
      </p>

      {applicant && (
        <div className="card card-pad rise rise-3" style={{ marginTop: 28, textAlign: 'left', display: 'grid', gap: 16 }}>
          <div className="between">
            <b style={{ fontWeight: 600 }}>Where it stands</b>
            <span className="muted" style={{ fontSize: 13 }}>
              Applied {formatDate(applicant.created_at)}
            </span>
          </div>
          <div className="status-steps">
            {steps.map((s, i) => (
              <div key={s} className={i <= idx ? 'on' : ''}>
                Step {i + 1}
                <b>{s === 'Closed' && status === 'Hired' ? 'Offer accepted' : s}</b>
              </div>
            ))}
          </div>
          <p className="muted" style={{ fontSize: 13.5 }}>
            Bookmark this page to check back. We also sent the link to {applicant.email}. Your data is kept until{' '}
            {formatDate(applicant.retain_until)}; reply to that email to have it deleted sooner.
          </p>
        </div>
      )}
      <Link href={`/c/${org.slug}#roles`} className="btn btn-ghost btn-lg rise rise-4" style={{ marginTop: 28 }}>
        See other roles at {org.name}
      </Link>
    </div>
  );
}
