import Link from "next/link";
import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { sha256 } from "@/lib/util";
import { PageHead } from "@/components/ui";
import { IconArrowRight } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Outbox" };

export default async function Outbox({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const sp = await searchParams;
  const { org } = await requireSession(["owner", "admin"]);
  const store = getStore();
  const msgs = (await store.all("outbox", { orgId: org.id })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const parts = await store.all("participation");
  const used = new Set(parts.filter((p) => p.responded).flatMap((p) => p.tokens.map((t) => t.hash)));
  const surveys = new Map((await store.all("surveys", { orgId: org.id })).map((s) => [s.id, s]));
  return (
    <>
      <PageHead title="Outbox" sub="Local demo only. These are the emails Pulse would have sent. Open any link to answer as that person, on your phone or here. In production they go out by email and the links are not stored.">
        <span className="badge">{msgs.length} emails</span>
      </PageHead>
      {sp.sent !== undefined && <div className="notice notice-good" style={{ marginBottom: 14 }}>{sp.sent} reminders queued.</div>}
      {msgs.length === 0 ? <div className="empty">Nothing sent yet.</div> : (
        <div className="stack" style={{ gap: 8 }}>
          {msgs.slice(0, 200).map((m, i) => {
            const token = m.link.split("/a/")[1] ?? "";
            const done = used.has(sha256(token));
            const s = surveys.get(m.surveyId);
            return (
              <div key={m.id} className="card card-tight rise row between" style={{ ["--i" as string]: Math.min(i, 15), alignItems: "flex-start", gap: 16 } as CSSProperties}>
                <div style={{ minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 6, marginBottom: 4 }}>
                    <span className={m.kind === "invite" ? "badge badge-rose" : "badge badge-warn"}>{m.kind}</span>
                    <strong style={{ fontSize: 13.5 }}>{m.toName}</strong>
                    <span className="muted" style={{ fontSize: 12.5 }}>&lt;{m.to}&gt;</span>
                    <span className="muted" style={{ fontSize: 12 }}>· {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</span>
                  </div>
                  <div style={{ fontWeight: 600 }}>{m.subject}</div>
                  <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{m.body}</div>
                </div>
                <div style={{ flex: "none" }}>
                  {done ? <span className="badge badge-good">Answered</span> : s?.status !== "open" ? <span className="badge">Closed</span> : (
                    <Link className="btn btn-sm btn-primary" href={m.link} target="_blank" data-testid="answer-link">Open link <IconArrowRight /></Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
