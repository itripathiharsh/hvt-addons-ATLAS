/**
 * Live updates for the local demo store: a server-sent event with the store
 * version whenever anything changes. (Supabase mode would use Realtime.)
 */
import { subscribe, dbVersion } from "@/lib/data/store";
import { data } from "@/lib/data";
import { getSessionPerson } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await getSessionPerson();
  if (!me) return new Response(JSON.stringify({ error: { code: "unauthenticated", message: "Sign in first." } }), { status: 401, headers: { "content-type": "application/json" } });
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (s: string) => {
        try {
          controller.enqueue(enc.encode(s));
        } catch {
          cleanup();
        }
      };
      send(`retry: 3000\ndata: ${dbVersion()}\n\n`);
      const unsub = subscribe((v) => send(`data: ${v}\n\n`));
      // Heartbeat keeps proxies from closing the stream, and runs the lazy jobs
      // (no-show release etc.) so an open map updates at 11:00 by itself.
      const beat = setInterval(() => {
        send(`: ping\n\n`);
        data.tickJobs().catch(() => {});
      }, 20_000);
      cleanup = () => {
        unsub();
        clearInterval(beat);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive", "x-accel-buffering": "no" },
  });
}
