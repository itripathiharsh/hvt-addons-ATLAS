import type { AnswerRow, Participation, ResponseRow, TableName, Tables } from "./types";

/**
 * The one data layer. Every read and write in the app goes through a Store.
 * Two adapters: LocalStore (.data/db.json, no credentials) and SupabaseStore (production).
 *
 * Raw `responses` / `answers` reads are only made by src/lib/results.ts, which applies the
 * minimum-group-size rule before anything leaves the server. tests/anonymity.test.ts checks this.
 */
export interface Store {
  readonly mode: "local" | "supabase";
  all<T extends TableName>(table: T, match?: Partial<Tables[T]>): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  insert<T extends TableName>(table: T, rows: Tables[T][]): Promise<void>;
  update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T] | null>;
  remove<T extends TableName>(table: T, match: Partial<Tables[T]>): Promise<number>;
  /**
   * Atomically: mark the participation responded (day only) and store the anonymous response.
   * Returns false if the participation was already used. The response row gets no link back.
   */
  recordSubmission(input: {
    participationId: string;
    respondedOn: string;
    response: ResponseRow;
    answers: AnswerRow[];
  }): Promise<boolean>;
  findParticipationByTokenHash(hash: string): Promise<Participation | null>;
  /** Local demo only: wipe and re-seed. */
  reset?(): Promise<void>;
}

export function matches<T extends object>(row: T, match?: Partial<T>): boolean {
  if (!match) return true;
  for (const k of Object.keys(match) as (keyof T)[]) {
    if (match[k] === undefined) continue;
    if (row[k] !== match[k]) return false;
  }
  return true;
}
