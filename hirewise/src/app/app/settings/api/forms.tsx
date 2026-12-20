'use client';

import { useActionState } from 'react';
import { addWebhook, createApiKey, type SecretState } from '../../actions';
import { CopyButton, SubmitButton } from '@/components/client';

function Revealed({ state, kind }: { state: SecretState; kind: 'key' | 'secret' }) {
  if (!state) return null;
  if (state.error) return <div className="alert alert-error">{state.error}</div>;
  if (!state.secret) return null;
  return (
    <div className="alert alert-success" style={{ display: 'grid', gap: 8 }}>
      <b>{kind === 'key' ? `API key “${state.label}” created.` : 'Webhook added.'} Copy it now: it won’t be shown again.</b>
      <div className="copy-box" style={{ background: '#fff' }}>
        <code>{state.secret}</code>
        <CopyButton text={state.secret} />
      </div>
      <span style={{ fontSize: 12.5 }}>
        {kind === 'key' ? 'In Atlas, open Add-ons → Hirewise → Connect and paste this key.' : 'Use this secret to verify X-Hirewise-Signature on each delivery.'}
      </span>
    </div>
  );
}

export function CreateKeyForm() {
  const [state, action] = useActionState(createApiKey, null);
  return (
    <form action={action} style={{ display: 'grid', gap: 12 }}>
      <Revealed state={state} kind="key" />
      <div className="row">
        <input className="input" name="name" placeholder="Key name, e.g. Atlas production" maxLength={60} style={{ maxWidth: 340 }} />
        <SubmitButton pendingText="Creating…">Create API key</SubmitButton>
      </div>
    </form>
  );
}

export function AddWebhookForm({ events }: { events: readonly string[] }) {
  const [state, action] = useActionState(addWebhook, null);
  return (
    <form action={action} style={{ display: 'grid', gap: 12 }}>
      <Revealed state={state} kind="secret" />
      <input className="input" name="url" type="url" required placeholder="https://<project>.supabase.co/functions/v1/hirewise-webhook" />
      <div className="wrap-gap">
        {events.map((e) => (
          <label key={e} className="check" style={{ fontSize: 13 }}>
            <input type="checkbox" name={`ev_${e}`} defaultChecked /> <span className="mono">{e}</span>
          </label>
        ))}
      </div>
      <div>
        <SubmitButton className="btn btn-ghost" pendingText="Adding…">
          Add endpoint
        </SubmitButton>
      </div>
    </form>
  );
}
