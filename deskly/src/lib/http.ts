import { NextResponse, type NextRequest } from "next/server";
import { DomainError } from "./domain";
import { data } from "./data";
import { getSessionPerson } from "./session";
import type { Person, Role } from "./types";

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
}

export function errorResponse(e: unknown) {
  if (e instanceof DomainError) return json({ error: { code: e.code, message: e.message } }, e.status);
  console.error(e);
  return json({ error: { code: "internal", message: "Something went wrong on our side." } }, 500);
}

type Handler<C> = (req: NextRequest, ctx: C) => Promise<Response>;

/** Wrap a route handler: DomainErrors become JSON with the right status. */
export function route<C>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      await data.tickJobs();
      return await fn(req, ctx);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** For in-app routes: the demo session person, optionally restricted by role. */
export async function sessionOrThrow(roles?: Role[]): Promise<Person> {
  const p = await getSessionPerson();
  if (!p) throw new DomainError("unauthenticated", "Sign in first.", 401);
  if (roles && !roles.includes(p.role)) throw new DomainError("forbidden", "Your role can't do that.", 403);
  return p;
}

/** For /api/v1: `Authorization: Bearer dk_live_…`. */
export async function apiKeyOrThrow(req: NextRequest) {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Bearer\s+(\S+)$/i);
  if (!m) throw new DomainError("unauthenticated", "Send Authorization: Bearer dk_live_…", 401);
  const k = await data.verifyApiKey(m[1]);
  if (!k) throw new DomainError("unauthenticated", "That API key is not valid or was revoked.", 401);
  return k;
}

export async function body<T = Record<string, unknown>>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new DomainError("invalid_json", "Send a JSON body.", 400);
  }
}

export function baseUrl(req: Request): string {
  if (process.env.DESKLY_PUBLIC_URL) return process.env.DESKLY_PUBLIC_URL.replace(/\/$/, "");
  const u = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host;
  const proto = req.headers.get("x-forwarded-proto") ?? u.protocol.replace(":", "");
  return `${proto}://${host}`;
}
