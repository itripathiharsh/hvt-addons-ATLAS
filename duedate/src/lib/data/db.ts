/**
 * The one data layer. Everything in the app reads and writes through `db()`.
 *
 *  - No SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY → LocalStore: JSON file at .data/db.json,
 *    seeded with a fictional company on first use.
 *  - Both set → SupabaseStore (server-side, service role; every query is scoped by org_id
 *    in the service layer, and RLS in supabase/migrations protects direct client access).
 *
 * The interface is deliberately tiny (table + equality filter) so both adapters stay honest.
 */
import 'server-only';
import type { TableName, Tables } from './types';
import { LocalStore } from './local-store';
import { SupabaseStore } from './supabase-store';

export * from './util';
import type { Db, FileStore } from './util';

export function usingSupabase(): boolean {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

const g = globalThis as unknown as { __duedateDb?: Db; __duedateFiles?: FileStore };

export function db(): Db {
  if (!g.__duedateDb) g.__duedateDb = usingSupabase() ? new SupabaseStore() : new LocalStore();
  return g.__duedateDb;
}

export function files(): FileStore {
  if (!g.__duedateFiles) {
    const store = db();
    g.__duedateFiles = store instanceof SupabaseStore ? store.files() : (store as LocalStore).files();
  }
  return g.__duedateFiles;
}

