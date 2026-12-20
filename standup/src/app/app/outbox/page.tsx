import Link from "next/link";
import { requireViewer } from "@/lib/server/session";
import { isSupabaseConfigured } from "@/lib/store";
import { formatDay, formatTime, localParts } from "@/lib/time";
import { Empty, Icon, PageHead } from "@/components/ui";
import { SchedulerButton } from "@/components/scheduler-button";
import { nextDemoDay, resetDemo, setDemoClock } from "../../actions";

export const metadata = { title: "Outbox" };

export default async function OutboxPage({ searchParams }: { searchParams: Promise<{ to?: string; reset?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  if (isSupabaseConfigured()) return <div className="card"><Empty title="The outbox is for the local demo" icon="inbox">With Supabase configured, prompts and digests are queued in the outbox table for your mail sender.</Empty></div>;
  const mine = sp.to === "me";
  const msgs = v.db.outbox.filter((m) => !mine || m.to_person_id === v.person.id).slice().reverse().slice(0, 80);
  const name = (id: string | null) => v.db.people.find((p) => p.id === id)?.name ?? "";
  const ist = localParts(v.now, "Asia/Kolkata");
  const sim = Boolean(v.db.meta.demo_clock);

  return (
    <div>
      <PageHead
        overline="Local demo"
        title="Outbox"
        desc="No email provider is configured, so every prompt, digest and unblocker notice lands here instead of an inbox. A prompt link opens the answer page as that person, with no login."
        actions={
          <div className="seg">
            <Link href="/app/outbox" className={!mine ? "active" : ""}>Everyone</Link>
            <Link href="/app/outbox?to=me" className={mine ? "active" : ""}>To me</Link>
          </div>
        }
      />
      {sp.reset && <div className="alert alert-green enter" style={{ marginBottom: 16 }}>Demo data reset: two weeks of history, two open blockers, Rohan on approved leave today.</div>}
      <div className="grid-main">
        <div className="card">
          <div className="card-head"><span className="t-h3">{msgs.length} message{msgs.length === 1 ? "" : "s"}</span><span className="t-xs t-3">Newest first</span></div>
          <div className="list stagger">
            {msgs.length === 0 && <Empty title="Nothing sent yet" icon="inbox">Set the clock to 09:35 and run the scheduler to send this morning&apos;s prompts.</Empty>}
            {msgs.map((m) => (
              <div key={m.id} className="mail">
                <span className={`mail-ico ${m.kind}`}><Icon name={m.kind === "prompt" ? "mail" : m.kind === "summary" ? "summary" : "blockers"} size={14} /></span>
                <div style={{ minWidth: 0 }}>
                  <div className="row wrap" style={{ gap: 8 }}>
                    <span className="t-h3">{m.subject}</span>
                    <span className={`pill ${m.kind === "prompt" ? "pill-amber" : m.kind === "blocker" ? "pill-red" : "pill-blue"}`}>{m.kind}</span>
                  </div>
                  <div className="t-xs t-3" style={{ marginTop: 2 }}>To {name(m.to_person_id)} · <span className="mono">{m.to}</span> · <span className="mono">{formatDay(localParts(new Date(m.created_at), "Asia/Kolkata").day)} {formatTime(m.created_at, "Asia/Kolkata")} IST</span></div>
                  <pre>{m.body.length > 420 ? m.body.slice(0, 420) + "…" : m.body}</pre>
                </div>
                <div>
                  {m.link && (
                    <a className={`btn btn-sm ${m.kind === "prompt" ? "btn-primary" : ""}`} href={m.link}>
                      {m.kind === "prompt" ? <>Open as {name(m.to_person_id).split(" ")[0]}</> : "Open"}<Icon name="arrow" size={13} />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside className="stack">
          <div className="card card-pad stack-sm">
            <div className="row between"><span className="overline">Demo clock</span>{sim ? <span className="pill pill-amber">simulated</span> : <span className="pill pill-green">real time</span>}</div>
            <div className="mono num" style={{ fontSize: 24, fontWeight: 500, letterSpacing: "-0.02em" }}>{ist.hhmm} <span className="t-3" style={{ fontSize: 13 }}>IST</span></div>
            <div className="t-sm t-2">{formatDay(ist.day, { weekday: "long", day: "numeric", month: "long" })}</div>
            <div className="t-xs t-3">Prompts go out at 09:30 (Payroll) and 10:00 (Mobile) in each person&apos;s local time. Digests at 11:00 and 11:30 IST.</div>
            <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
              {["09:35", "10:05", "11:05", "11:35"].map((t) => (
                <form key={t} action={setDemoClock}><input type="hidden" name="hhmm" value={t} /><button className="btn btn-sm mono">{t}</button></form>
              ))}
            </div>
            <div className="row wrap" style={{ gap: 6 }}>
              <form action={nextDemoDay}><button className="btn btn-sm">Next working day<Icon name="arrow" size={13} /></button></form>
              <form action={setDemoClock}><input type="hidden" name="hhmm" value="" /><button className="btn btn-sm btn-ghost">Real time</button></form>
            </div>
          </div>
          <div className="card card-pad stack-sm">
            <span className="overline">Scheduler</span>
            <div className="t-sm t-2">The job a 15-minute cron runs in production (<code>/api/cron/tick</code>). Safe to press twice: nobody gets a second prompt.</div>
            <SchedulerButton />
          </div>
          <div className="card card-pad stack-sm">
            <span className="overline">Reset</span>
            <div className="t-sm t-2">Re-seed Kaveri Labs (a fictional company) from scratch.</div>
            <form action={resetDemo}><button className="btn btn-sm"><Icon name="reset" size={13} />Reset demo data</button></form>
          </div>
        </aside>
      </div>
    </div>
  );
}
