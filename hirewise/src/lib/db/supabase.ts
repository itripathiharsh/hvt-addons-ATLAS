// Supabase adapter: same Repo contract, backed by Postgres through the service role key.
// Server-only. Every service call already scopes by org_id; RLS (see supabase/migrations)
// protects any direct client access with the anon key.
//
// Status: implemented against the schema in supabase/migrations, but not yet exercised
// against a live project. See README "What's not done".

import type { SupabaseClient } from '@supabase/supabase-js';
import type { TableName } from '../types';
import type { FileStore, ListOptions, NewRow, Repo, Row } from './repo';

let client: SupabaseClient | null = null;

async function sb(): Promise<SupabaseClient> {
  if (client) return client;
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

function clean<T extends object>(where?: Partial<T>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(where ?? {})) if (v !== undefined) out[k] = v;
  return out;
}

export class SupabaseRepo implements Repo {
  readonly mode = 'supabase' as const;

  async list<T extends TableName>(table: T, where?: Partial<Row<T>>, opts?: ListOptions<T>) {
    const c = await sb();
    let q = c.from(table).select('*');
    for (const [k, v] of Object.entries(clean(where))) q = v === null ? q.is(k, null) : q.eq(k, v as never);
    if (opts?.orderBy) q = q.order(opts.orderBy, { ascending: !opts.desc });
    if (opts?.limit) q = q.limit(opts.limit);
    const { data, error } = await q;
    if (error) throw new Error(`[supabase] list ${table}: ${error.message}`);
    return (data ?? []) as Row<T>[];
  }

  async get<T extends TableName>(table: T, id: string) {
    const c = await sb();
    const { data, error } = await c.from(table).select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`[supabase] get ${table}: ${error.message}`);
    return (data ?? null) as Row<T> | null;
  }

  async find<T extends TableName>(table: T, where: Partial<Row<T>>) {
    const rows = await this.list(table, where, { limit: 1 });
    return rows[0] ?? null;
  }

  async insert<T extends TableName>(table: T, row: NewRow<T>) {
    const c = await sb();
    const { data, error } = await c.from(table).insert(row as never).select('*').single();
    if (error) throw new Error(`[supabase] insert ${table}: ${error.message}`);
    return data as Row<T>;
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>) {
    const c = await sb();
    const { data, error } = await c.from(table).update(patch as never).eq('id', id).select('*').maybeSingle();
    if (error) throw new Error(`[supabase] update ${table}: ${error.message}`);
    return (data ?? null) as Row<T> | null;
  }

  async remove<T extends TableName>(table: T, id: string) {
    const c = await sb();
    const { error } = await c.from(table).delete().eq('id', id);
    if (error) throw new Error(`[supabase] delete ${table}: ${error.message}`);
  }
}

export class SupabaseFiles implements FileStore {
  private bucket = process.env.SUPABASE_RESUME_BUCKET || 'resumes';
  async put(path: string, bytes: Uint8Array, contentType: string) {
    const c = await sb();
    const { error } = await c.storage.from(this.bucket).upload(path, bytes, { contentType, upsert: true });
    if (error) throw new Error(`[supabase] upload: ${error.message}`);
  }
  async get(path: string) {
    const c = await sb();
    const { data, error } = await c.storage.from(this.bucket).download(path);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  }
  async remove(path: string) {
    const c = await sb();
    await c.storage.from(this.bucket).remove([path]);
  }
}
