'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';

export function CopyButton({ text, label = 'Copy', className = 'btn btn-ghost btn-sm' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        setDone(true);
        setTimeout(() => setDone(false), 1600);
      }}
    >
      {done ? 'Copied ✓' : label}
    </button>
  );
}

export function SubmitButton({ children, className = 'btn btn-primary', pendingText }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingText ?? 'Saving…' : children}
    </button>
  );
}

/** Shows the chosen file name. The input works on its own without JavaScript. */
export function FileName({ inputId }: { inputId: string }) {
  const [name, setName] = useState<string | null>(null);
  return (
    <span
      className="hint"
      ref={(el) => {
        if (!el) return;
        const input = document.getElementById(inputId) as HTMLInputElement | null;
        if (input && !input.dataset.bound) {
          input.dataset.bound = '1';
          input.addEventListener('change', () => setName(input.files?.[0]?.name ?? null));
        }
      }}
    >
      {name ? `Selected: ${name}` : 'PDF or DOCX, up to 5 MB'}
    </span>
  );
}
