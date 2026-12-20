"use client";

import { useActionState, useState } from "react";
import { addWebhook, createApiKey } from "@/app/actions";

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-sm" onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); }}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export function CreateKeyForm() {
  const [state, action, pending] = useActionState(createApiKey, null);
  return (
    <div className="stack">
      <form action={action} className="row wrap" style={{ gap: 8 }}>
        <input name="name" className="input" placeholder="Key name, e.g. Atlas production" defaultValue="Atlas" aria-label="Key name" style={{ maxWidth: 280, flex: "1 1 180px" }} maxLength={60} />
        <button className="btn btn-primary" disabled={pending}>{pending ? "Creating…" : "Create API key"}</button>
      </form>
      {state?.error && <div className="alert">{state.error}</div>}
      {state?.key && (
        <div className="stack-sm enter">
          <div className="alert alert-amber t-sm"><strong>Copy this key now.</strong> It is shown once: Standup stores only a SHA-256 hash.</div>
          <div className="row" style={{ gap: 8 }}><div className="keybox grow" data-testid="new-key">{state.key}</div><Copy text={state.key} /></div>
          <div className="code">curl -H &quot;Authorization: Bearer {state.key}&quot; {typeof window !== "undefined" ? window.location.origin : ""}/api/v1/summary?team=atlas_team_payroll</div>
        </div>
      )}
    </div>
  );
}

export function AddWebhookForm({ events }: { events: string[] }) {
  const [state, action, pending] = useActionState(addWebhook, null);
  return (
    <div className="stack">
      <form action={action} className="stack" style={{ gap: 8 }}>
        <input name="url" className="input" placeholder="https://atlas.example.com/api/webhooks/standup" aria-label="Endpoint URL" required />
        <div className="row wrap" style={{ gap: 6 }}>
          {events.map((e) => (
            <label key={e} className="opt opt-inline"><input type="checkbox" name="event" value={e} defaultChecked={e.startsWith("blocker")} /><span className="mono t-xs">{e}</span></label>
          ))}
        </div>
        <div><button className="btn btn-sm" disabled={pending}>Add endpoint</button></div>
      </form>
      {state?.error && <div className="alert">{state.error}</div>}
      {state?.secret && (
        <div className="stack-sm enter">
          <div className="alert alert-amber t-sm">Signing secret, shown once. Verify <code>Standup-Signature: t=…,v1=HMAC_SHA256(secret, t + &quot;.&quot; + body)</code>.</div>
          <div className="row" style={{ gap: 8 }}><div className="keybox grow">{state.secret}</div><Copy text={state.secret} /></div>
        </div>
      )}
    </div>
  );
}
