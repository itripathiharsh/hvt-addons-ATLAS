import { headers } from "next/headers";
import { data } from "@/lib/data";
import { qrSvg } from "@/lib/qr";
import { fmtDay, fmtTime, istDay } from "@/lib/time";
import { ByHvt, Wordmark } from "@/components/Brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Visitor pass", robots: { index: false } };

function safeDecode(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The guest's pass. The code in the URL is the credential; only its hash is stored. */
export default async function PassPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const decoded = safeDecode(code);
  const r = await data.lookupPass(decoded);
  const h = await headers();
  const origin = process.env.DESKLY_PUBLIC_URL ?? `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;

  if (!r) {
    return (
      <main className="pass-page">
        <div className="pass">
          <div className="pass-top"><Wordmark href={null} size={16} /></div>
          <div className="pass-body">
            <h1 style={{ fontSize: 24 }}>Pass not found</h1>
            <p className="secondary small">This pass link isn’t valid. It may have been replaced by a newer one, or the visit details were deleted after the retention period. Ask your host to send it again.</p>
          </div>
        </div>
      </main>
    );
  }
  const { visitor: v, host, office, org, validity } = r;
  const passUrl = `${origin}/pass/${decoded.toUpperCase()}`;
  const svg = await qrSvg(passUrl);
  const ok = validity.ok && v.status === "expected";
  const map = safeHttpUrl(office?.map_url);
  return (
    <main className="pass-page">
      <div style={{ display: "grid", gap: 20, justifyItems: "center", width: "100%" }}>
        <div className="pass">
          <div className="pass-top">
            <div className="row between"><Wordmark href={null} size={15} /><span className="eyebrow">Visitor pass</span></div>
            <div className="eyebrow" style={{ marginTop: 22 }}>{org.name}</div>
            <h1 style={{ fontSize: 30, marginTop: 6, letterSpacing: "-0.04em" }}>{v.name}</h1>
            {v.company && <div className="secondary" style={{ marginTop: 2 }}>{v.company}</div>}
          </div>
          <div className="pass-qr" style={{ opacity: ok ? 1 : 0.18, transition: "opacity 400ms" }} dangerouslySetInnerHTML={{ __html: svg }} />
          <div className="pass-code">{decoded.toUpperCase()}</div>
          <div className="pass-body">
            {v.status === "checked_in" ? (
              <span className="badge badge-ok" style={{ justifySelf: "center" }}>Checked in at {fmtTime(v.checked_in_at!)}</span>
            ) : !validity.ok ? (
              <span className="badge badge-danger" style={{ justifySelf: "center", whiteSpace: "normal", height: "auto", padding: "6px 12px", textAlign: "center" }}>{validity.reason}</span>
            ) : (
              <span className="tiny muted" style={{ textAlign: "center" }}>Show this QR at reception, or read out the code.</span>
            )}
            <div className="kv" style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
              <div><span className="eyebrow">When</span><b>{fmtDay(istDay(v.expected_at))}</b><span className="tiny muted mono">{fmtTime(v.expected_at)} IST</span></div>
              <div><span className="eyebrow">Host</span><b className="truncate">{host?.name}</b><span className="tiny muted">{host?.team}</span></div>
            </div>
            <div className="stack-sm"><span className="eyebrow">Where</span><b style={{ fontWeight: 500 }}>{office?.name}</b><span className="tiny muted">{office?.address}</span></div>
            {map && <a className="btn btn-block" href={map} target="_blank" rel="noopener noreferrer">Open map</a>}
            <p className="micro faint">Valid only on {fmtDay(istDay(v.expected_at))}, until midnight IST. {org.name} deletes your details {org.visitor_retention_days} days after the visit.</p>
          </div>
        </div>
        <ByHvt />
      </div>
    </main>
  );
}
