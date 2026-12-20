import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { rateLimit } from '@/lib/domain/applications';
import { submitApplication } from '@/lib/services/applications';
import { verifyTurnstile, turnstileEnabled } from '@/lib/turnstile';
import { refCookieName } from '@/lib/refcookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function num(v: FormDataEntryValue | null): number | null {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/,/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function str(v: FormDataEntryValue | null, max = 300): string {
  return typeof v === 'string' ? v.slice(0, max) : '';
}
function url(v: FormDataEntryValue | null): string | undefined {
  const s = str(v, 300).trim();
  if (!s) return undefined;
  const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    return new URL(withProto).toString();
  } catch {
    return undefined;
  }
}

/**
 * Plain HTML form POST (works with JavaScript off). Redirects with 303 to the
 * "application received" page, or back to the form with ?error=<code>.
 */
export async function POST(req: Request) {
  const form = await req.formData();
  const orgSlug = str(form.get('org'), 80);
  const jobSlug = str(form.get('job'), 80);
  const origin = new URL(req.url).origin;
  const back = (error: string) =>
    NextResponse.redirect(`${origin}/c/${orgSlug}/jobs/${jobSlug}/apply?error=${error}${form.get('ref') ? `&ref=${encodeURIComponent(str(form.get('ref'), 40))}` : ''}`, 303);

  const org = await db().find('organisations', { slug: orgSlug });
  const job = org ? await db().find('jobs', { org_id: org.id, slug: jobSlug }) : null;
  if (!org || !job) return new NextResponse('Not found', { status: 404 });

  // Honeypot: real people never see this field. Bots get a polite, fake success.
  if (str(form.get('company_website')).trim()) {
    return NextResponse.redirect(`${origin}/c/${orgSlug}/applied/thanks`, 303);
  }

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0]!.trim() || req.headers.get('x-real-ip') || 'local';
  if (!rateLimit(`apply:${ip}`, { limit: 8, windowMs: 10 * 60_000 }).ok) return back('rate_limited');

  if (turnstileEnabled()) {
    const ok = await verifyTurnstile(str(form.get('cf-turnstile-response'), 4000), ip);
    if (!ok) return back('captcha');
  }

  const file = form.get('resume');
  const resume =
    file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0
      ? { bytes: new Uint8Array(await file.arrayBuffer()), filename: file.name || 'resume' }
      : null;

  const answers: Record<string, string> = {};
  for (const [k, v] of form.entries()) {
    if (k.startsWith('q_') && typeof v === 'string') answers[k.slice(2)] = v.slice(0, 2000);
  }

  const cookieRef = req.headers
    .get('cookie')
    ?.split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(refCookieName(orgSlug) + '='))
    ?.split('=')[1];

  const safeCookieRef = (() => {
    if (!cookieRef) return null;
    try {
      return decodeURIComponent(cookieRef);
    } catch {
      return null;
    }
  })();
  const formRef = str(form.get('ref'), 40) || null;
  let chosenRef = safeCookieRef || formRef;
  if (safeCookieRef && formRef && safeCookieRef !== formRef) {
    // Only let an existing first-touch cookie beat ?ref= when the cookie resolves to a real referral link.
    const { resolveReferralCode } = await import('@/lib/services/referrals');
    const cookieValid = await resolveReferralCode(org.id, safeCookieRef);
    if (!cookieValid) chosenRef = formRef;
  }

  const result = await submitApplication({
    org,
    job,
    name: str(form.get('name'), 120),
    email: str(form.get('email'), 200),
    phone: str(form.get('phone'), 30),
    city: str(form.get('city'), 80),
    links: { linkedin: url(form.get('linkedin')), github: url(form.get('github')), portfolio: url(form.get('portfolio')) },
    noticeDays: num(form.get('notice_days')),
    currentCtc: num(form.get('current_ctc_lpa')),
    expectedCtc: num(form.get('expected_ctc_lpa')),
    answers,
    consent: form.get('consent') === 'yes',
    resume,
    refCode: chosenRef,
    source: str(form.get('src'), 40) || null,
    sourceDetail: str(form.get('src_detail'), 120) || null,
  });
  if (!result.ok) return back(result.error);
  return NextResponse.redirect(`${origin}/c/${orgSlug}/applied/${result.applicant.status_token}`, 303);
}
