import { NextResponse } from "next/server";
import type { ApiKey, DB } from "../types";
import { API_KEY_PREFIX, sha256 } from "../crypto";
import { clockNow, getStore } from "../store";
import { flushSoon } from "./webhooks";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const err = (status: number, message: string) => json({ error: { status, message } }, status);

function findKey(db: DB, req: Request): ApiKey {
  const auth = req.headers.get("authorization") ?? "";
  const m = auth.match(/^Bearer\s+(\S+)$/i);
  if (!m || !m[1].startsWith(API_KEY_PREFIX)) throw new ApiError(401, "Missing or malformed Authorization: Bearer su_live_… header");
  const hash = sha256(m[1]);
  const key = db.api_keys.find((k) => k.key_hash === hash && !k.revoked_at);
  if (!key) throw new ApiError(401, "Unknown or revoked API key");
  return key;
}

export interface ApiCtx {
  db: DB;
  key: ApiKey;
  orgId: string;
  now: Date;
}

/** Read-only API handler. */
export async function apiRead(req: Request, fn: (c: ApiCtx) => unknown | Promise<unknown>) {
  try {
    const db = await getStore().read();
    const key = findKey(db, req);
    const out = await fn({ db, key, orgId: key.org_id, now: clockNow(db) });
    void getStore().write((d) => {
      const k = d.api_keys.find((x) => x.id === key.id);
      if (k) k.last_used_at = new Date().toISOString();
    });
    return out instanceof Response ? out : json(out);
  } catch (e) {
    return handle(e);
  }
}

/** Mutating API handler: runs inside one store write. */
export async function apiWrite(req: Request, fn: (c: ApiCtx, body: Record<string, unknown>) => unknown) {
  let body: Record<string, unknown> = {};
  try {
    const text = await req.text();
    body = text ? JSON.parse(text) : {};
    if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ApiError(400, "Body must be a JSON object");
  } catch (e) {
    return handle(e instanceof ApiError ? e : new ApiError(400, "Body is not valid JSON"));
  }
  try {
    const out = await getStore().write((db) => {
      const key = findKey(db, req);
      key.last_used_at = new Date().toISOString();
      return fn({ db, key, orgId: key.org_id, now: clockNow(db) }, body);
    });
    flushSoon();
    return json(out);
  } catch (e) {
    return handle(e);
  }
}

function handle(e: unknown) {
  if (e instanceof ApiError) return err(e.status, e.message);
  console.error(e);
  return err(500, "Internal error");
}

export const str = (v: unknown, field: string, opts: { required?: boolean; max?: number } = {}): string | null => {
  if (v === undefined || v === null || v === "") {
    if (opts.required) throw new ApiError(422, `${field} is required`);
    return null;
  }
  if (typeof v !== "string") throw new ApiError(422, `${field} must be a string`);
  if (opts.max && v.length > opts.max) throw new ApiError(422, `${field} is too long (max ${opts.max})`);
  return v.trim();
};

export const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
