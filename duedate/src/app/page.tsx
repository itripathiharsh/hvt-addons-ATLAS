import Link from 'next/link';
import './landing.css';
import { ByHVT, Wordmark } from '@/components/brand';
import { Icon } from '@/components/icons';
import { CountUp, Reveal } from '@/components/motion';
import { HeroCalendar } from '@/components/landing/hero-calendar';
import { LandingNav } from '@/components/landing/nav';
import { computeDueDate, isApplicable, monthlyPeriod, quarterlyPeriod, stateScopeOk, type Facts } from '@/lib/engine/rules';
import { STARTER_RULES } from '@/lib/engine/starter-pack';
import { formatDate } from '@/lib/dates';

/** The demo company's facts, as the wizard would record them. */
const DEMO_FACTS: Facts = {
  headcount_total: 53, esi_eligible: 12, by_state: { KA: 41, MH: 12 }, office_states: ['KA', 'MH'],
  has_tan: true, deducts_tds_salary: true, deducts_tds_non_salary: true, entity_type: 'pvt_ltd', expects_tax_liability: true,
  pf_registered: true, bonus_act_covered: false,
};
const rule = (k: string) => STARTER_RULES.find((r) => r.key === k)!;

const LEDGER = [
  { due: '2026-12-07', title: 'TDS deposit', period: 'Nov 2026', form: 'Challan ITNS 281', owner: 'Meera Iyer', ref: 'CIN 05103 26817', status: 'Verified', tone: 't-ok' },
  { due: '2026-12-15', title: 'EPF contribution + ECR', period: 'Nov 2026', form: 'ECR', owner: 'Meera Iyer', ref: 'TRRN 0510308…', status: 'Filed', tone: 't-filed' },
  { due: '2026-12-15', title: 'ESI contribution', period: 'Nov 2026', form: 'ESI challan', owner: 'Meera Iyer', ref: 'ESIC-2719044186', status: 'Verified', tone: 't-ok' },
  { due: '2026-12-15', title: 'Advance tax, 3rd instalment', period: 'Q3 FY2026-27', form: 'Challan ITNS 280', owner: 'Rohit Kulkarni', ref: 'CIN 05103 41190', status: 'Verified', tone: 't-ok' },
  { due: '2026-12-20', title: 'Professional tax, Karnataka', period: 'Nov 2026', form: 'PT payment', owner: 'Meera Iyer', ref: '—', status: 'Due soon', tone: 't-warn' },
  { due: '2026-12-31', title: 'Professional tax, Maharashtra', period: 'Nov 2026', form: 'PTRC return', owner: 'Meera Iyer', ref: '—', status: 'Upcoming', tone: '' },
];

const STEPS = [
  { n: '01', t: 'Answer nine questions', d: 'Staff per state, how many earn ₹21,000 a month or less, whether you hold a TAN and deduct TDS. Or let Atlas send the numbers.' },
  { n: '02', t: 'Get this year’s calendar', d: 'Each rule that applies becomes dated obligations for April to March, with an owner and a reviewer from your defaults.' },
  { n: '03', t: 'File on the portal, then here', d: 'The owner files on EPFO, ESIC or TRACES as usual, then marks it filed with the date, the challan number and the PDF.' },
  { n: '04', t: 'A second person verifies', d: 'The reviewer checks the proof and verifies. The item locks; only an admin can unlock it, and the reason is logged.' },
];

const FAQ = [
  { q: 'Does Duedate file anything with the government?', a: 'No. It holds no portal logins. People file on the official portals, then record the filing in Duedate with proof.' },
  { q: 'Are the due dates guaranteed to be right?', a: 'No, and the app says so. Every rule shows its source link and the date someone last checked it. The starter rules haven’t been checked yet, so each one says “To verify” until a person confirms it against the source.' },
  { q: 'What happens when the government extends a date?', a: 'The extension is recorded once, with the circular link. Every matching obligation moves, shows “Extended from 7 Dec to 15 Dec”, and its reminders reschedule.' },
  { q: 'Does it calculate PF, ESI or TDS amounts?', a: 'No. Payroll stays in Atlas or your payroll tool. Duedate tracks the deadlines, the owners and the proof, and estimates late interest from the rule’s data, labelled as an estimate.' },
  { q: 'Can our CA use it?', a: 'Yes. Invite them with the CA role: they can file and verify, but not change company settings. A multi-client workspace for CA firms is planned, not built.' },
  { q: 'What does it cost?', a: 'Pricing isn’t set yet. The demo runs on a fictional company, so you can try every role without signing up.' },
];

export default function Landing() {
  const esi = isApplicable(rule('esi_contribution_monthly'), DEMO_FACTS);
  const applies = ['pf_ecr_monthly', 'esi_contribution_monthly', 'tds_return_24q', 'pt_ka', 'pt_tn', 'bonus_annual_return'].map((k) => {
    const r = rule(k);
    const res = isApplicable(r, DEMO_FACTS);
    return { key: k, title: r.title, applies: res.applies && stateScopeOk(r, DEMO_FACTS), reason: res.reason.replace(`${r.title} `, '') };
  });
  const tdsMarch = computeDueDate(rule('tds_deposit_monthly'), monthlyPeriod(2027, 3))!;
  const tdsFeb = computeDueDate(rule('tds_deposit_monthly'), monthlyPeriod(2027, 2))!;
  const q3 = computeDueDate(rule('tds_return_24q'), quarterlyPeriod(2026, 3))!;
  const ptMhFeb = computeDueDate(rule('pt_mh'), monthlyPeriod(2027, 1))!;

  return (
    <div className="lp">
      <LandingNav />

      {/* ---------- Hero ---------- */}
      <header className="lp-hero">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-copy">
            <div className="lp-kicker rise">Statutory compliance calendar <span>for Indian companies</span></div>
            <h1 className="lp-h1 rise" style={{ ['--i' as string]: 1 }}>Every statutory deadline, on one page.</h1>
            <p className="lp-lead rise" style={{ ['--i' as string]: 2 }}>
              Duedate works out which PF, ESI, TDS, professional tax and labour filings apply to your company, puts each one on a calendar with an owner, and keeps the challan as proof.
            </p>
            <div className="lp-cta rise" style={{ ['--i' as string]: 3 }}>
              <Link href="/signin" className="btn btn-ink btn-lg">Open the demo company <span className="arrow">→</span></Link>
              <a href="#how" className="lp-textlink">See how it works</a>
            </div>
            <p className="lp-quiet rise" style={{ ['--i' as string]: 4 }}>
              PF for November is due on 15 December. Meera owns it.<br />That is the whole idea.
            </p>
          </div>
          <div className="lp-hero-visual rise" style={{ ['--i' as string]: 2 }}>
            <HeroCalendar />
          </div>
        </div>
      </header>

      {/* ---------- Product facts strip ---------- */}
      <section className="lp-facts" aria-label="What is in the product">
        <div className="lp-wrap lp-facts-grid">
          <Reveal i={0} className="lp-fact"><b><CountUp to={STARTER_RULES.length} onView /></b><span>starter rules across PF, ESI, TDS, PT and LWF, each with its source link</span></Reveal>
          <Reveal i={1} className="lp-fact"><b><CountUp to={9} onView /></b><span>questions decide which of them apply, each with a written reason</span></Reveal>
          <Reveal i={2} className="lp-fact"><b><CountUp to={4} onView /></b><span>reminders per item: seven, three and one day before, and on the day</span></Reveal>
          <Reveal i={3} className="lp-fact"><b><CountUp to={10} onView /><small>min</small></b><span>is how long a proof download link lasts. Files stay private.</span></Reveal>
        </div>
      </section>

      {/* ---------- Full-bleed ledger ---------- */}
      <section className="lp-band" id="ledger">
        <div className="lp-wrap">
          <Reveal className="lp-band-head">
            <div className="lp-label">The ledger</div>
            <h2 className="lp-h2">December at Kaveri AgroTech, as the finance team sees it.</h2>
            <p className="lp-p">One row per filing. Who owns it, what it was filed with, and whether someone else has checked it. Nothing lives in a spreadsheet tab that only one person understands.</p>
          </Reveal>
          <Reveal i={1} className="lp-ledger">
            <div className="lp-ledger-bar">
              <span><b>December 2026</b> · 6 filings</span>
              <span className="lp-ledger-legend"><i className="ok" />Verified <i className="filed" />Filed <i className="warn" />Due soon</span>
            </div>
            <div className="lp-table-scroll">
              <table className="table lp-table">
                <thead><tr><th>Due</th><th>Obligation</th><th>Period</th><th>Owner</th><th>Reference</th><th className="right">Status</th></tr></thead>
                <tbody>
                  {LEDGER.map((r) => (
                    <tr key={r.title}>
                      <td style={{ width: 90 }}><span className="dnum"><b>{Number(r.due.slice(8))}</b><span>Dec</span></span></td>
                      <td><span className="t-title">{r.title}</span><div className="t-sub">{r.form}</div></td>
                      <td className="nowrap secondary">{r.period}</td>
                      <td className="nowrap"><span className="who"><span className="avatar sm">{r.owner.split(' ').map((p) => p[0]).join('')}</span>{r.owner}</span></td>
                      <td className="mono small secondary nowrap">{r.ref}</td>
                      <td className="right"><span className={`pill ${r.tone}`}><span className="dot" />{r.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
          <p className="lp-fine">Kaveri AgroTech is a fictional company used in the demo. Names and numbers are made up.</p>
        </div>
      </section>

      {/* ---------- Applicability split ---------- */}
      <section className="lp-section lp-split" id="applicability">
        <div className="lp-wrap lp-split-grid">
          <Reveal className="lp-split-copy">
            <div className="lp-label">Applicability</div>
            <h2 className="lp-h2">What applies, with the reason written down.</h2>
            <p className="lp-p">A company with eight staff doesn’t see ESI. A company with nobody in Tamil Nadu doesn’t see Tamil Nadu professional tax. When the answer is yes, Duedate says why, in a sentence you can show your CA:</p>
            <blockquote className="lp-quote">“{esi.reason}”</blockquote>
            <p className="lp-p">Headcount changes re-run it. If Atlas reports a payroll run that takes the company past a threshold, the new filing appears on the calendar the same day.</p>
          </Reveal>
          <Reveal i={1} className="lp-applies">
            <div className="lp-applies-head"><span>Kaveri AgroTech Pvt Ltd</span><span className="faint">53 staff · KA 41 · MH 12</span></div>
            {applies.map((a) => (
              <div key={a.key} className={`lp-apply ${a.applies ? '' : 'no'}`}>
                <span className={`tick ${a.applies ? "" : "no"}`} aria-hidden>{a.applies ? <Icon name="check" size={12} /> : <Icon name="x" size={12} />}</span>
                <div>
                  <b>{a.title}</b>
                  <p>{a.reason.charAt(0).toUpperCase() + a.reason.slice(1)}</p>
                </div>
              </div>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="lp-section lp-how" id="how">
        <div className="lp-wrap">
          <Reveal className="lp-how-head">
            <div className="lp-label">How it works</div>
            <h2 className="lp-h2">From a list of questions to a filing someone has checked.</h2>
          </Reveal>
          <ol className="lp-steps">
            {STEPS.map((s, i) => (
              <Reveal key={s.n} as="li" i={i} className="lp-step">
                <span className="lp-step-n">{s.n}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
                <div className="lp-step-ui" aria-hidden>
                  {i === 0 && <div className="mini-q"><span>Staff earning ≤ ₹21,000/month</span><b className="num">12</b></div>}
                  {i === 1 && <div className="mini-row"><span className="dnum"><b>15</b><span>Jan</span></span><span>PF · Dec 2026</span><span className="pill"><span className="dot" />Upcoming</span></div>}
                  {i === 2 && <div className="mini-file"><span className="file-ico pdf">PDF</span><span className="mono">ECR_challan_Nov.pdf</span></div>}
                  {i === 3 && <span className="stamp" style={{ animation: 'none' }}><Icon name="lock" size={12} /> Verified · locked</span>}
                </div>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- Indian specifics ---------- */}
      <section className="lp-section lp-specifics" id="coverage">
        <div className="lp-wrap lp-spec-grid">
          <Reveal className="lp-spec-head">
            <div className="lp-label">Written for India</div>
            <h2 className="lp-h2">The exceptions are where filings slip. They’re in the rules.</h2>
            <p className="lp-p">Rules are data, not code. When a state changes a date, someone edits a row with the new circular, and every company’s calendar follows.</p>
          </Reveal>
          <dl className="lp-spec">
            <Reveal i={0} className="lp-spec-row"><dt>March TDS</dt><dd>Tax deducted in March is due on <b>{formatDate(tdsMarch)}</b>, not the 7th. February’s is due on {formatDate(tdsFeb)}.</dd><code>tds_deposit_monthly</code></Reveal>
            <Reveal i={1} className="lp-spec-row"><dt>Quarterly returns</dt><dd>24Q and 26Q follow the financial year: the October–December quarter is due on <b>{formatDate(q3)}</b>.</dd><code>tds_return_24q</code></Reveal>
            <Reveal i={2} className="lp-spec-row"><dt>Month ends</dt><dd>“Last day of the next month” lands on <b>{formatDate(ptMhFeb)}</b> for January, and on the 29th in a leap year.</dd><code>pt_mh</code></Reveal>
            <Reveal i={3} className="lp-spec-row"><dt>No PT states</dt><dd>Delhi and Uttar Pradesh have no professional tax, and the setup says so instead of leaving you guessing.</dd><code>pt_&lt;state&gt;</code></Reveal>
            <Reveal i={4} className="lp-spec-row"><dt>IST dates</dt><dd>Due dates are stored as calendar dates in Asia/Kolkata, so a deadline never slides a day because a server sits in another time zone.</dd><code>DATE</code></Reveal>
            <Reveal i={5} className="lp-spec-row"><dt>April to March</dt><dd>The dashboard, the heatmap and the compliance score all run on the Indian financial year.</dd><code>FY2026-27</code></Reveal>
          </dl>
        </div>
      </section>

      {/* ---------- Atlas + honesty ---------- */}
      <section className="lp-section lp-atlas" id="api">
        <div className="lp-wrap lp-atlas-grid">
          <Reveal className="lp-atlas-copy">
            <div className="lp-label">Plugs into Atlas</div>
            <h2 className="lp-h2">“3 filings due this week” on the HR Ops screen.</h2>
            <p className="lp-p">Atlas calls Duedate with a hashed API key for the week’s summary, and sends headcount after each payroll run. Webhooks, signed with a per-endpoint secret, tell it when something is filed, verified or overdue.</p>
            <ul className="lp-checks">
              <li><Icon name="check" size={14} />Keys shown once, stored as SHA-256 hashes</li>
              <li><Icon name="check" size={14} />Every proof upload, verification and unlock in an append-only log</li>
              <li><Icon name="check" size={14} />A private iCal link for Google Calendar or Outlook</li>
            </ul>
          </Reveal>
          <Reveal i={1} className="lp-code-wrap">
            <div className="lp-code-bar"><span className="mono">GET /api/v1/summary?as_of=2026-12-14</span></div>
            <pre className="code lp-code">{`{
  `}<span className="k">&quot;due_this_week&quot;</span>{`: 3,
  `}<span className="k">&quot;overdue&quot;</span>{`: 0,
  `}<span className="k">&quot;filed_this_month&quot;</span>{`: 2,
  `}<span className="k">&quot;compliance_score&quot;</span>{`: 93,
  `}<span className="k">&quot;next&quot;</span>{`: [{
    `}<span className="k">&quot;title&quot;</span>{`: `}<span className="s">&quot;EPF contribution + ECR&quot;</span>{`,
    `}<span className="k">&quot;due_date&quot;</span>{`: `}<span className="s">&quot;2026-12-15&quot;</span>{`,
    `}<span className="k">&quot;owner&quot;</span>{`: { `}<span className="k">&quot;name&quot;</span>{`: `}<span className="s">&quot;Meera Iyer&quot;</span>{` },
    `}<span className="k">&quot;rule_verified_on&quot;</span>{`: null
  }]
}`}</pre>
          </Reveal>
        </div>
        <div className="lp-wrap">
          <Reveal className="lp-honest">
            <Icon name="info" size={16} />
            <p><b>An honest note on the rules.</b> None of the {STARTER_RULES.length} starter rules has been checked against its official source yet. Until someone does, each shows “To verify” with the source link, and the API returns <span className="mono">rule_verified_on: null</span>. Duedate is not legal advice.</p>
          </Reveal>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="lp-section lp-faq" id="faq">
        <div className="lp-wrap lp-faq-grid">
          <Reveal className="lp-faq-head">
            <div className="lp-label">Questions</div>
            <h2 className="lp-h2">What it does, and what it doesn’t.</h2>
          </Reveal>
          <div className="lp-faq-list">
            {FAQ.map((f, i) => (
              <Reveal key={f.q} i={i}>
                <details className="lp-qa">
                  <summary><span>{f.q}</span><Icon name="plus" size={16} /></summary>
                  <p>{f.a}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Footer CTA ---------- */}
      <section className="lp-end">
        <div className="lp-wrap">
          <Reveal className="lp-end-inner">
            <h2 className="lp-end-h">Put this financial year on one page.</h2>
            <div className="lp-cta">
              <Link href="/signin" className="btn btn-primary btn-lg">Open the demo company <span className="arrow">→</span></Link>
              <span className="lp-quiet" style={{ margin: 0 }}>No sign-up. Five roles to try, from owner to auditor.</span>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-grid">
          <div className="lp-foot-brand">
            <Wordmark size={22} />
            <ByHVT height={26} />
          </div>
          <nav className="lp-foot-links" aria-label="Footer">
            <a href="#ledger">Ledger</a><a href="#applicability">Applicability</a><a href="#how">How it works</a><a href="#api">API</a><a href="#faq">Questions</a><Link href="/signin">Sign in</Link>
          </nav>
        </div>
        <div className="lp-wrap lp-foot-base">
          <span>© 2026 Duedate · A product by HVT</span>
          <span>Based on official sources — verify before filing.</span>
        </div>
      </footer>
    </div>
  );
}
