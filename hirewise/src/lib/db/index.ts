import type { FileStore, Repo } from './repo';
import { LocalFiles, LocalRepo } from './local';
import { SupabaseFiles, SupabaseRepo } from './supabase';

export type { Repo, FileStore, Row } from './repo';

export function isSupabaseMode(): boolean {
  return !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

let repo: Repo | null = null;
let files: FileStore | null = null;

export function db(): Repo {
  if (!repo) repo = isSupabaseMode() ? new SupabaseRepo() : new LocalRepo();
  return repo;
}

export function storage(): FileStore {
  if (!files) files = isSupabaseMode() ? new SupabaseFiles() : new LocalFiles();
  return files;
}
