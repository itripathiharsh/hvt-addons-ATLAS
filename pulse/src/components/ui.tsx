import type { ReactNode } from "react";
import Link from "next/link";
import { IconLock } from "./icons";

/** The maker's signature, as a CSS mask so it takes the text colour. */
export function HvtSignature({ height = 22 }: { height?: number }) {
  return (
    <a className="byhvt" href="https://harshdev.pages.dev/" target="_blank" rel="noreferrer" title="Made by HVT">
      <span className="byhvt-mark" role="img" aria-label="by HVT" style={{ height, width: `calc(${height}px * 991 / 400)` }}>
        <span className="byhvt-stroke" aria-hidden />
        <span className="byhvt-dot" aria-hidden />
      </span>
    </a>
  );
}

/** App footer: quiet line plus the signature. */
export function ByHvt() {
  return (
    <footer className="footer">
      <span>© 2026 Pulse · A product by HVT · results only ever shown for groups of 5 or more</span>
      <HvtSignature height={20} />
    </footer>
  );
}

export function Wordmark({ size = 16 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: Math.round(size * 1.2) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/mark.png" alt="" width={Math.round(size * 2.1)} height={Math.round(size * 2.1)} style={{ width: Math.round(size * 2.1), height: Math.round(size * 2.1) }} />
      <span>Pul<span className="wm-accent">se</span></span>
    </span>
  );
}

/** Kept for older call sites: the wordmark with an optional line under it. */
export function Brand({ sub }: { sub?: string; dark?: boolean; height?: number }) {
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <Wordmark />
      {sub && <span className="brand-sub">{sub}</span>}
    </span>
  );
}

export function AnonymityPromise({ threshold = 5, lang = "en", named = false }: { threshold?: number; lang?: "en" | "hi"; named?: boolean }) {
  if (named)
    return (
      <div className="promise" role="note">
        <IconLock />
        <div>
          <strong>This survey is named.</strong> HR will see your answers with your name. You can skip any question.
        </div>
      </div>
    );
  return (
    <div className="promise" role="note">
      <IconLock />
      {lang === "hi" ? (
        <div lang="hi">
          <strong>गुमनाम:</strong> जवाब सिर्फ़ {threshold} या उससे ज़्यादा लोगों के समूह में दिखाए जाते हैं। कोई भी, एडमिन भी, आपके अलग-अलग जवाब नहीं देख सकता।
        </div>
      ) : (
        <div>
          <strong>Anonymous.</strong> Answers are shown only in groups of {threshold} or more. Nobody, including admins, can see your individual answers.
        </div>
      )}
    </div>
  );
}

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-head rise">
      <div style={{ minWidth: 0 }}>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="row wrap">{children}</div>}
    </div>
  );
}

export function Delta({ value, suffix = "" }: { value: number | null | undefined; suffix?: string }) {
  if (value === null || value === undefined) return <span className="delta delta-flat">—</span>;
  if (value === 0) return <span className="delta delta-flat">0{suffix}</span>;
  const up = value > 0;
  return (
    <span className={`delta ${up ? "delta-up" : "delta-down"}`} aria-label={`${up ? "up" : "down"} ${Math.abs(value)}${suffix}`}>
      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden style={{ transform: up ? undefined : "rotate(180deg)" }}>
        <path d="M4 1 7 6H1z" fill="currentColor" />
      </svg>
      {Math.abs(value)}
      {suffix}
    </span>
  );
}

export const HIDDEN_LABEL = {
  small: "Fewer than 5 responses",
  subtraction: "Hidden to protect a smaller group",
} as const;

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: { href: string; label: string } }) {
  return (
    <div className="empty">
      <div className="empty-ico">{icon ?? <IconLock />}</div>
      <div className="empty-title">{title}</div>
      {children && <div style={{ maxWidth: 420 }}>{children}</div>}
      {action && (
        <Link href={action.href} className="btn btn-sm">
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function HiddenNote({ reason, threshold }: { reason: "small" | "subtraction"; threshold: number }) {
  return (
    <EmptyState icon={<IconLock />} title={reason === "small" ? `Fewer than ${threshold} responses` : "Hidden to protect a smaller group"}>
      {reason === "small"
        ? `This group has fewer than ${threshold} responses, so nothing is shown: no scores, no count, no comments. That protects everyone in it.`
        : `Showing this group would let someone work out the answers of a group under ${threshold} by subtracting it from a total. So it stays hidden.`}
    </EmptyState>
  );
}

export function enpsTone(score: number | null) {
  if (score === null) return "var(--text-3)";
  return "var(--ink)";
}
