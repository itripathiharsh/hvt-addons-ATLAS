// The one data layer. Everything reads and writes through getStore().
//  - No Supabase env vars → LocalStore, a JSON file at .data/db.json (demo mode).
//  - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY → SupabaseStore (partial; see README).
import type { DB } from "../types";
import { LocalStore } from "./local";
import { SupabaseStore } from "./supabase";

export interface Store {
  readonly mode: "local" | "supabase";
  read(): Promise<DB>;
  /** Runs fn against a fresh snapshot and persists whatever it changed. Writes are serialised. */
  write<T>(fn: (db: DB) => T | Promise<T>): Promise<T>;
  reset?(): Promise<void>;
}

const g = globalThis as unknown as { __standupStore?: Store };

export function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getStore(): Store {
  if (!g.__standupStore) {
    g.__standupStore = isSupabaseConfigured()
      ? new SupabaseStore(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
      : new LocalStore(process.env.STANDUP_DATA_FILE || ".data/db.json");
  }
  return g.__standupStore;
}

/** "Now", honouring the demo clock in local mode. */
export function clockNow(db: DB): Date {
  const c = db.meta.demo_clock;
  if (!c || isSupabaseConfigured()) return new Date();
  return new Date(c.sim_ms + (Date.now() - c.set_at_ms));
}
