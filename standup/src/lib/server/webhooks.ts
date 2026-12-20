import { hmac } from "../crypto";
import { getStore, isSupabaseConfigured } from "../store";

export function isAllowedWebhookUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
    if (!h) return false;
    const localDev = process.env.NODE_ENV !== "production" && !isSupabaseConfigured();
    if (localDev && (h === "localhost" || h === "127.0.0.1")) return true;
    if (u.protocol !== "https:") return false;
    if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return false;
    if (h === "::1" || h === "::" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) return false;
    const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (ipv4) {
      const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
      if (a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Sends queued webhook deliveries. Atomically claims pending rows inside store.write()
 * before sending so concurrent flush/cron calls never double-deliver.
 * Signature: header Standup-Signature: t=<unix>,v1=<hex hmac_sha256(secret, `${t}.${body}`)>
 */
export async function flushWebhooks(): Promise<number> {
  const store = getStore();
  const staleCutoff = Date.now() - 60_000;
  const claimed = await store.write((db) => {
    const pick = db.webhook_deliveries.filter(
      (d) =>
        d.status === "pending" ||
        (d.status === "failed" && d.attempts < 5) ||
        (d.status === "sending" && d.claimed_at && Date.parse(d.claimed_at) < staleCutoff),
    );
    const nowIso = new Date().toISOString();
    const jobs = pick.map((d) => {
      d.status = "sending";
      d.claimed_at = nowIso;
      const ep = db.webhook_endpoints.find((e) => e.id === d.endpoint_id);
      return { id: d.id, event: d.event, payload: d.payload, url: ep?.url ?? null, secret: ep?.secret ?? null };
    });
    return jobs;
  });
  if (!claimed.length) return 0;

  const results: Record<string, { status: "delivered" | "failed"; code: number | null }> = {};
  await Promise.all(
    claimed.map(async (d) => {
      if (!d.url || !d.secret || !isAllowedWebhookUrl(d.url)) {
        results[d.id] = { status: "failed", code: null };
        return;
      }
      const body = JSON.stringify(d.payload);
      const t = Math.floor(Date.now() / 1000);
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5000);
        const res = await fetch(d.url, {
          method: "POST",
          redirect: "manual",
          headers: { "Content-Type": "application/json", "Standup-Event": d.event, "Standup-Signature": `t=${t},v1=${hmac(d.secret, `${t}.${body}`)}` },
          body,
          signal: ctrl.signal,
        });
        clearTimeout(timer);
        results[d.id] = { status: res.ok ? "delivered" : "failed", code: res.status };
      } catch {
        results[d.id] = { status: "failed", code: null };
      }
    }),
  );
  await store.write((db2) => {
    for (const d of db2.webhook_deliveries) {
      const r = results[d.id];
      if (!r) continue;
      d.status = r.status;
      d.claimed_at = null;
      d.response_code = r.code;
      d.attempts += 1;
    }
    if (db2.webhook_deliveries.length > 300) db2.webhook_deliveries.splice(0, db2.webhook_deliveries.length - 300);
  });
  return Object.keys(results).length;
}

export function flushSoon() {
  setTimeout(() => void flushWebhooks().catch(() => undefined), 10);
}
