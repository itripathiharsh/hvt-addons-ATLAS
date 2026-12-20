import Link from "next/link";

export function Mark({ size = 24 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/mark.png" width={size} height={size} alt="" style={{ display: "block", objectFit: "contain" }} />;
}

/** The Deskly wordmark: the mark plus "Deskly" set in Space Grotesk. */
export function Wordmark({ size = 18, href = "/" }: { size?: number; href?: string | null }) {
  const inner = (
    <span className="wordmark" style={{ fontSize: Math.round(size * 1.2) }}>
      <Mark size={Math.round(size * 2.1)} />
      <span>Desk<span className="wm-accent">ly</span></span>
    </span>
  );
  return href ? <Link href={href} aria-label="Deskly home">{inner}</Link> : inner;
}

/** Back-compat alias used by a few pages. */
export const Lockup = ({ href = "/" }: { href?: string; dark?: boolean; height?: number }) => <Wordmark href={href} />;

export function ByHvt({ width = 74 }: { width?: number }) {
  return (
    <a className="by-hvt" href="https://harshdev.pages.dev/" target="_blank" rel="noopener noreferrer" aria-label="by HVT">
      <span className="by-hvt-mark" aria-hidden style={{ width, height: Math.round(width * 0.4) }} />
    </a>
  );
}

export function Footer() {
  return (
    <footer className="foot">
      <span>Deskly · desks, rooms and visitor passes for hybrid offices · times in IST</span>
      <span className="row" style={{ gap: 10 }}>
        <span className="micro faint">© 2026 Deskly · A product by HVT</span>
        <ByHvt width={58} />
      </span>
    </footer>
  );
}
