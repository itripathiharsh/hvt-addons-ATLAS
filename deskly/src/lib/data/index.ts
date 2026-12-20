/**
 * The one data layer. Every page, route and job calls `data.*`.
 *
 * - No Supabase env vars → the local demo store (.data/db.json), fully featured.
 * - NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY → the Supabase adapter
 *   for the operations it implements; the rest return a clear 501 until wired.
 */
import * as local from "./local";
import { DomainError } from "../domain";
import { supabaseAdapter } from "./supabase";

export const dataMode: "local" | "supabase" =
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY ? "supabase" : "local";

type Internal = "DomainError" | "bookDeskInDb" | "bookRoomInDb" | "materializeRecurringInDb" | "capacityCount";
type LocalFns = Omit<typeof local, Internal>;
type Asyncify<T> = { [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
export type DataLayer = Asyncify<LocalFns>;

function build(): DataLayer {
  const out: Record<string, unknown> = {};
  const impl = dataMode === "supabase" ? (supabaseAdapter() as Record<string, unknown>) : null;
  for (const [name, fn] of Object.entries(local)) {
    if (typeof fn !== "function" || name === "DomainError" || name.endsWith("InDb") || name === "capacityCount") continue;
    if (!impl) {
      out[name] = async (...args: unknown[]) => (fn as (...a: unknown[]) => unknown)(...args);
    } else if (typeof impl[name] === "function") {
      out[name] = impl[name];
    } else if (name === "tickJobs") {
      out[name] = async () => undefined; // pg_cron runs the jobs in Supabase
    } else {
      out[name] = async () => {
        throw new DomainError("not_implemented", `"${name}" is not wired to the Supabase adapter yet. Run without Supabase env vars to use the local demo store.`, 501);
      };
    }
  }
  return out as DataLayer;
}

export const data: DataLayer = build();
export type { PublicPerson, BookDeskInput, BookRoomInput, FloorLayout, JobResult } from "./local";
