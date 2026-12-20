import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/store";
import { Avatar, Brand, ByHvt, Icon } from "@/components/ui";
import { demoSignIn } from "../actions";

export const metadata = { title: "Try the demo" };

const ROLES = [
  { role: "member", name: "Arjun Shetty", what: "Backend engineer · Bengaluru", does: "Answers in a minute, picks Atlas tasks, raises a blocker." },
  { role: "lead", name: "Ananya Rao", what: "Lead, Payroll squad · Bengaluru", does: "Reads the 11:00 digest, clears blockers, sets the schedule." },
  { role: "admin", name: "Meera Iyer", what: "Head of Engineering · Chennai", does: "Teams, holidays, API keys and webhooks." },
  { role: "viewer", name: "Nikhil Bhat", what: "Founder · read-only", does: "Follows every team without posting." },
];

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/app") ? sp.next : "/app/today";
  return (
    <div className="demo-wrap">
      <div className="demo-card">
        <div className="enter" style={{ marginBottom: 28 }}>
          <Brand size={18} />
          <h1 className="t-title" style={{ fontSize: 26, marginTop: 28 }}>Step into Kaveri Labs</h1>
          <p className="t-body" style={{ margin: "8px 0 0" }}>A fictional 11-person company across Bengaluru, Pune and Chennai, plus one designer in Dubai. Pick who you want to be.</p>
        </div>
        {isSupabaseConfigured() ? (
          <div className="alert">Demo sign-in is disabled because Supabase is configured. Wire Supabase Auth (see README).</div>
        ) : (
          <div className="card list stagger" style={{ overflow: "hidden" }}>
            {ROLES.map((r) => (
              <form key={r.role} action={demoSignIn}>
                <input type="hidden" name="role" value={r.role} />
                <input type="hidden" name="next" value={next} />
                <button className="role-btn" data-role={r.role}>
                  <Avatar name={r.name} size="lg" />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="row" style={{ gap: 8 }}><span className="t-h3">{r.name}</span><span className="pill" style={{ textTransform: "capitalize" }}>{r.role}</span></span>
                    <span className="t-xs t-3" style={{ display: "block", marginTop: 2 }}>{r.what}</span>
                    <span className="t-sm t-2" style={{ display: "block", marginTop: 4 }}>{r.does}</span>
                  </span>
                  <span className="arrow"><Icon name="arrow" /></span>
                </button>
              </form>
            ))}
          </div>
        )}
        <div className="row between t-xs t-3" style={{ marginTop: 20 }}>
          <span>Runs on this machine. Data lives in <code>.data/db.json</code>.</span>
          <Link href="/" className="t-2">Back to the site</Link>
        </div>
        <div className="row between t-xs t-3" style={{ marginTop: 40 }}>
          <span>© 2026 Standup · A product by HVT</span>
          <ByHvt />
        </div>
      </div>
    </div>
  );
}
