import Link from "next/link";
import { ByHvt, Wordmark } from "@/components/ui";

export default function NotFound() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: 20 }}><Link href="/"><Wordmark /></Link></div>
      <div style={{ flex: 1, display: "grid", placeItems: "center", textAlign: "center", padding: 24 }}>
        <div className="stack" style={{ alignItems: "center" }}>
          <h1 style={{ fontSize: 28, letterSpacing: "-0.03em" }}>Nothing here.</h1>
          <p className="muted">That page doesn&apos;t exist, or you don&apos;t have access to it.</p>
          <Link className="btn btn-primary" href="/">Back to Pulse</Link>
        </div>
      </div>
      <ByHvt />
    </div>
  );
}
