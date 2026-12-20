"use client";
import { Fragment, useState } from "react";
import { useFetch, useLiveVersion } from "@/components/client";
import { PageHeader } from "@/components/PageHeader";
import { Empty, SkelList } from "@/components/Skeleton";
import { IconMail, IconWebhook } from "@/components/Icons";
import type { AuditEntry, OutboxMessage, WebhookEvent } from "@/lib/types";

type O = { emails: OutboxMessage[]; webhooks: WebhookEvent[]; audit: AuditEntry[] };
const t = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function Outbox({ isManager }: { isManager: boolean }) {
  const v = useLiveVersion();
  const o = useFetch<O>("/api/app/outbox", [v]);
  const [tab, setTab] = useState<"emails" | "webhooks" | "audit">("emails");
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="page">
      <PageHeader title={isManager ? "Outbox & webhooks" : "Emails"} sub={isManager ? "In demo mode emails aren’t sent: they land here. Webhooks are what Atlas would receive." : "Emails Deskly has sent you, such as “your guest has arrived”. In demo mode they land here."}>
        {isManager && (
          <div className="seg">
            <button className={tab === "emails" ? "on" : ""} onClick={() => setTab("emails")}>Emails</button>
            <button className={tab === "webhooks" ? "on" : ""} onClick={() => setTab("webhooks")}>Webhooks</button>
            <button className={tab === "audit" ? "on" : ""} onClick={() => setTab("audit")}>Audit log</button>
          </div>
        )}
      </PageHeader>
      {!o.data ? <div className="card"><SkelList rows={4} /></div> : tab === "emails" ? (
        o.data.emails.length === 0 ? <Empty icon={<IconMail />} title="No emails yet">Invite a visitor, or check one in at the front desk, and the emails appear here.</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>To</th><th>Subject</th><th>Kind</th><th>Sent</th></tr></thead>
              <tbody>
                {o.data.emails.map((m) => (
                  <Fragment key={m.id}>
                    <tr onClick={() => setOpen(open === m.id ? null : m.id)} style={{ cursor: "pointer" }}>
                      <td className="tiny truncate" style={{ maxWidth: 200 }}>{m.to_email ?? "—"}</td>
                      <td><b>{m.subject}</b></td>
                      <td><span className={`badge ${m.kind === "visitor.arrived" ? "badge-ok" : m.kind === "visitor.walk_in" ? "badge-warn" : "badge-sky"}`}>{m.kind}</span></td>
                      <td className="mono tiny nowrap">{t(m.created_at)}</td>
                    </tr>
                    {open === m.id && <tr><td colSpan={4} className="small secondary" style={{ background: "var(--bg-2)" }}>{m.body}{m.link && <> · <a className="accent" href={m.link}>{m.link}</a></>}</td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : tab === "webhooks" ? (
        o.data.webhooks.length === 0 ? <Empty icon={<IconWebhook />} title="No events yet">desk.checked_in, desk.no_show, visitor.arrived, room.booked and room.released appear here.</Empty> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Event</th><th>Payload</th><th>At</th></tr></thead>
              <tbody>
                {o.data.webhooks.map((w) => (
                  <tr key={w.id}>
                    <td><span className="badge badge-sky mono">{w.type}</span></td>
                    <td className="mono micro" style={{ maxWidth: 520, whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{JSON.stringify(w.payload)}</td>
                    <td className="mono tiny nowrap">{t(w.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Action</th><th>Detail</th><th>Actor</th><th>At</th></tr></thead>
            <tbody>
              {o.data.audit.map((a) => (
                <tr key={a.id}><td className="mono tiny">{a.action}</td><td className="tiny">{a.detail}</td><td className="mono micro">{a.actor}</td><td className="mono tiny nowrap">{t(a.at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
