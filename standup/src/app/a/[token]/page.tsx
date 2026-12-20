import Link from "next/link";
import { cookies } from "next/headers";
import { getStore, clockNow } from "@/lib/store";
import { lookupToken, findCheckin } from "@/lib/domain/checkins";
import { answerProps } from "@/lib/server/answer";
import { EDIT_COOKIE, unsign } from "@/lib/server/session";
import { AnswerForm } from "@/components/answer-form";
import { Brand, Footer, Icon } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your check-in", robots: { index: false } };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="ans-shell">
      <header className="ans-top">
        <Brand href="/" />
        <span className="pill"><Icon name="shield" size={11} />No login needed</span>
      </header>
      <main className="ans-main">{children}</main>
      <Footer note={<>Mood is only ever shown as a team average. © 2026 Standup · A product by HVT</>} />
    </div>
  );
}

function State({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card state-card enter">
      <h1 className="t-title" style={{ fontSize: 20 }}>{title}</h1>
      <p className="t-body" style={{ margin: "8px 0 0" }}>{children}</p>
    </div>
  );
}

export default async function AnswerByLink({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // Opening the link does not spend it (mail scanners prefetch links); submitting does.
  const db = await getStore().read();
  const now = clockNow(db);
  const t = lookupToken(db, token, now);
  const jar = await cookies();
  const grant = unsign(jar.get(EDIT_COOKIE)?.value);
  const c = t.token ? findCheckin(db, t.token.team_id, t.token.person_id, t.token.day) : undefined;

  if (!t.token || !c || t.state === "invalid") {
    return <Shell><State title="This link doesn't work">It may have been mistyped. Your next prompt will have a fresh link, or <Link className="t-amber" href="/demo">sign in</Link> to check in.</State></Shell>;
  }
  if (t.state === "expired") {
    return <Shell><State title="This link has expired">Answer links work for one day only. <Link className="t-amber" href="/demo">Sign in</Link> to check in.</State></Shell>;
  }
  if (t.state === "used" && grant !== c.id) {
    return <Shell><State title="You've already checked in">Answer links work once. To change your answer, <Link className="t-amber" href={`/demo?next=/app/checkin?team=${c.team_id}`}>sign in</Link>.</State></Shell>;
  }
  if (c.status === "skipped") {
    return <Shell><State title="You're off today">{c.skip_reason}. Nothing to answer today.</State></Shell>;
  }
  return <Shell><AnswerForm {...answerProps(db, c, now, { token, doneHref: `/app/today?team=${c.team_id}` })} /></Shell>;
}
