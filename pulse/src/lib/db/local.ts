import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";
import type { DB, Participation, TableName, Tables } from "./types";
import { matches, type Store } from "./store";

export const EMPTY_DB = (): DB => ({
  meta: { version: 1, seededAt: new Date().toISOString() },
  organisations: [],
  memberships: [],
  people: [],
  questions: [],
  surveys: [],
  survey_questions: [],
  participation: [],
  responses: [],
  answers: [],
  actions: [],
  api_keys: [],
  outbox: [],
  audit_log: [],
});

/** Local demo store persisted to .data/db.json. Single process, synchronous writes. */
export class LocalStore implements Store {
  readonly mode = "local" as const;
  private cache: { mtimeMs: number; db: DB } | null = null;

  constructor(
    private file: string,
    private seed: () => DB,
  ) {}

  private load(): DB {
    if (!fs.existsSync(this.file)) {
      const db = this.seed();
      this.save(db);
      return db;
    }
    const mtimeMs = fs.statSync(this.file).mtimeMs;
    if (this.cache && this.cache.mtimeMs === mtimeMs) return this.cache.db;
    const db = JSON.parse(fs.readFileSync(this.file, "utf8")) as DB;
    this.cache = { mtimeMs, db };
    return db;
  }

  private save(db: DB) {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    const json = JSON.stringify(db);
    try {
      fs.writeFileSync(tmp, json);
      fs.renameSync(tmp, this.file);
    } catch {
      fs.writeFileSync(this.file, json);
    }
    this.cache = { mtimeMs: fs.statSync(this.file).mtimeMs, db };
  }

  private mutate<R>(fn: (db: DB) => R): R {
    const db = this.load();
    const result = fn(db);
    this.save(db);
    return result;
  }

  async all<T extends TableName>(table: T, match?: Partial<Tables[T]>): Promise<Tables[T][]> {
    const rows = this.load()[table] as Tables[T][];
    return structuredClone(rows.filter((r) => matches(r, match)));
  }

  async get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null> {
    const rows = this.load()[table] as unknown as (Tables[T] & { id: string })[];
    const row = rows.find((r) => r.id === id);
    return row ? structuredClone(row) : null;
  }

  async insert<T extends TableName>(table: T, rows: Tables[T][]): Promise<void> {
    this.mutate((db) => {
      (db[table] as Tables[T][]).push(...structuredClone(rows));
    });
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T] | null> {
    return this.mutate((db) => {
      const rows = db[table] as unknown as (Tables[T] & { id: string })[];
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, structuredClone(patch));
      return structuredClone(row);
    });
  }

  async remove<T extends TableName>(table: T, match: Partial<Tables[T]>): Promise<number> {
    return this.mutate((db) => {
      const rows = db[table] as Tables[T][];
      const keep = rows.filter((r) => !matches(r, match));
      const removed = rows.length - keep.length;
      (db[table] as Tables[T][]) = keep;
      return removed;
    });
  }

  async recordSubmission(input: Parameters<Store["recordSubmission"]>[0]): Promise<boolean> {
    return this.mutate((db) => {
      const p = db.participation.find((x) => x.id === input.participationId);
      if (!p || p.responded) return false;
      p.responded = true;
      p.respondedOn = input.respondedOn;
      // Insert at a random position so storage order can't be matched against participation order.
      const at = db.responses.length === 0 ? 0 : randomInt(db.responses.length + 1);
      db.responses.splice(at, 0, structuredClone(input.response));
      for (const a of input.answers) {
        const ai = db.answers.length === 0 ? 0 : randomInt(db.answers.length + 1);
        db.answers.splice(ai, 0, structuredClone(a));
      }
      return true;
    });
  }

  async findParticipationByTokenHash(hash: string): Promise<Participation | null> {
    const p = this.load().participation.find((x) => x.tokens.some((t) => t.hash === hash));
    return p ? structuredClone(p) : null;
  }

  async reset(): Promise<void> {
    this.save(this.seed());
  }

  /** Tests only. */
  replace(db: DB) {
    this.save(db);
  }
}
