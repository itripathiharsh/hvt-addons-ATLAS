import { db, storage } from '@/lib/db';
import { getSession, HIRING_ROLES } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Resume viewer for signed-in staff. kind = applicant | referral. Never public. */
export async function GET(req: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const session = await getSession();
  if (!session) return new Response('Sign in to view resumes.', { status: 401 });
  const { kind, id } = await params;
  let path: string | null = null;
  let name = 'resume';
  let mime = 'application/pdf';
  if (kind === 'applicant') {
    const a = await db().get('applicants', id);
    if (!a || a.org_id !== session.org.id) return new Response('Not found', { status: 404 });
    if (!HIRING_ROLES.includes(session.role)) return new Response('Forbidden', { status: 403 });
    if (session.role === 'hiring_manager') {
      const job = await db().get('jobs', a.job_id);
      if (job?.hiring_manager_id !== session.person.id) return new Response('Forbidden', { status: 403 });
    }
    path = a.resume_path;
    name = a.resume_name || name;
    mime = a.resume_mime || mime;
  } else if (kind === 'referral') {
    const r = await db().get('referrals', id);
    if (!r || r.org_id !== session.org.id) return new Response('Not found', { status: 404 });
    const allowed = ['owner', 'admin', 'recruiter'].includes(session.role) || r.referrer_id === session.person.id;
    if (!allowed) return new Response('Forbidden', { status: 403 });
    path = r.resume_path;
    mime = path?.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf';
  } else {
    return new Response('Not found', { status: 404 });
  }
  if (!path) return new Response('No resume', { status: 404 });
  const bytes = await storage().get(path);
  if (!bytes) return new Response('Not found', { status: 404 });
  const download = new URL(req.url).searchParams.get('download') === '1' || !mime.includes('pdf');
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': mime,
      'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${name.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
      'X-Frame-Options': 'SAMEORIGIN',
    },
  });
}
