/* eslint-disable @next/next/no-img-element */
export const HVT_SITE = 'https://harshdev.pages.dev/';

/** Duedate brand mark (public/brand/mark.png). */
export function Mark({ size = 22 }: { size?: number }) {
  return <img src="/brand/mark.png" width={size} height={size} alt="" style={{ objectFit: 'contain' }} />;
}

/** Mark + typeset wordmark. */
export function Wordmark({ size = 18 }: { size?: number }) {
  return (
    <span className="wordmark" aria-label="Duedate">
      <Mark size={Math.round(size * 2.1)} />
      <span style={{ fontSize: Math.round(size * 1.2) }}>Due<span className="wm-accent">date</span></span>
    </span>
  );
}

/** Kept for older imports: the wordmark. */
export function Logo({ height = 28 }: { dark?: boolean; height?: number }) {
  return <Wordmark size={Math.round(height * 0.62)} />;
}

/** The maker's mark — "by HVT" signature drawn as a CSS mask so it takes the text colour. */
export function ByHVT({ height = 20, link = true }: { height?: number; link?: boolean }) {
  const mark = (
    <span className="by-hvt" style={{ height, width: (height * 991) / 400 }} role="img" aria-label="by HVT">
      <span className="by-hvt-stroke" aria-hidden />
      <span className="by-hvt-dot" aria-hidden />
    </span>
  );
  if (!link) return mark;
  return (
    <a className="by-hvt-link" href={HVT_SITE} target="_blank" rel="noreferrer" title="Made by HVT">
      {mark}
    </a>
  );
}

/** Product name leads, "by HVT" signs it. */
export function Lockup({ height = 18 }: { height?: number; dark?: boolean }) {
  return (
    <span className="lockup">
      <Wordmark size={Math.round(height * 0.8)} />
      <span className="lockup-sep" aria-hidden />
      <ByHVT height={height} />
    </span>
  );
}
