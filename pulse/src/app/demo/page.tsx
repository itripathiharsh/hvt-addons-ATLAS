import Link from "next/link";
import type { CSSProperties } from "react";
import "../landing.css";
import { signInAs } from "../actions";
import { HvtSignature, Wordmark } from "@/components/ui";
import { IconArrowRight } from "@/components/icons";
import { getStore } from "@/lib/db";
import { DEMO_COMPANY } from "@/lib/seed";

export const dynamic = "force-dynamic";
export const metadata = { title: "Demo sign-in" };

const ROLES = [
  { role: "admin", label: "HR admin", who: "Ananya Rao", title: "Head of People", sees: "Everything, with the rule of five applied. Builds surveys, sends reminders, runs actions, API keys and settings." },
  { role: "leadership", label: "Leadership", who: "Vikram Mehta", title: "Co-founder & CEO", sees: "Company and department results, trends and comments. Can't edit surveys." },
  { role: "manager", label: "Manager", who: "Rohan Iyer", title: "Engineering Manager", sees: "Only his own team, and only in months when 5 or more of his 7 reports answered." },
  { role: "employee", label: "Employee", who: "Sneha Kulkarni", title: "Software Engineer", sees: "Her open survey, as the Atlas card would show it, and the “You said, we did” updates." },
];

export default async function DemoPage() {
  const mode = getStore().mode;
  return (
    <div className="lp demo">
      <header className="lp-nav-wrap">
        <nav className="lp-nav lp-wrap" aria-label="Pulse">
          <Link href="/" aria-label="Pulse home"><Wordmark size={17} /></Link>
          <span className="badge">{mode === "local" ? "Local demo data" : "Supabase"}</span>
        </nav>
      </header>
      <main className="demo-main lp-wrap">
        <p className="lp-kicker lp-in">{DEMO_COMPANY} · a fictional 40-person company</p>
        <h1 className="lp-h2 lp-in" style={{ ["--i" as string]: 1 } as CSSProperties}>Choose who you are. <em>See what they see.</em></h1>
        <p className="lp-body lp-in" style={{ marginTop: 16, maxWidth: 620, ["--i" as string]: 2 } as CSSProperties}>
          One click, no password. Check the anonymity rules from every side: the HR admin can&rsquo;t see Finance &amp; People, and the manager can&rsquo;t see a month his team didn&rsquo;t fill.
        </p>
        <div className="demo-grid">
          {ROLES.map((r, i) => (
            <form key={r.role} action={signInAs} className="demo-card lp-in" style={{ ["--i" as string]: i + 3 } as CSSProperties}>
              <input type="hidden" name="role" value={r.role} />
              <div className="row">
                <span className="avatar">{r.who.split(" ").map((x) => x[0]).join("")}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{r.who}</div>
                  <div className="muted" style={{ fontSize: 12 }}>{r.title}</div>
                </div>
              </div>
              <span className="badge" style={{ alignSelf: "flex-start" }}>{r.label}</span>
              <p>{r.sees}</p>
              <button className={i === 0 ? "btn btn-primary" : "btn"} type="submit" data-role={r.role}>
                Continue as {r.who.split(" ")[0]} <IconArrowRight />
              </button>
            </form>
          ))}
        </div>
      </main>
      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <div className="lp-sign"><Wordmark size={20} /><HvtSignature height={22} /></div>
          <span className="muted" style={{ fontSize: 12.5 }}>© 2026 Pulse · A product by HVT</span>
        </div>
      </footer>
    </div>
  );
}
