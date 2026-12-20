import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Participation, TableName, Tables } from "./types";
import type { Store } from "./store";

/**
 * Supabase adapter (production). Server-side only, uses the service-role key, which bypasses RLS.
 * RLS still denies every browser (anon / authenticated) read of `responses` and `answers`;
 * see supabase/migrations/0002_rls.sql. Threshold logic stays in src/lib/results.ts.
 *
 * Status: written against the schema in supabase/migrations, not yet run against a live project.
 * See README "What's not done".
 */
const toSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function mapKeys(obj: Record<string, unknown>, fn: (k: string) => string) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[fn(k)] = v;
  return out;
}

export class SupabaseStore implements Store {
  readonly mode = "supabase" as const;
  private sb: SupabaseClient;

  constructor(url: string, serviceKey: string) {
    this.sb = createClient(url, serviceKey, { auth: { persistSession: false } });
  }

  async all<T extends TableName>(table: T, match?: Partial<Tables[T]>): Promise<Tables[T][]> {
    const out: Tables[T][] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      let q = this.sb.from(table).select("*").range(from, from + page - 1);
      if (match) q = q.match(mapKeys(match as unknown as Record<string, unknown>, toSnake));
      const { data, error } = await q;
      if (error) throw new Error(`supabase ${table}: ${error.message}`);
      out.push(...(data ?? []).map((r) => mapKeys(r, toCamel) as unknown as Tables[T]));
      if (!data || data.length < page) break;
    }
    return out;
  }

  async get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null> {
    const { data, error } = await this.sb.from(table).select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`supabase ${table}: ${error.message}`);
    return data ? (mapKeys(data, toCamel) as unknown as Tables[T]) : null;
  }

  async insert<T extends TableName>(table: T, rows: Tables[T][]): Promise<void> {
    if (!rows.length) return;
    const { error } = await this.sb.from(table).insert(rows.map((r) => mapKeys(r as unknown as Record<string, unknown>, toSnake)));
    if (error) throw new Error(`supabase ${table}: ${error.message}`);
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T] | null> {
    const { data, error } = await this.sb
      .from(table)
      .update(mapKeys(patch as unknown as Record<string, unknown>, toSnake))
      .eq("id", id)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(`supabase ${table}: ${error.message}`);
    return data ? (mapKeys(data, toCamel) as unknown as Tables[T]) : null;
  }

  async remove<T extends TableName>(table: T, match: Partial<Tables[T]>): Promise<number> {
    const { count, error } = await this.sb
      .from(table)
      .delete({ count: "exact" })
      .match(mapKeys(match as unknown as Record<string, unknown>, toSnake));
    if (error) throw new Error(`supabase ${table}: ${error.message}`);
    return count ?? 0;
  }

  /** Uses the pulse_submit() SQL function so the participation flag and the response land atomically. */
  async recordSubmission(input: Parameters<Store["recordSubmission"]>[0]): Promise<boolean> {
    const { data, error } = await this.sb.rpc("pulse_submit", {
      p_participation_id: input.participationId,
      p_responded_on: input.respondedOn,
      p_response: mapKeys(input.response as unknown as Record<string, unknown>, toSnake),
      p_answers: input.answers.map((a) => mapKeys(a as unknown as Record<string, unknown>, toSnake)),
    });
    if (error) throw new Error(`supabase pulse_submit: ${error.message}`);
    return data === true;
  }

  async findParticipationByTokenHash(hash: string): Promise<Participation | null> {
    const { data, error } = await this.sb
      .from("participation")
      .select("*")
      .contains("tokens", [{ hash }])
      .maybeSingle();
    if (error) throw new Error(`supabase participation: ${error.message}`);
    return data ? (mapKeys(data, toCamel) as unknown as Participation) : null;
  }
}
