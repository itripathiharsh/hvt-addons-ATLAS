import Link from "next/link";
import "./landing.css";
import { Brand, ByHvt, Icon } from "@/components/ui";
import { LandingHero } from "@/components/landing-hero";
import { CountUp, RevealOnScroll } from "@/components/reveal";

const MORNING = [
  { t: "09:30", z: "IST", who: "Everyone in Bengaluru, Pune and Chennai", what: "One email each, with a link that works once, for today only. No login.", ui: <span className="lp-mail"><Icon name="mail" size={13} />Payroll squad standup · 60 seconds</span> },
  { t: "09:41", z: "IST", who: "Arjun answers", what: "Yesterday is already filled in from what he planned on Thursday. He types today, picks an Atlas task, and presses ⌘⏎.", ui: <span className="lp-tag">0:41 to answer</span> },
  { t: "09:52", z: "IST", who: "Divya raises a blocker", what: "She names who can unblock it. Ananya gets a notice straight away, not at 11.", ui: <span className="lp-pill red">Fully blocked · unblocker Ananya</span> },
  { t: "09:30", z: "GST", who: "Farhan, in Dubai", what: "Gets his prompt at 09:30 his time, which is 11:00 in Bengaluru. Nobody is asked at the wrong hour.", ui: <span className="lp-tag">Asia/Dubai</span> },
  { t: "11:00", z: "IST", who: "Ananya reads one digest", what: "Blockers on top with who, what, since when and the unblocker. Then each plan, then yesterday's highlights.", ui: <span className="lp-tag">4 of 5 checked in · Rohan on leave</span> },
  { t: "09:30", z: "next day", who: "Still blocked?", what: "Divya's open blocker comes back in her next check-in. One toggle resolves it, and the board updates.", ui: <span className="lp-pill amber">Carried over 1×</span> },
];

const WEEK = ["Mon 9", "Tue 10", "Wed 11", "Thu 12", "Fri 13"];
type Cell = { k: "ok" | "hol" | "leave" | "off" | "wknd"; l: string };
const ok = (l = "09:30"): Cell => ({ k: "ok", l });
const CAL: { n: string; c: string; cells: Cell[] }[] = [
  { n: "Ananya", c: "Bengaluru · KA", cells: [{ k: "hol", l: "Deepavali" }, ok(), ok(), ok(), ok()] },
  { n: "Divya", c: "Chennai · TN", cells: [ok(), ok(), ok(), ok(), ok()] },
  { n: "Rohan", c: "Pune · MH", cells: [ok(), ok(), { k: "leave", l: "On leave" }, { k: "leave", l: "On leave" }, ok()] },
  { n: "Arjun", c: "Bengaluru · KA", cells: [{ k: "hol", l: "Deepavali" }, ok(), ok(), { k: "off", l: "Off today" }, ok()] },
  { n: "Farhan", c: "Dubai · GST", cells: [ok("09:30 GST"), ok("09:30 GST"), ok("09:30 GST"), ok("09:30 GST"), ok("09:30 GST")] },
];

const FAQ = [
  { q: "Do people need an account to answer?", a: "No. Each prompt carries a link that works once, for that person and that day. It is stored hashed. To edit later, they sign in." },
  { q: "What if someone forgets?", a: "Nothing public happens. The lead sees a team rate (“4 of 5 checked in”), never a list of who hasn't posted. Answers stay open until the digest goes out; later edits are marked “edited”." },
  { q: "Which holidays does it know?", a: "National holidays plus state lists for Karnataka, Maharashtra and Tamil Nadu so far, each person matched by their state. Festival dates move with the lunar calendar, so library dates are marked “verify” and admins can add company holidays." },
  { q: "Do we need Atlas?", a: "No. Standup works on its own with your own teams, schedules and leave days. When Atlas is connected, it also pulls approved leave and open tasks, and sends blockers into project health." },
  { q: "Is there an AI summary?", a: "Not yet. It is planned as an optional extra that only runs when you add an AI key. Today the digest is built from what people wrote, in the order that matters: blockers first." },
];

export default function LandingPage() {
  return (
    <div className="lp">
      <RevealOnScroll />
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Brand href="/" />
          <nav className="lp-links" aria-label="Sections">
            <a href="#morning">How it works</a>
            <a href="#blockers">Blockers</a>
            <a href="#calendar">Calendar</a>
            <a href="#atlas">Atlas</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="lp-nav-cta">
            <Link href="/demo" className="lp-signin">Sign in</Link>
            <Link href="/demo" className="btn btn-sm btn-primary">Try the demo</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="lp-hero">
          <div className="lp-wrap">
            <div className="lp-hero-grid">
              <h1 className="lp-h1 lp-rise">
                Sixty seconds of typing<span className="lp-h1-dim"> instead of a 9:30 call.</span>
              </h1>
              <div className="lp-hero-side lp-rise lp-rise-2">
                <p className="lp-lead">
                  Each morning everyone gets one link. Yesterday is already filled in, they type today, flag what&apos;s blocking them and press <span className="kbd">⏎</span>. At 11:00 the lead reads one digest, blockers on top.
                </p>
                <div className="lp-cta">
                  <Link href="/demo" className="btn btn-lg btn-primary">Try the live demo<Icon name="arrow" size={15} /></Link>
                  <a href="#morning" className="lp-textlink">See a morning, step by step</a>
                </div>
              </div>
            </div>
          </div>
          <div className="lp-wrap lp-hero-stage lp-rise lp-rise-3">
            <LandingHero />
          </div>
        </section>

        <section className="lp-sec lp-morning" id="morning">
          <div className="lp-wrap lp-split">
            <div className="lp-sticky reveal">
              <div className="lp-over">How a morning goes</div>
              <h2 className="lp-h2">The meeting, replaced by a timeline.</h2>
              <p className="lp-p">A real morning for a five-person payroll squad at a Bengaluru company, with one designer in Dubai. Times are each person&apos;s own.</p>
            </div>
            <ol className="lp-tl reveal-group">
              {MORNING.map((m, i) => (
                <li key={i} className="lp-tl-row">
                  <div className="lp-tl-time"><span className="lp-mono">{m.t}</span><span className="lp-tl-z">{m.z}</span></div>
                  <div className="lp-tl-body">
                    <div className="lp-tl-who">{m.who}</div>
                    <div className="lp-tl-what">{m.what}</div>
                    <div className="lp-tl-ui">{m.ui}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="lp-sec lp-band" id="blockers">
          <div className="lp-wrap lp-split lp-split-rev">
            <div className="lp-board reveal" aria-label="Blocker board example">
              <div className="lp-board-head"><span>Blocker board · Payroll squad</span><span className="lp-mono lp-dim">oldest first</span></div>
              {[
                { n: "Divya", t: "HDFC hasn't confirmed the bulk payout file format, so I can't finish the payout test cases.", s: "Open", c: "red", m: "5 days · carried over 3× · unblocker Ananya", p: "Payroll v3" },
                { n: "Sneha", t: "Waiting on Play Console admin access to set up the 2.0 release track.", s: "Acknowledged", c: "blue", m: "1 day · unblocker Vikram", p: "Mobile 2.0" },
                { n: "Arjun", t: "Need the latest Maharashtra PT slab notification before I merge.", s: "Resolved", c: "green", m: "Resolved by Rohan · “Shared the gazette PDF”", p: "Payroll v3" },
              ].map((b) => (
                <div key={b.n} className={`lp-board-row ${b.c}`}>
                  <div className="lp-board-top"><b>{b.n}</b><span className={`lp-pill ${b.c}`}>{b.s}</span><span className="lp-chip">{b.p}</span></div>
                  <div className="lp-board-t">{b.t}</div>
                  <div className="lp-board-m lp-mono">{b.m}</div>
                </div>
              ))}
            </div>
            <div className="reveal">
              <div className="lp-over">Blockers</div>
              <h2 className="lp-h2">A blocker gets an owner, not a mention.</h2>
              <ul className="lp-list">
                <li><b>Who can unblock this?</b> is part of the question. That person is told the moment it&apos;s raised.</li>
                <li><b>Open, acknowledged, resolved.</b> Each blocker has a status and an age, so “since Tuesday” is visible.</li>
                <li><b>It comes back.</b> Unresolved blockers carry into the next check-in as “Still blocked?” until someone closes them.</li>
                <li><b>Blockers lead the digest.</b> Fully blocked first, then oldest, before anyone&apos;s plan.</li>
              </ul>
            </div>
          </div>
        </section>

        <section className="lp-sec" id="calendar">
          <div className="lp-wrap">
            <div className="lp-head-row reveal">
              <div>
                <div className="lp-over">The calendar</div>
                <h2 className="lp-h2">It knows when not to ask.</h2>
              </div>
              <p className="lp-p lp-head-p">Weekends, the holiday list for each person&apos;s state, approved leave and a personal “I&apos;m off today”. People who are away aren&apos;t counted as missing.</p>
            </div>
            <div className="lp-cal reveal" role="table" aria-label="Who gets a prompt in the week of 9 November 2026">
              <div className="lp-cal-row lp-cal-headrow" role="row">
                <div className="lp-cal-name lp-mono lp-dim" role="columnheader">Week of 9 Nov 2026</div>
                {WEEK.map((d) => <div key={d} className="lp-cal-h lp-mono" role="columnheader">{d}</div>)}
              </div>
              {CAL.map((r) => (
                <div key={r.n} className="lp-cal-row" role="row">
                  <div className="lp-cal-name" role="rowheader"><b>{r.n}</b><span className="lp-dim">{r.c}</span></div>
                  {r.cells.map((c, i) => <div key={i} role="cell" className={`lp-cell ${c.k}`}><span>{c.l}</span></div>)}
                </div>
              ))}
            </div>
            <div className="lp-legend lp-dim">
              <span><i className="ok" />Prompted at 09:30 local</span>
              <span><i className="hol" />State holiday (Deepavali is a holiday in Karnataka that Monday, not in Tamil Nadu)</span>
              <span><i className="leave" />Approved leave</span>
              <span><i className="off" />“I&apos;m off today”</span>
            </div>
          </div>
        </section>

        <section className="lp-sec lp-band" id="atlas">
          <div className="lp-wrap">
            <div className="lp-head-row reveal">
              <div>
                <div className="lp-over">Atlas</div>
                <h2 className="lp-h2">Works on its own. Fits into Atlas.</h2>
              </div>
              <p className="lp-p lp-head-p">Standup is an add-on for Atlas, the people OS for Indian teams. You can run it without Atlas; connecting Atlas fills in what you&apos;d otherwise type by hand.</p>
            </div>
            <div className="lp-atlas reveal-group">
              <div className="lp-atlas-col">
                <div className="lp-atlas-t">On its own</div>
                <ul>
                  <li>Teams, schedules and up to five questions per team</li>
                  <li>Prompts at each person&apos;s local 09:30, digests at the lead&apos;s 11:00</li>
                  <li>State holiday library, company holidays and manual days off</li>
                  <li>Blocker board, history and search across every standup</li>
                </ul>
              </div>
              <div className="lp-atlas-col lp-atlas-on">
                <div className="lp-atlas-t">When Atlas is connected <span className="lp-pill amber">optional</span></div>
                <ul>
                  <li>Approved leave in Atlas becomes a skipped day in Standup</li>
                  <li>Each person&apos;s open Atlas tasks appear in the “today” picker</li>
                  <li>A blocker linked to a project counts in that project&apos;s health until resolved</li>
                  <li>Leads see the team summary on Atlas My Work</li>
                </ul>
              </div>
              <div className="lp-code">
                <div className="lp-code-h lp-mono"><span>Atlas → Standup</span><span className="lp-dim">su_live_ key</span></div>
                <pre className="lp-mono">{`PUT /api/v1/absences
{ "person_ref": "atlas_rohan",
  "days": ["2026-12-24", "2026-12-25"],
  "source": "atlas_leave" }

→ 200 { "added": ["2026-12-24", "2026-12-25"] }

POST https://atlas…/webhooks/standup
Standup-Signature: t=1797…,v1=9f2c…
{ "event": "blocker.opened",
  "data": { "project_ref": "PRJ-PAYROLL-V3", … } }`}</pre>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-sec">
          <div className="lp-wrap">
            <div className="lp-over reveal">What it won&apos;t do</div>
            <div className="lp-nots reveal-group">
              <div className="lp-not"><span className="lp-not-n lp-mono">01</span><h3>No list of who didn&apos;t post.</h3><p>Leads see a team rate. Nobody is named for missing a morning.</p></div>
              <div className="lp-not"><span className="lp-not-n lp-mono">02</span><h3>No activity scores.</h3><p>Insights are team-level only: participation, blockers opened and resolved, time to resolve.</p></div>
              <div className="lp-not"><span className="lp-not-n lp-mono">03</span><h3>No individual mood.</h3><p>Mood is optional and only shown as a team average once three or more people answer.</p></div>
              <div className="lp-not"><span className="lp-not-n lp-mono">04</span><h3>Not time tracking.</h3><p>It asks what you&apos;re working on, never for how long.</p></div>
            </div>
          </div>
        </section>

        <section className="lp-sec lp-band" id="faq">
          <div className="lp-wrap lp-split">
            <div className="reveal">
              <div className="lp-over">FAQ</div>
              <h2 className="lp-h2">Questions leads ask first.</h2>
            </div>
            <div className="lp-faq reveal-group">
              {FAQ.map((f) => (
                <details key={f.q} className="lp-faq-i">
                  <summary>{f.q}<Icon name="chev" size={14} /></summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-final">
          <div className="lp-wrap">
            <div className="lp-final-in reveal">
              <h2 className="lp-final-h">Tomorrow&apos;s standup can take <span className="lp-amber"><CountUp to={60} /> seconds</span>.</h2>
              <div className="lp-final-cta">
                <Link href="/demo" className="btn btn-lg btn-primary">Try the live demo<Icon name="arrow" size={15} /></Link>
                <span className="lp-dim">A fictional company, two teams, two weeks of history. Pick a role and go.</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <div className="lp-foot-brand">
            <Brand href="/" size={20} />
            <ByHvt />
          </div>
          <div className="lp-foot-links">
            <a href="#morning">How it works</a>
            <a href="#calendar">Calendar</a>
            <a href="#atlas">Atlas</a>
            <Link href="/demo">Demo</Link>
          </div>
          <div className="lp-foot-copy lp-dim">© 2026 Standup · A product by HVT</div>
        </div>
      </footer>
    </div>
  );
}
