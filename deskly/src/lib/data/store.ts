/**
 * Local demo store: the whole database as one JSON file at .data/db.json.
 * Writes are synchronous read-modify-write inside one Node process, so a
 * mutation is atomic with respect to other requests (the same guarantee the
 * Postgres constraints give in Supabase mode).
 */
import fs from "node:fs";
import path from "node:path";
import type { DB } from "../types";
import { buildSeed } from "./seed";

const DATA_DIR = process.env.DESKLY_DATA_DIR || path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "db.json");

type Cache = { db: DB; mtime: number };
const g = globalThis as unknown as { __desklyDb?: Cache; __desklyListeners?: Set<(v: number) => void> };

function load(): DB {
  const cached = g.__desklyDb;
  let mtime = 0;
  try {
    mtime = fs.statSync(FILE).mtimeMs;
  } catch {
    const db = buildSeed();
    persist(db);
    return db;
  }
  if (cached && cached.mtime === mtime) return cached.db;
  const db = JSON.parse(fs.readFileSync(FILE, "utf8")) as DB;
  g.__desklyDb = { db, mtime };
  return db;
}

function persist(db: DB) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, FILE);
  g.__desklyDb = { db, mtime: fs.statSync(FILE).mtimeMs };
}

/** Read-only snapshot. Do not mutate the result. */
export function readDb(): DB {
  return load();
}

/**
 * Run a mutation against a private copy; commit only if it does not throw.
 * The function must be synchronous so no other request interleaves.
 */
export function mutate<T>(fn: (db: DB) => T): T {
  const draft = structuredClone(load());
  const result = fn(draft);
  if (result instanceof Promise) throw new Error("mutate() callbacks must be synchronous");
  draft.version += 1;
  persist(draft);
  notify(draft.version);
  return result;
}

export function resetDb(now = new Date()): DB {
  const db = buildSeed(now);
  const prev = g.__desklyDb?.db.version ?? 0;
  db.version = prev + 1;
  persist(db);
  notify(db.version);
  return db;
}

export function dbVersion(): number {
  return load().version;
}

function notify(v: number) {
  for (const l of g.__desklyListeners ?? []) {
    try {
      l(v);
    } catch {
      /* listener gone */
    }
  }
}

export function subscribe(listener: (v: number) => void): () => void {
  g.__desklyListeners ??= new Set();
  g.__desklyListeners.add(listener);
  return () => g.__desklyListeners?.delete(listener);
}
