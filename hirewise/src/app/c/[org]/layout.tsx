import { notFound } from 'next/navigation';
import { orgBySlug } from '@/lib/services/core';
import { CareersFooter, CareersNav } from '@/components/careers';

export const dynamic = 'force-dynamic';

/** White or ink text on the company's brand colour, whichever reads better. */
function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#ffffff';
  const n = parseInt(m[1]!, 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.42 ? '#16121f' : '#ffffff';
}

export default async function CareersLayout({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org: slug } = await params;
  const org = await orgBySlug(slug);
  if (!org) notFound();
  return (
    <div className="careers" style={{ ['--brand' as string]: org.brand_color, ['--brand-ink' as string]: inkOn(org.brand_color) }}>
      <CareersNav org={org} base={`/c/${org.slug}`} />
      <main style={{ flex: 1 }}>{children}</main>
      <CareersFooter org={org} />
    </div>
  );
}
