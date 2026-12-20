import Link from "next/link";
import type { CSSProperties } from "react";
import "./landing.css";
import { HvtSignature, Wordmark } from "@/components/ui";
import { EnpsGauge, Heatmap, Sparkline } from "@/components/charts";
import { HeroGather } from "@/components/landing/HeroGather";
import { ScrollFx } from "@/components/landing/ScrollFx";
import { IconArrowRight, IconChart, IconCheck, IconHome, IconLock, IconMegaphone, IconSend, IconUsers } from "@/components/icons";

const i = (n: number) => ({ ["--i" as string]: n }) as CSSProperties;

const THEMES = [
  { name: "Workload", score: 61, delta: 8, spark: [53, 55, 51, 49, 53, 61] },
  { name: "Manager", score: 74, delta: 1, spark: [70, 68, 71, 69, 73, 74] },
  { name: "Growth", score: 68, delta: 2, spark: [60, 63, 61, 65, 66, 68] },
  { name: "Recognition", score: 70, delta: 4, spark: [62, 64, 63, 67, 66, 70] },
  { name: "Wellbeing", score: 60, delta: -4, spark: [58, 61, 57, 63, 64, 60] },
];

const FAQ = [
  {
    q: "Can HR see who said what?",
    a: "No. The table that records who was asked and whether they answered has no answers in it. The table with answers has no names, emails or ids, only department, location, a tenure band and the day. Results are worked out on the server and only for groups of 5 or more.",
  },
  {
    q: "Our Finance team has four people. What do they see?",
    a: "Nothing about themselves until a fifth person answers, and neither does anyone else. Their answers still count towards the company total. If showing the other teams would let someone subtract their way to the small one, the next-smallest team is hidden too.",
  },
  {
    q: "Can I filter by department, city and tenure at the same time?",
    a: "Yes, and every combination is checked on its own. Engineering in Pune with under a year's tenure might be three people, so that view comes back empty even though each filter alone is large.",
  },
  {
    q: "Do we need Atlas?",
    a: "No. You can import a CSV of your people and send links by email. With Atlas, the roster stays in sync, new joiners get check-ins on day 7, 30 and 90, leavers get an exit survey, and the CEO's home screen shows the team mood.",
  },
  {
    q: "What isn't built yet?",
    a: "Email delivery through a provider, webhooks, an AI summary of comments and named exit surveys. The demo runs on a fictional 40-person company with local data, and it says so on every screen.",
  },
];

export default function PulseLanding() {
  return (
    <div className="lp">
      <ScrollFx />
      <header className="lp-nav-wrap">
        <nav className="lp-nav lp-wrap" aria-label="Pulse">
          <Link href="/" aria-label="Pulse home"><Wordmark size={17} /></Link>
          <div className="lp-links">
            <a href="#anonymity">Anonymity</a>
            <a href="#how">How it works</a>
            <a href="#india">For Indian teams</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <Link href="/demo" className="lp-signin hide-xs">Sign in</Link>
            <Link href="/demo" className="btn btn-ink">Open the demo</Link>
          </div>
        </nav>
      </header>

      <main>
        {/* 1 · Hero: asymmetric, the product moment is the pitch */}
        <section className="lp-hero lp-wrap">
          <div className="lp-hero-copy">
            <h1 className="lp-h1 lp-in" style={i(0)}>
              People tell you the truth when it&rsquo;s <em>safe to.</em>
            </h1>
            <p className="lp-lead lp-in" style={i(1)}>
              Pulse asks your team three to five questions every two weeks. It keeps who answered and what they said apart, and it won&rsquo;t show any group smaller than five people. Not to HR, not to the CEO.
            </p>
            <div className="lp-cta lp-in" style={i(2)}>
              <Link href="/demo" className="btn btn-primary btn-lg">Open the live demo <IconArrowRight /></Link>
              <a href="#anonymity" className="lp-textlink">How anonymity works</a>
            </div>
            <p className="lp-note lp-in" style={i(3)}>No sign-up. Pick a role, see what each person sees.</p>
          </div>
          <div className="lp-hero-visual lp-in" style={i(2)} data-parallax>
            <HeroGather />
          </div>
        </section>

        {/* 2 · Full-bleed product moment */}
        <section className="lp-stage" aria-label="The Pulse dashboard">
          <div className="lp-wrap">
            <div className="lp-stage-head" data-reveal>
              <p className="lp-kicker">The dashboard</p>
              <h2 className="lp-h2">A month of honest answers, <em>on one quiet page.</em></h2>
            </div>
            <div className="lp-app" data-reveal style={i(1)}>
              <aside className="lp-app-side" aria-hidden>
                <div className="row" style={{ gap: 8, padding: "4px 6px 14px" }}>
                  <span className="ws-logo" style={{ width: 22, height: 22, fontSize: 11 }}>N</span>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Neemtree Labs</span>
                </div>
                {[
                  [<IconHome key="h" />, "Dashboard", true],
                  [<IconChart key="c" />, "Results", false],
                  [<IconSend key="s" />, "Surveys", false],
                  [<IconCheck key="a" />, "Actions", false],
                  [<IconMegaphone key="m" />, "You said, we did", false],
                  [<IconUsers key="p" />, "People", false],
                ].map(([icon, label, on]) => (
                  <div key={label as string} className={`lp-app-nav${on ? " on" : ""}`}>{icon}{label}</div>
                ))}
              </aside>
              <div className="lp-app-main">
                <div className="row between" style={{ marginBottom: 16 }}>
                  <div>
                    <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.02em" }}>December 2026 pulse</div>
                    <div className="muted" style={{ fontSize: 12 }}>Open until 26 Dec. Every number comes from a group of 5 or more.</div>
                  </div>
                  <span className="btn btn-primary btn-sm" aria-hidden>New survey</span>
                </div>
                <div className="lp-app-grid">
                  <div className="lp-app-card">
                    <div className="lp-app-label">eNPS <span className="delta delta-up">▲ 10</span></div>
                    <div style={{ display: "grid", placeItems: "center" }}><EnpsGauge score={27} size={200} caption="22 answers" /></div>
                  </div>
                  <div className="lp-app-card">
                    <div className="lp-app-label">Themes <span className="muted">last 6 months</span></div>
                    <div className="theme-rows">
                      {THEMES.map((t) => (
                        <div key={t.name} className="theme-row" style={{ height: 36 }}>
                          <span className="t-name">{t.name}</span>
                          <Sparkline values={t.spark} width={72} />
                          <span className="t-score">{t.score}</span>
                          <span className={`delta ${t.delta > 0 ? "delta-up" : "delta-down"}`}>{t.delta > 0 ? "▲" : "▼"} {Math.abs(t.delta)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="lp-app-card" style={{ marginTop: 12 }}>
                  <div className="lp-app-label">Departments × themes</div>
                  <Heatmap
                    themes={["workload", "manager", "growth", "wellbeing"]}
                    overall={{ group: "Company", hidden: null, n: 23, enps: 27, themes: { workload: 61, manager: 74, growth: 68, wellbeing: 60 } }}
                    columns={[
                      { group: "Engineering", hidden: null, n: 8, enps: 0, themes: { workload: 32, manager: 71, growth: 71, wellbeing: 39 } },
                      { group: "Finance & People", hidden: "small", n: null, enps: null, themes: {} },
                      { group: "Sales", hidden: null, n: 7, enps: 43, themes: { workload: 75, manager: 71, growth: 71, wellbeing: 61 } },
                    ]}
                  />
                </div>
              </div>
            </div>
            <p className="lp-caption" data-reveal>The real dashboard, with the fictional demo company. Engineering&rsquo;s workload is the thing to fix this month; Finance &amp; People can&rsquo;t be seen at all.</p>
          </div>
        </section>

        {/* 3 · Split: the data model, explained plainly */}
        <section className="lp-split lp-wrap" id="anonymity">
          <div className="lp-split-copy" data-reveal>
            <p className="lp-kicker">Anonymity</p>
            <h2 className="lp-h2">Who answered and what they said <em>never share a table.</em></h2>
            <p className="lp-body">
              Pulse needs to know that Meera answered, so it can stop reminding her. It never needs to know what Meera said. So the two live apart, with nothing to join them on.
            </p>
            <ul className="lp-ticks">
              <li><IconCheck /> Answers keep only department, location, a tenure band and the day</li>
              <li><IconCheck /> The day, not the time, in IST. No one can line up a timestamp</li>
              <li><IconCheck /> Each link works once, and only its hash is stored</li>
              <li><IconCheck /> Today&rsquo;s answers are added to results tomorrow, so nobody can watch one arrive</li>
            </ul>
          </div>
          <div className="lp-tables" data-reveal style={i(1)}>
            <div className="lp-table">
              <div className="lp-table-head"><span className="mono">participation</span><span className="muted">who was asked</span></div>
              <table>
                <thead><tr><th>Person</th><th>Asked</th><th>Answered</th></tr></thead>
                <tbody>
                  <tr><td>Meera Iyer</td><td>15 Dec</td><td><span className="badge badge-good">Yes</span></td></tr>
                  <tr><td>Arjun Rao</td><td>15 Dec</td><td><span className="badge">Not yet</span></td></tr>
                  <tr><td>Zoya Khan</td><td>15 Dec</td><td><span className="badge badge-good">Yes</span></td></tr>
                </tbody>
              </table>
            </div>
            <div className="lp-gap" aria-hidden><span>no link between them</span></div>
            <div className="lp-table">
              <div className="lp-table-head"><span className="mono">responses</span><span className="muted">what was said</span></div>
              <table>
                <thead><tr><th>Dept</th><th>City</th><th>Tenure</th><th>Day</th></tr></thead>
                <tbody>
                  <tr><td>Sales</td><td>Gurugram</td><td>1–3y</td><td className="tabular">16 Dec</td></tr>
                  <tr><td>Engineering</td><td>Pune</td><td>3y+</td><td className="tabular">17 Dec</td></tr>
                  <tr><td>Engineering</td><td>Bengaluru</td><td>&lt;6m</td><td className="tabular">17 Dec</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* 4 · How it works, as a real sequence */}
        <section className="lp-how" id="how">
          <div className="lp-wrap">
            <div className="lp-section-head" data-reveal>
              <p className="lp-kicker">How it works</p>
              <h2 className="lp-h2">From a question to a change, <em>every two weeks.</em></h2>
            </div>
            <ol className="lp-steps">
              <li data-reveal style={i(0)}>
                <span className="lp-step-n">1</span>
                <h3>Pick three to five questions</h3>
                <p>65 ready-made questions across workload, managers, growth, pay and more. Or write your own.</p>
                <div className="lp-mini">
                  {["My workload is manageable most weeks.", "My manager gives me useful feedback.", "I can switch off after hours."].map((q, k) => (
                    <div key={q} className="lp-mini-q"><span className="lp-check on" aria-hidden><IconCheck /></span>{q}<span className="badge" style={{ marginLeft: "auto" }}>{k === 2 ? "Wellbeing" : k ? "Manager" : "Workload"}</span></div>
                  ))}
                </div>
              </li>
              <li data-reveal style={i(1)}>
                <span className="lp-step-n">2</span>
                <h3>Everyone gets a single-use link</h3>
                <p>By email, or as a card in Atlas. Reminders go on day 2 and 4, only to people who haven&rsquo;t answered.</p>
                <div className="lp-mini lp-mail">
                  <div className="muted" style={{ fontSize: 11.5 }}>To: arjun.rao@neemtree.example</div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Fortnightly pulse (anonymous, about a minute)</div>
                  <div className="muted" style={{ fontSize: 12 }}>Hi Arjun, it takes about a minute. Results are only shown for groups of 5 or more.</div>
                </div>
              </li>
              <li data-reveal style={i(2)}>
                <span className="lp-step-n">3</span>
                <h3>A minute on their phone</h3>
                <p>One question per screen, big buttons, in English or हिन्दी. The promise is on every screen.</p>
                <div className="lp-mini lp-phone">
                  <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.35 }}>I can switch off from work after hours.</div>
                  <div className="lp-scale">{[1, 2, 3, 4, 5].map((n) => <span key={n} className={n === 4 ? "on" : ""}>{n}</span>)}</div>
                  <div className="row muted" style={{ gap: 6, fontSize: 11 }}><IconLock width={12} height={12} /> Shown only in groups of 5 or more</div>
                </div>
              </li>
              <li data-reveal style={i(3)}>
                <span className="lp-step-n">4</span>
                <h3>Say what you changed</h3>
                <p>Turn a low score into an action with an owner and a date, then post it as &ldquo;You said, we did&rdquo;.</p>
                <div className="lp-mini">
                  <div className="row" style={{ gap: 6 }}><span className="badge badge-good">Done</span><span className="badge">Wellbeing</span></div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>No release-week calls after 8 pm</div>
                  <div className="muted" style={{ fontSize: 12 }}>You told us release weeks run late. On-call now rotates, and evenings stay free.</div>
                </div>
              </li>
            </ol>
          </div>
        </section>

        {/* 5 · Specifics for Indian teams */}
        <section className="lp-india lp-wrap" id="india">
          <div className="lp-section-head" data-reveal>
            <p className="lp-kicker">Built for teams in India</p>
            <h2 className="lp-h2">The small details <em>that make people trust it.</em></h2>
          </div>
          <div className="lp-ruled">
            <div className="lp-rule" data-reveal>
              <h3>English and हिन्दी, side by side</h3>
              <div>
                <p className="lp-body">People pick their language on the first screen. The eNPS question and the default pulse set are translated, and so is every button.</p>
                <div className="lp-bilingual">
                  <span>I can see a path to grow here.</span>
                  <span lang="hi">मुझे यहाँ आगे बढ़ने का रास्ता दिखता है।</span>
                </div>
              </div>
            </div>
            <div className="lp-rule" data-reveal>
              <h3>The day, in IST. Never the time</h3>
              <div>
                <p className="lp-body">An answer is stamped <span className="mono">2026-12-17</span>, not <span className="mono">11:42:08</span>. If only one person in Pune answers at lunch, there&rsquo;s nothing to match.</p>
              </div>
            </div>
            <div className="lp-rule" data-reveal>
              <h3>Onboarding and exit, on their own</h3>
              <div>
                <p className="lp-body">New joiners get a check-in on day 7, 30 and 90. Leavers get an exit survey when their last working day is set. Both follow the same rule of five.</p>
              </div>
            </div>
            <div className="lp-rule" data-reveal>
              <h3>Plugs into Atlas</h3>
              <div>
                <p className="lp-body">Atlas syncs the roster, triggers check-ins and shows the CEO a thresholded team mood. It never stores an individual answer.</p>
                <pre className="lp-code"><code>{`GET /api/v1/summary?period=2026-12
{ "enps": 27, "threshold": 5,
  "departments": [
    { "name": "Engineering", "n": 8, "enps": 0 },
    { "name": "Finance & People", "hidden": "small" } ] }`}</code></pre>
              </div>
            </div>
          </div>
        </section>

        {/* 6 · FAQ */}
        <section className="lp-faq lp-wrap" id="faq">
          <div className="lp-section-head" data-reveal>
            <p className="lp-kicker">Questions</p>
            <h2 className="lp-h2">What people ask <em>before they trust it.</em></h2>
          </div>
          <div className="lp-faq-list" data-reveal>
            {FAQ.map((f) => (
              <details key={f.q}>
                <summary>{f.q}<span aria-hidden className="lp-plus" /></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 7 · Closing */}
        <section className="lp-close lp-wrap" data-reveal>
          <div>
            <h2 className="lp-h2">Ask one question this Friday. <em>See what changes.</em></h2>
            <p className="lp-body" style={{ marginTop: 12 }}>The demo has a fictional 40-person company with six months of pulses. Sign in as HR, the CEO, a manager or an engineer.</p>
          </div>
          <Link href="/demo" className="btn btn-primary btn-lg">Open the live demo <IconArrowRight /></Link>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <div className="lp-sign">
            <Wordmark size={22} />
            <HvtSignature height={24} />
          </div>
          <div className="lp-footer-links">
            <a href="#anonymity">Anonymity</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
            <Link href="/demo">Demo</Link>
          </div>
        </div>
        <div className="lp-wrap lp-legal">
          <span>© 2026 Pulse · A product by HVT</span>
          <span>Neemtree Labs is a fictional company used for the demo.</span>
        </div>
      </footer>
    </div>
  );
}
