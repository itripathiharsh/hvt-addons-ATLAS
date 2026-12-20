// PARTIAL Supabase adapter (see README → "What's not done").
// It talks to PostgREST with the service-role key (server only, never shipped to the browser),
// loads the org's tables into the same DB shape the domain code uses, and on write upserts
// changed rows / deletes removed rows table by table. Good enough for small teams and for
// proving the schema; a production build should move the hot paths (answer submit, scheduler
// tick) to targeted queries or RPCs, and add a row-level lock around the scheduler.
import type { DB, TableName } from "../types";
import { TABLES } from "../types";
import { emptyDB } from "../seed/seed";

const KEYS: Partial<Record<TableName, string[]>> = {
  memberships: ["org_id", "person_id"],
  team_members: ["team_id", "person_id"],
  schedules: ["team_id"],
  checkin_tasks: ["checkin_id", "task_ref", "kind"],
  person_tasks: ["person_id", "task_ref"],
};
const keyCols = (t: TableName) => KEYS[t] ?? ["id"];
const rowKey = (t: TableName, r: Record<string, unknown>) => keyCols(t).map((k) => String(r[k])).join("|");

export class SupabaseStore {
  readonly mode = "supabase" as const;
  constructor(private url: string, private key: string) {}

  private headers(extra: Record<string, string> = {}) {
    return { apikey: this.key, Authorization: `Bearer ${this.key}`, "Content-Type": "application/json", ...extra };
  }

  private async select(table: TableName): Promise<Record<string, unknown>[]> {
    const res = await fetch(`${this.url}/rest/v1/${table}?select=*`, { headers: this.headers(), cache: "no-store" });
    if (!res.ok) throw new Error(`Supabase select ${table}: ${res.status} ${await res.text()}`);
    return res.json();
  }

  async read(): Promise<DB> {
    const db = emptyDB();
    const rows = await Promise.all(TABLES.map((t) => this.select(t)));
    TABLES.forEach((t, i) => ((db as unknown as Record<string, unknown[]>)[t] = rows[i]));
    db.meta.demo_clock = null;
    return db;
  }

  async write<T>(fn: (db: DB) => T | Promise<T>): Promise<T> {
    const db = await this.read();
    const before = JSON.parse(JSON.stringify(db)) as DB;
    const out = await fn(db);
    for (const t of TABLES) {
      const prev = new Map((before[t] as unknown as Record<string, unknown>[]).map((r) => [rowKey(t, r), JSON.stringify(r)]));
      const next = db[t] as unknown as Record<string, unknown>[];
      const changed = next.filter((r) => prev.get(rowKey(t, r)) !== JSON.stringify(r));
      const nextKeys = new Set(next.map((r) => rowKey(t, r)));
      const removed = [...prev.keys()].filter((k) => !nextKeys.has(k));
      if (changed.length) {
        const res = await fetch(`${this.url}/rest/v1/${t}?on_conflict=${keyCols(t).join(",")}`, {
          method: "POST",
          headers: this.headers({ Prefer: "resolution=merge-duplicates,return=minimal" }),
          body: JSON.stringify(changed),
        });
        if (!res.ok) throw new Error(`Supabase upsert ${t}: ${res.status} ${await res.text()}`);
      }
      for (const k of removed) {
        const parts = k.split("|");
        const q = keyCols(t).map((c, i) => `${c}=eq.${encodeURIComponent(parts[i])}`).join("&");
        const res = await fetch(`${this.url}/rest/v1/${t}?${q}`, { method: "DELETE", headers: this.headers() });
        if (!res.ok) throw new Error(`Supabase delete ${t}: ${res.status}`);
      }
    }
    return out;
  }
}
