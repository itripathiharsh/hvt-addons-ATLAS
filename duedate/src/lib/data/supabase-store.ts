/**
 * Supabase adapter (server-side, service-role key). Implements the same tiny Db
 * interface as the local store, so the service layer runs unchanged on Postgres.
 *
 * Status: data + storage are implemented; Supabase Auth sign-in is NOT wired yet
 * (the app still uses demo sign-in). See README → "Not done yet".
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { TableName, Tables } from './types';
import type { Db, FileStore, Where } from './util';

export class SupabaseStore implements Db {
  readonly kind = 'supabase' as const;
  private client: SupabaseClient;
  private bucket = process.env.SUPABASE_PROOF_BUCKET || 'proofs';

  constructor() {
    this.client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  async list<T extends TableName>(table: T, where?: Where<Tables[T]>): Promise<Tables[T][]> {
    let q = this.client.from(table).select('*');
    for (const [k, v] of Object.entries(where ?? {})) {
      if (v === undefined) continue;
      q = Array.isArray(v) ? q.in(k, v) : v === null ? q.is(k, null) : q.eq(k, v as string);
    }
    const { data, error } = await q;
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data ?? []) as Tables[T][];
  }

  async get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null> {
    const { data, error } = await this.client.from(table).select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`${table}: ${error.message}`);
    return (data as Tables[T]) ?? null;
  }

  async insert<T extends TableName>(table: T, rows: Tables[T] | Tables[T][]): Promise<void> {
    const { error } = await this.client.from(table).insert(rows as never);
    if (error) {
      if (error.code === '23505') { const e = new Error(`unique violation on ${table}`); e.name = 'UniqueViolation'; throw e; }
      throw new Error(`${table}: ${error.message}`);
    }
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]> {
    const { data, error } = await this.client.from(table).update(patch as never).eq('id', id).select('*').single();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as Tables[T];
  }

  async remove<T extends TableName>(table: T, id: string): Promise<void> {
    const { error } = await this.client.from(table).delete().eq('id', id);
    if (error) throw new Error(`${table}: ${error.message}`);
  }

  files(): FileStore {
    const storage = this.client.storage.from(this.bucket);
    return {
      async put(p, bytes, mime) {
        const { error } = await storage.upload(p, bytes, { contentType: mime, upsert: false });
        if (error) throw new Error(`storage: ${error.message}`);
      },
      async get(p) {
        const { data, error } = await storage.download(p);
        if (error || !data) return null;
        return { bytes: new Uint8Array(await data.arrayBuffer()), mime: data.type || 'application/octet-stream' };
      },
    };
  }
}
