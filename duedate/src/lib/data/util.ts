import type { TableName, Tables } from './types';

export type Where<T> = Partial<{ [K in keyof T]: T[K] | T[K][] }>;

export interface Db {
  readonly kind: 'local' | 'supabase';
  list<T extends TableName>(table: T, where?: Where<Tables[T]>): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  /** Inserts rows. Rows violating a unique key are rejected (throws). */
  insert<T extends TableName>(table: T, rows: Tables[T] | Tables[T][]): Promise<void>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]>;
  remove<T extends TableName>(table: T, id: string): Promise<void>;
}

export interface FileStore {
  put(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  get(path: string): Promise<{ bytes: Uint8Array; mime: string } | null>;
}

/** Unique keys enforced by both adapters (mirrors the SQL constraints). */
export const UNIQUE_KEYS: Partial<Record<TableName, string[][]>> = {
  obligations: [['org_id', 'entity_id', 'rule_key', 'period_label']],
  memberships: [['org_id', 'user_id']],
  org_rule_settings: [['org_id', 'rule_key']],
  rules: [['key', 'version']],
  api_keys: [['key_hash']],
  ical_tokens: [['token']],
  entity_facts: [['entity_id']],
  org_settings: [['org_id']],
};


export function matches<T>(row: T, where?: Where<T>): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (v === undefined) continue;
    const actual = (row as Record<string, unknown>)[k];
    if (Array.isArray(v)) { if (!v.includes(actual as never)) return false; }
    else if (actual !== v) return false;
  }
  return true;
}
