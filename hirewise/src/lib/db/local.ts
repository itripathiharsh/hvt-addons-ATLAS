import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { TABLES, type TableName } from '../types';
import type { FileStore, ListOptions, NewRow, Repo, Row } from './repo';
import { buildSeed } from './seed';

type DB = { [K in TableName]: Row<K>[] } & { _meta?: { seeded_at: string; version: number } };

export const DATA_DIR = path.join(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOADS = path.join(DATA_DIR, 'uploads');

function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function emptyDb(): DB {
  const db = {} as DB;
  for (const t of TABLES) (db as unknown as Record<string, unknown[]>)[t] = [];
  return db;
}

/** Reads, mutates and writes synchronously, so one Node process never interleaves two writes. */
function load(): DB {
  ensureDir(DATA_DIR);
  if (!fs.existsSync(DB_FILE)) {
    const seeded = seedNow();
    return seeded;
  }
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  const db = JSON.parse(raw) as DB;
  for (const t of TABLES) if (!Array.isArray(db[t])) (db as unknown as Record<string, unknown[]>)[t] = [];
  return db;
}

function save(db: DB) {
  ensureDir(DATA_DIR);
  const tmp = DB_FILE + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
  fs.renameSync(tmp, DB_FILE);
}

function matches<T>(row: T, where?: Partial<T>): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (v === undefined) continue;
    if ((row as Record<string, unknown>)[k] !== v) return false;
  }
  return true;
}

export function seedNow(): DB {
  const db = emptyDb();
  const seed = buildSeed(new Date());
  for (const t of TABLES) (db as unknown as Record<string, unknown[]>)[t] = (seed.rows[t] ?? []) as unknown[];
  db._meta = { seeded_at: new Date().toISOString(), version: 1 };
  // Wipe uploads and write seeded resumes.
  if (fs.existsSync(UPLOADS)) fs.rmSync(UPLOADS, { recursive: true, force: true });
  for (const f of seed.files) {
    const p = safePath(f.path);
    ensureDir(path.dirname(p));
    fs.writeFileSync(p, f.bytes);
  }
  save(db);
  return db;
}

function safePath(rel: string): string {
  const p = path.resolve(UPLOADS, rel);
  if (!p.startsWith(path.resolve(UPLOADS) + path.sep)) throw new Error('Invalid storage path');
  return p;
}

export class LocalRepo implements Repo {
  readonly mode = 'local' as const;

  async list<T extends TableName>(table: T, where?: Partial<Row<T>>, opts?: ListOptions<T>) {
    let rows = (load()[table] as Row<T>[]).filter((r) => matches(r, where));
    if (opts?.orderBy) {
      const k = opts.orderBy;
      rows = rows.sort((a, b) => {
        const av = a[k] as unknown as string | number | null;
        const bv = b[k] as unknown as string | number | null;
        if (av == bv) return 0;
        if (av == null) return 1;
        if (bv == null) return -1;
        return (av < bv ? -1 : 1) * (opts.desc ? -1 : 1);
      });
    }
    if (opts?.limit) rows = rows.slice(0, opts.limit);
    return structuredClone(rows);
  }

  async get<T extends TableName>(table: T, id: string) {
    const row = (load()[table] as Row<T>[]).find((r) => (r as { id: string }).id === id);
    return row ? structuredClone(row) : null;
  }

  async find<T extends TableName>(table: T, where: Partial<Row<T>>) {
    const row = (load()[table] as Row<T>[]).find((r) => matches(r, where));
    return row ? structuredClone(row) : null;
  }

  async insert<T extends TableName>(table: T, row: NewRow<T>) {
    const db = load();
    const full = {
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
      ...row,
    } as unknown as Row<T>;
    (db[table] as Row<T>[]).push(full);
    save(db);
    return structuredClone(full);
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Row<T>>) {
    const db = load();
    const rows = db[table] as Row<T>[];
    const i = rows.findIndex((r) => (r as { id: string }).id === id);
    if (i < 0) return null;
    const next = { ...rows[i]!, ...patch, id } as Row<T>;
    if ('updated_at' in (next as object)) (next as { updated_at: string }).updated_at = new Date().toISOString();
    rows[i] = next;
    save(db);
    return structuredClone(next);
  }

  async remove<T extends TableName>(table: T, id: string) {
    const db = load();
    (db as unknown as Record<string, { id: string }[]>)[table] = (db[table] as unknown as { id: string }[]).filter(
      (r) => r.id !== id,
    );
    save(db);
  }
}

export class LocalFiles implements FileStore {
  async put(rel: string, bytes: Uint8Array) {
    const p = safePath(rel);
    ensureDir(path.dirname(p));
    fs.writeFileSync(p, bytes);
  }
  async get(rel: string) {
    const p = safePath(rel);
    return fs.existsSync(p) ? new Uint8Array(fs.readFileSync(p)) : null;
  }
  async remove(rel: string) {
    const p = safePath(rel);
    if (fs.existsSync(p)) fs.rmSync(p);
  }
}
