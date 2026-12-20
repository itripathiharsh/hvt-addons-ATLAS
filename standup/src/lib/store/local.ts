import { promises as fs } from "node:fs";
import path from "node:path";
import type { DB } from "../types";
import { TABLES } from "../types";
import { seedDB } from "../seed/seed";

const g = globalThis as unknown as { __standupLock?: Promise<unknown> };

export class LocalStore {
  readonly mode = "local" as const;
  private file: string;
  constructor(file: string) {
    this.file = path.resolve(/*turbopackIgnore: true*/ process.cwd(), file);
  }

  private async load(): Promise<DB> {
    try {
      const raw = await fs.readFile(this.file, "utf8");
      const db = JSON.parse(raw) as DB;
      for (const t of TABLES) if (!Array.isArray(db[t])) (db as unknown as Record<string, unknown[]>)[t] = [];
      return db;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
      const db = seedDB();
      await this.save(db);
      return db;
    }
  }

  private async save(db: DB) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 1));
    await fs.rename(tmp, this.file);
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const prev = g.__standupLock ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    g.__standupLock = next.catch(() => undefined);
    return next;
  }

  read(): Promise<DB> {
    return this.serial(() => this.load());
  }

  write<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
    return this.serial(async () => {
      const db = await this.load();
      const out = await fn(db);
      await this.save(db);
      return out;
    });
  }

  async reset() {
    await this.serial(async () => this.save(seedDB()));
  }
}
