import { ImageResponse } from 'next/og';
import { orgBySlug } from '@/lib/services/core';
import { jobBySlug } from '@/lib/services/jobs';
import { locationLabel, EMPLOYMENT_LABEL } from '@/lib/format';

export const runtime = 'nodejs';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Job opening';

/** Share preview for LinkedIn and WhatsApp, in the company's brand colour. */
export default async function OgImage({ params }: { params: Promise<{ org: string; job: string }> }) {
  const { org: o, job: j } = await params;
  const org = await orgBySlug(o);
  const job = org ? await jobBySlug(org.id, j) : null;
  const brand = org?.brand_color ?? '#6E56CF';
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: `linear-gradient(135deg, ${brand} 0%, #111114 120%)`,
          color: 'white',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34, fontWeight: 700 }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: 'rgba(255,255,255,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {(org?.name ?? 'H').slice(0, 1)}
          </div>
          {org?.name ?? 'Careers'}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ fontSize: 30, opacity: 0.8 }}>We’re hiring</div>
          <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -2, lineHeight: 1.05 }}>{job?.title ?? 'Open roles'}</div>
          {job && (
            <div style={{ fontSize: 30, opacity: 0.85 }}>
              {job.department} · {locationLabel(job)} · {EMPLOYMENT_LABEL[job.employment_type]}
            </div>
          )}
        </div>
        <div style={{ fontSize: 22, opacity: 0.6 }}>Powered by Hirewise</div>
      </div>
    ),
    size,
  );
}
