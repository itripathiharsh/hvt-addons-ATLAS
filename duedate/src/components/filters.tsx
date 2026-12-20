'use client';
import { useRef, type ReactNode } from 'react';

/** A GET form that re-submits as soon as a filter changes. */
export function FilterForm({ action, children, className }: { action: string; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action} className={className} onChange={() => ref.current?.requestSubmit()}>
      {children}
      <button type="submit" className="sr-only">Apply filters</button>
    </form>
  );
}
