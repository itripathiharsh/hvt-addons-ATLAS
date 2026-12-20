"use client";
import { useEffect, useState } from "react";

type T = { id: number; message: string; kind: string };

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const { message, kind } = (e as CustomEvent).detail;
      const id = ++n;
      setItems((xs) => [...xs.slice(-2), { id, message, kind }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), kind === "error" ? 6000 : 4000);
    };
    window.addEventListener("deskly:toast", on);
    return () => window.removeEventListener("deskly:toast", on);
  }, []);
  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}><i aria-hidden /> <span>{t.message}</span></div>
      ))}
    </div>
  );
}
