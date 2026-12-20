import path from "node:path";
import { LocalStore } from "./local";
import { SupabaseStore } from "./supabase";
import type { Store } from "./store";
import { buildSeed } from "../seed";

export type { Store } from "./store";

const g = globalThis as unknown as { __pulseStore?: Store };

export function isSupabaseConfigured() {
  return !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** The single entry point to data. Supabase when configured, otherwise the local demo store. */
export function getStore(): Store {
  if (g.__pulseStore) return g.__pulseStore;
  if (isSupabaseConfigured()) {
    g.__pulseStore = new SupabaseStore(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  } else {
    const file = path.resolve(process.cwd(), process.env.PULSE_DATA_FILE || ".data/db.json");
    g.__pulseStore = new LocalStore(file, () => buildSeed());
  }
  return g.__pulseStore;
}

/** Tests only. */
export function setStore(store: Store | undefined) {
  g.__pulseStore = store;
}
