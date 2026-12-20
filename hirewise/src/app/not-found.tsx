import Link from 'next/link';

export default function NotFound() {
  return (
    <div style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', textAlign: 'center', padding: 24 }}>
      <div>
        <div className="eyebrow">404</div>
        <h1 className="display" style={{ fontSize: 44, marginTop: 10, lineHeight: 1.05 }}>
          This page isn’t here
        </h1>
        <p className="secondary" style={{ marginTop: 12, fontSize: 15 }}>
          The role may have closed, or the link was mistyped.
        </p>
        <Link href="/" className="btn btn-ghost" style={{ marginTop: 24 }}>
          Go home
        </Link>
      </div>
    </div>
  );
}
