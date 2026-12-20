import { db, files } from '@/lib/data/db';
import { checkFileSig } from '@/lib/signed-url';

/** Private proof download. Needs a signed link from the app (valid 10 minutes). */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const q = new URL(req.url).searchParams;
  if (!checkFileSig(id, q.get('exp'), q.get('sig'))) return new Response('Link expired or invalid. Open the file again from Duedate.', { status: 403 });
  const row = await db().get('obligation_files', id);
  if (!row) return new Response('Not found', { status: 404 });
  const file = await files().get(row.storage_path);
  if (!file) return new Response('File missing from storage', { status: 404 });
  return new Response(new Blob([file.bytes as BlobPart], { type: row.mime }), {
    headers: {
      'content-type': row.mime,
      'content-disposition': `inline; filename="${row.file_name.replace(/"/g, '')}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
