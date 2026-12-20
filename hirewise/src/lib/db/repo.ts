import type { TableName, Tables } from '../types';

export type Row<T extends TableName> = Tables[T];
export type NewRow<T extends TableName> = Omit<Row<T>, 'id' | 'created_at'> &
  Partial<Pick<Row<T>, 'id' | 'created_at'>>;

export interface ListOptions<T extends TableName> {
  orderBy?: keyof Row<T> & string;
  desc?: boolean;
  limit?: number;
}

/**
 * The only way the app touches data. Two implementations:
 *  - LocalRepo: .data/db.json (demo mode, no credentials)
 *  - SupabaseRepo: Postgres via the service role (server only; RLS protects direct client access)
 * Filters are simple equality matches; richer filtering happens in services.
 */
export interface Repo {
  readonly mode: 'local' | 'supabase';
  list<T extends TableName>(table: T, where?: Partial<Row<T>>, opts?: ListOptions<T>): Promise<Row<T>[]>;
  get<T extends TableName>(table: T, id: string): Promise<Row<T> | null>;
  find<T extends TableName>(table: T, where: Partial<Row<T>>): Promise<Row<T> | null>;
  insert<T extends TableName>(table: T, row: NewRow<T>): Promise<Row<T>>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>): Promise<Row<T> | null>;
  remove<T extends TableName>(table: T, id: string): Promise<void>;
}

/** Private file storage for resumes. Nothing here is ever served directly. */
export interface FileStore {
  put(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(path: string): Promise<Uint8Array | null>;
  remove(path: string): Promise<void>;
}
