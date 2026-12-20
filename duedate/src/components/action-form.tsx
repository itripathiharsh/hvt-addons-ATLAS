'use client';
import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import type { ActionState } from '@/app/app/actions';

type Action = (state: ActionState, fd: FormData) => Promise<ActionState>;

export function ActionForm({ action, children, className, style, reset = false, id }: {
  action: Action; children: ReactNode; className?: string; style?: React.CSSProperties; reset?: boolean; id?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (reset && state?.ok) ref.current?.reset(); }, [state, reset]);
  return (
    <form ref={ref} action={formAction} className={className} style={style} id={id}>
      {children}
      {state?.error && <div className="form-error" role="alert">{state.error}</div>}
      {state?.ok && !state.key && !state.secret && <div className="form-ok" role="status">{state.ok}</div>}
      {(state?.key || state?.secret) && <Secret label={state.ok ?? ''} value={(state.key ?? state.secret)!} />}
    </form>
  );
}

function Secret({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="reveal-key" role="status">
      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--em-ink)' }}>{label}</div>
      <code data-testid="secret-value">{value}</code>
      <div>
        <button type="button" className="btn btn-sm btn-primary" onClick={() => { navigator.clipboard?.writeText(value); setCopied(true); }}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

export function Submit({ children, className = 'btn btn-primary', disabled, name, value }: { children: ReactNode; className?: string; disabled?: boolean; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} name={name} value={value} aria-busy={pending}>
      {pending ? <Spinner /> : null}{children}
    </button>
  );
}

function Spinner() {
  return <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', border: '1.5px solid currentColor', borderRightColor: 'transparent', display: 'inline-block', animation: 'spin 700ms linear infinite' }} />;
}

/** File picker styled as a drop zone. Shows the chosen files. */
export function Dropzone({ name = 'proof', accept = 'application/pdf,image/png,image/jpeg,image/webp' }: { name?: string; accept?: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  return (
    <div>
      <label className={`dropzone ${drag ? 'drag' : ''}`} onDragEnter={() => setDrag(true)} onDragLeave={() => setDrag(false)} onDrop={() => setDrag(false)}>
        <input type="file" name={name} accept={accept} multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} data-testid="proof-input" aria-label="Proof files" />
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--em)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
        <b style={{ fontSize: 13, fontWeight: 600 }}>Drop the challan or acknowledgement</b>
        <span className="faint tiny">PDF or image · up to 10 MB each · or click to choose</span>
      </label>
      {files.length > 0 && (
        <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
          {files.map((f) => (
            <div key={f.name} className="file-row rise" style={{ padding: '8px 10px' }}>
              <span className={`file-ico ${f.type === 'application/pdf' ? 'pdf' : ''}`}>{f.type === 'application/pdf' ? 'PDF' : 'IMG'}</span>
              <span className="truncate" style={{ fontSize: 12.5, fontWeight: 550, flex: 1 }}>{f.name}</span>
              <span className="faint tiny num">{(f.size / 1024).toFixed(0)} KB</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
