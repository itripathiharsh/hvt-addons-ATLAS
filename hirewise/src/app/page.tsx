import Link from 'next/link';
import './landing.css';
import { ByHVT, Icon, Wordmark } from '@/components/brand';
import { HeroStage, ReferralRail, RevealRoot, Tick } from '@/components/landing-interactive';
import { DEMO_ORG_SLUG } from '@/lib/db/seed';

const SPECIFICS = [
  { k: 'Pay in ₹ LPA', v: 'Salary ranges read “₹28–42 LPA”, formatted the Indian way, and you choose whether to show them.' },
  { k: 'Notice and CTC, always', v: 'Every form asks notice period, current and expected CTC. You stop chasing them on calls.' },
  { k: 'DPDP consent', v: 'Applicants agree to your retention period. Data past it is deleted every night, and the deletion is logged.' },
  { k: 'Bonus caps per FY', v: 'Caps run April to March, per employee, by department and level. The most specific rule wins.' },
  { k: 'WhatsApp, not an API bill', v: 'Share buttons use plain wa.me and LinkedIn links with the message already written.' },
  { k: 'Resumes stay private', v: 'Files sit in a private bucket. Staff see them signed in; Atlas gets links that expire in an hour.' },
];

const FAQ = [
  {
    q: 'Is Hirewise an applicant tracking system?',
    a: 'No. It is the front door: the careers site, the apply form, referrals and a light inbox for a first yes or no. Interviews, scorecards and offers stay in Atlas Hiring, and statuses flow back so referrers and candidates see progress.',
  },
  {
    q: 'Who gets credit when two people refer the same candidate?',
    a: 'The first one. A referral holds for 90 days from the first touch, keyed on the candidate’s email. A later link from someone else does not take it over, and a candidate who applied on their own first is not credited to anyone.',
  },
  {
    q: 'Do candidates need an account?',
    a: 'No. They fill one form, upload a resume and get a status link by email. The page works with JavaScript off and on a slow phone connection.',
  },
  {
    q: 'Will our roles show up on Google?',
    a: 'Every published job page carries JobPosting structured data, rendered on the server, with salary, location, type and the closing date. That makes it eligible for Google’s job search. Google decides what it shows.',
  },
  {
    q: 'How does it connect to Atlas?',
    a: 'With an API key from Settings. Atlas pushes roles and employees in, and gets applicants back through signed webhooks. Marking a hire in Atlas starts the bonus clock here.',
  },
];

export default function HomePage() {
  return (
    <div className="lp">
      <RevealRoot />
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-in">
          <Wordmark href="/" />
          <nav className="lp-links" aria-label="Sections">
            <a href="#careers">Careers site</a>
            <a href="#referrals">Referrals</a>
            <a href="#india">For Indian teams</a>
            <a href="#faq">Questions</a>
          </nav>
          <div className="lp-nav-cta">
            <Link href="/login" className="lp-signin">
              Sign in
            </Link>
            <Link href="/login" className="btn btn-ink btn-sm">
              Try the demo
            </Link>
          </div>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-wrap lp-hero-grid">
          <div className="lp-hero-copy">
            <p className="lp-kicker rise">Careers sites and employee referrals, for teams in India</p>
            <h1 className="lp-h1 rise rise-1">
              Hire the people your people <em>already know.</em>
            </h1>
            <p className="lp-lead rise rise-2">
              Hirewise gives your company a careers page worth sharing, and gives every employee a referral link that credits them fairly. First touch wins, for 90 days. The bonus waits for probation.
            </p>
            <div className="lp-cta rise rise-3">
              <Link href="/login" className="btn btn-primary btn-lg">
                Open the demo workspace
              </Link>
              <Link href={`/c/${DEMO_ORG_SLUG}`} className="lp-textlink">
                See a live careers site <Icon name="arrow" size={15} />
              </Link>
            </div>
            <dl className="lp-hero-notes rise rise-4">
              <div>
                <dt>For candidates</dt>
                <dd>One form, no account</dd>
              </div>
              <div>
                <dt>For employees</dt>
                <dd>A link per role</dd>
              </div>
              <div>
                <dt>For HR</dt>
                <dd>Bonuses due on a date</dd>
              </div>
            </dl>
          </div>
          <div className="lp-hero-stage rise rise-2">
            <HeroStage />
          </div>
        </div>
      </section>

      {/* Full-bleed product moment: the candidate inbox */}
      <section className="lp-band" id="careers">
        <div className="lp-wrap">
          <div className="lp-band-head" data-reveal>
            <h2 className="lp-h2">Every applicant arrives with where they came from.</h2>
            <p className="lp-body">
              Referral, Google Jobs, LinkedIn or a campus drive. Notice period and CTC sit next to the name, the resume opens beside it, and a first decision is one click.
            </p>
          </div>
          <div className="lp-inbox" data-reveal>
            <div className="lpi-side">
              <div className="lpi-tabs">
                <span className="on">Active 6</span>
                <span>New 3</span>
                <span>Shortlisted 1</span>
              </div>
              {[
                { n: 'Arjun Mehta', r: 'Senior Backend Engineer · Pune', s: 'Referral · Ananya', c: 'violet', w: '2 h', sel: true },
                { n: 'Sneha Patil', r: 'Product Designer · Bengaluru', s: 'LinkedIn', c: 'blue', w: '1 d' },
                { n: 'Kabir Singh', r: 'Android Engineer · Hyderabad', s: 'Google Jobs', c: 'blue', w: '1 d' },
                { n: 'Rahul Verma', r: 'Data Analyst Intern · Nagpur', s: 'Campus · COEP', c: 'amber', w: '3 d' },
                { n: 'Priya Nair', r: 'Senior Backend Engineer · Kochi', s: 'Direct', c: '', w: '6 d' },
              ].map((x) => (
                <div key={x.n} className={`lpi-row${x.sel ? ' sel' : ''}`}>
                  <span className="avatar">{x.n.split(' ').map((p) => p[0]).join('')}</span>
                  <div style={{ minWidth: 0 }}>
                    <b>{x.n}</b>
                    <span className="lpi-meta">{x.r}</span>
                    <span className={`badge ${x.c ? `badge-${x.c}` : ''}`}>{x.s}</span>
                  </div>
                  <span className="lpi-when">{x.w}</span>
                </div>
              ))}
            </div>
            <div className="lpi-main">
              <div className="lpi-head">
                <span className="avatar avatar-lg">AM</span>
                <div>
                  <b>Arjun Mehta</b>
                  <span>Senior Backend Engineer · applied 2 h ago</span>
                </div>
                <div className="lpi-actions">
                  <span className="btn btn-ghost btn-sm">In review</span>
                  <span className="btn btn-primary btn-sm">Shortlist</span>
                </div>
              </div>
              <div className="lpi-kv">
                <div>
                  <span>Notice</span>
                  <b>30 days</b>
                </div>
                <div>
                  <span>Current CTC</span>
                  <b>₹27 LPA</b>
                </div>
                <div>
                  <span>Expected CTC</span>
                  <b>₹36 LPA</b>
                </div>
              </div>
              <div className="lpi-ref">
                <span className="avatar avatar-sm">AR</span>
                Referred by Ananya Rao · credit holds until 19 Mar 2027
              </div>
              <div className="lpi-resume" aria-hidden>
                <i style={{ width: '42%' }} />
                <i style={{ width: '64%' }} />
                <i style={{ width: '88%' }} />
                <i style={{ width: '76%' }} />
                <i style={{ width: '82%' }} />
                <i style={{ width: '58%' }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Split: Google structured data */}
      <section className="lp-split">
        <div className="lp-wrap lp-split-grid">
          <div data-reveal>
            <p className="lp-num">01</p>
            <h2 className="lp-h2">Your job pages, written for people and read by Google.</h2>
            <p className="lp-body">
              Each role is a fast, server-rendered page in your brand colour. Behind it sits the JobPosting data Google asks for, so the role is eligible for Google’s job search without paying a job board.
            </p>
            <ul className="lp-ticks">
              <li>Salary range, location, remote and closing date</li>
              <li>A share image per role for LinkedIn and WhatsApp</li>
              <li>“Closing soon” appears a week before the deadline</li>
            </ul>
          </div>
          <div className="lp-code" data-reveal>
            <div className="lp-code-bar">
              <span>kaveri.hirewise.app/jobs/senior-backend-engineer</span>
            </div>
            <pre>
              <span className="c">{'<script type="application/ld+json">'}</span>
              {'\n{\n  '}
              <span className="k">&quot;@type&quot;</span>: <span className="s">&quot;JobPosting&quot;</span>,{'\n  '}
              <span className="k">&quot;title&quot;</span>: <span className="s">&quot;Senior Backend Engineer&quot;</span>,{'\n  '}
              <span className="k">&quot;employmentType&quot;</span>: <span className="s">&quot;FULL_TIME&quot;</span>,{'\n  '}
              <span className="k">&quot;jobLocation&quot;</span>: {'{ '}
              <span className="s">&quot;Pune, IN&quot;</span>
              {' }'},{'\n  '}
              <span className="k">&quot;baseSalary&quot;</span>: {'{\n    '}
              <span className="k">&quot;currency&quot;</span>: <span className="s">&quot;INR&quot;</span>,{'\n    '}
              <span className="k">&quot;minValue&quot;</span>: <span className="n">2800000</span>,{'\n    '}
              <span className="k">&quot;maxValue&quot;</span>: <span className="n">4200000</span>
              {'\n  },\n  '}
              <span className="k">&quot;validThrough&quot;</span>: <span className="s">&quot;2027-01-28&quot;</span>
              {'\n}'}
            </pre>
          </div>
        </div>
      </section>

      {/* How a referral moves: a real sequence */}
      <section className="lp-how" id="referrals">
        <div className="lp-wrap">
          <div className="lp-how-head" data-reveal>
            <p className="lp-num">02</p>
            <h2 className="lp-h2">How a referral moves, with real dates.</h2>
            <p className="lp-body">
              No spreadsheet, no WhatsApp thread with HR. Each step changes on its own, and the referrer sees every one of them, except the reasons someone was not selected.
            </p>
          </div>
          <ReferralRail
            steps={[
              { when: 'Tue 2 Dec', title: 'Ananya shares her link', body: 'She copies the WhatsApp text from My referrals. The link carries her code; nothing to install.', tag: 'Link opened, first touch recorded' },
              { when: 'Thu 4 Dec', title: 'Arjun applies', body: 'He applies from his phone. Ananya gets the credit, locked to his email for 90 days.', tag: 'Credit until 4 Mar 2027' },
              { when: 'Mon 12 Jan', title: 'He is hired in Atlas', body: 'The stage change comes back over the API. The Engineering rule applies: ₹50,000, payable after 90 days.', tag: 'Bonus pending until 12 Apr' },
              { when: 'April payroll', title: 'Probation passes', body: 'Hirewise sends referral.bonus_due. Atlas adds the line to the next payroll run for HR to approve.', tag: 'Marked paid, logged' },
            ]}
          />
          <div className="lp-how-total" data-reveal>
            <span>Bonus for this hire</span>
            <b>
              <Tick to={50000} prefix="₹" />
            </b>
            <span className="muted">paid once, after probation, within the FY cap</span>
          </div>
        </div>
      </section>

      <section className="lp-quote">
        <div className="lp-wrap" data-reveal>
          <blockquote>
            <span className="q">A person reads every application.</span>
            <cite>The line at the bottom of every Hirewise job page. We built the inbox so it stays true.</cite>
          </blockquote>
        </div>
      </section>

      {/* Specifics: Indian context */}
      <section className="lp-specifics" id="india">
        <div className="lp-wrap lp-spec-grid">
          <div data-reveal>
            <p className="lp-num">03</p>
            <h2 className="lp-h2">Made for how hiring works here.</h2>
            <p className="lp-body">The details an Indian HR team would otherwise patch in with forms and follow-up calls.</p>
          </div>
          <dl className="lp-spec-list" data-reveal>
            {SPECIFICS.map((s) => (
              <div key={s.k}>
                <dt>{s.k}</dt>
                <dd>{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="lp-faq" id="faq">
        <div className="lp-wrap lp-faq-grid">
          <h2 className="lp-h2" data-reveal>
            Questions people ask first
          </h2>
          <div className="lp-faq-list" data-reveal>
            {FAQ.map((f, i) => (
              <details key={f.q} open={i === 0}>
                <summary>
                  {f.q}
                  <Icon name="plus" size={16} />
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-close">
        <div className="lp-wrap" data-reveal>
          <h2 className="lp-close-h">Put your open roles somewhere worth sharing.</h2>
          <div className="lp-cta">
            <Link href="/login" className="btn btn-primary btn-lg">
              Open the demo workspace
            </Link>
            <Link href={`/c/${DEMO_ORG_SLUG}`} className="lp-textlink">
              Browse the Sahyadri Labs careers site <Icon name="arrow" size={15} />
            </Link>
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-grid">
          <div className="lp-foot-brand">
            <Wordmark href="/" />
            <ByHVT />
            <p>Careers sites and employee referrals. An add-on for Atlas, the people OS for Indian teams.</p>
          </div>
          <nav className="lp-foot-links" aria-label="Footer">
            <div>
              <b>Product</b>
              <a href="#careers">Careers site</a>
              <a href="#referrals">Referrals</a>
              <a href="#india">For Indian teams</a>
            </div>
            <div>
              <b>Try it</b>
              <Link href="/login">Demo workspace</Link>
              <Link href={`/c/${DEMO_ORG_SLUG}`}>Example careers site</Link>
            </div>
          </nav>
        </div>
        <div className="lp-wrap lp-foot-base">
          <span>© 2026 Hirewise · A product by HVT</span>
          <span>Dates and times in IST</span>
        </div>
      </footer>
    </div>
  );
}
