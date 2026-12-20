import { db, storage } from '@/lib/db';
import { verifyResumeSignature } from '@/lib/security';

export const dynamic = 'force-dynamic';

/** Signed, 1-hour resume links handed to Atlas in API responses and webhooks. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = new URL(req.url).searchParams;
  if (!verifyResumeSignature(id, p.get('exp'), p.get('sig'))) {
    return new Response('This link has expired or is not valid.', { status: 403 });
  }
  const a = await db().get('applicants', id);
  if (!a?.resume_path) return new Response('Not found', { status: 404 });
  const bytes = await storage().get(a.resume_path);
  if (!bytes) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': a.resume_mime || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${(a.resume_name || 'resume').replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
