"use client";
import { useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

/** fetch JSON from our own API; throws ApiError with the server's message. */
export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { ...(init?.json !== undefined ? { "content-type": "application/json" } : {}), ...init?.headers },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(body?.error?.code ?? "error", body?.error?.message ?? `Request failed (${res.status})`, res.status);
  return body as T;
}

type ToastKind = "ok" | "error" | "info";
export function toast(message: string, kind: ToastKind = "ok") {
  window.dispatchEvent(new CustomEvent("deskly:toast", { detail: { message, kind } }));
}

/**
 * Live updates. Local mode streams the store's version over server-sent
 * events; in Supabase this is where a Realtime channel subscription goes.
 * One shared EventSource per tab (browsers allow only ~6 connections per
 * origin on HTTP/1.1, so one stream per component would starve fetches).
 */
const live = { v: 0, subs: new Set<(n: number) => void>(), es: null as EventSource | null, poll: null as ReturnType<typeof setInterval> | null };
function liveStart() {
  if (live.es || live.poll) return;
  const bump = (n: number) => {
    if (n !== live.v) {
      live.v = n;
      for (const s of live.subs) s(n);
    }
  };
  if (typeof EventSource !== "undefined") {
    live.es = new EventSource("/api/app/stream");
    live.es.onmessage = (e) => bump(Number(e.data));
  } else {
    live.poll = setInterval(() => api<{ version: number }>("/api/app/version").then((r) => bump(r.version)).catch(() => {}), 4000);
  }
}
function liveStop() {
  if (live.subs.size) return;
  live.es?.close();
  live.es = null;
  if (live.poll) clearInterval(live.poll);
  live.poll = null;
}

/** Returns a number that changes whenever the data changed. */
export function useLiveVersion(): number {
  const [v, setV] = useState(live.v);
  useEffect(() => {
    live.subs.add(setV);
    liveStart();
    return () => {
      live.subs.delete(setV);
      setTimeout(liveStop, 1000);
    };
  }, []);
  return v;
}

/** Fetch JSON and refetch when `deps` change (including the live version). */
export function useFetch<T>(url: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const reload = () => {
    if (!url) return;
    const n = ++seq.current;
    api<T>(url)
      .then((d) => n === seq.current && (setData(d), setError(null)))
      .catch((e) => n === seq.current && setError(e.message));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(reload, [url, ...deps]);
  return { data, error, reload, setData };
}

export { initials } from "./initials";
