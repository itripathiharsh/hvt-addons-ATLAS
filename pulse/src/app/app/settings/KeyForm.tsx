"use client";

import { useActionState, useState } from "react";
import { createKeyAction, type KeyState } from "@/app/actions";

export function KeyForm() {
  const [state, action, pending] = useActionState<KeyState, FormData>(createKeyAction, {});
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <form action={action} className="row">
        <input className="input" name="name" placeholder="Key name, e.g. Atlas production" defaultValue="Atlas" style={{ maxWidth: 280 }} />
        <button className="btn btn-primary" disabled={pending}>{pending ? "Creating…" : "Create API key"}</button>
      </form>
      {state.raw && (
        <div className="stack rise" style={{ gap: 8 }}>
          <div className="notice notice-warn">Copy this key now. It is shown once and only a hash is stored, so it can&apos;t be shown again.</div>
          <div className="key-reveal" data-testid="new-key">{state.raw}</div>
          <div className="row">
            <button type="button" className="btn btn-sm" onClick={() => { navigator.clipboard.writeText(state.raw!); setCopied(true); }}>{copied ? "Copied" : "Copy key"}</button>
            <span className="muted mono" style={{ fontSize: 12 }}>curl -H &quot;Authorization: Bearer {state.raw.slice(0, 12)}…&quot; /api/v1/summary</span>
          </div>
        </div>
      )}
    </div>
  );
}
