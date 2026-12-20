import Link from "next/link";
import "./landing.css";
import { ByHvt, Wordmark } from "@/components/Brand";
import { HeroPlan } from "@/components/landing/HeroPlan";
import { RevealRoot } from "@/components/Motion";
import { IconArrow } from "@/components/Icons";

export const metadata = { title: { absolute: "Deskly · know who’s in the office before you leave home" } };

const WEEK = [
  { d: "Mon", n: 21, desk: "A-05", on: true, mates: [210, 28, 330] },
  { d: "Tue", n: 22, desk: "A-06", on: true, mates: [210, 120, 60, 90, 205] },
  { d: "Wed", n: 23, desk: null, on: false, mates: [28] },
  { d: "Thu", n: 24, desk: "A-06", on: true, mates: [210, 330, 60, 90] },
  { d: "Fri", n: 25, desk: null, on: false, mates: [] },
];

const LOG = [
  { t: "09:12", tag: "desk.checked_in", line: "Kabir scans the sticker on A-06. Atlas marks him Office · Bengaluru for today.", tone: "ok" },
  { t: "11:00", tag: "desk.no_show", line: "Nobody checked in at B-04. It goes back to the pool and the no-show is counted.", tone: "warn" },
  { t: "14:10", tag: "room.released", line: "Kabini was booked for 2:00 but nobody turned up. After ten minutes the kiosk shows it free.", tone: "warn" },
  { t: "16:02", tag: "visitor.arrived", line: "Lakshmi scans Rahul’s pass at the gate. Kabir gets: “Rahul from Kaveri AgroTech is at reception.”", tone: "sky" },
];

const SPECS: [string, string][] = [
  ["Asia/Kolkata, everywhere", "Desk days are dates in IST. The 11:00 cutoff means 11:00 in Bengaluru, not on a server in Virginia."],
  ["Built for “three days a week”", "Book whole days, two weeks ahead, with a weekly limit and a capacity cap you set per office."],
  ["Neighbourhoods", "Reserve the Design studio for Design on Tuesdays and Thursdays. Everyone else sees it as not bookable that day."],
  ["DPDP Act by default", "Visitors give the minimum. Their details are deleted 90 days after the visit, the deletion is logged, and only counts are kept."],
  ["The gate phone is enough", "The front desk scans passes in Chrome on any Android phone. No app, no scanner hardware, no SMS bill."],
  ["Plugs into Atlas", "A desk check-in fills Office attendance. Meetings book rooms. The CEO sees booked, in now and visitors on one tile."],
];

const FAQ: [string, string][] = [
  ["Is this access control?", "No. Deskly doesn’t open doors or talk to turnstiles. It tells people where to sit, which room is free and who is at reception."],
  ["Does the guard need an app?", "No. The front desk page runs in the phone’s browser and uses its camera. If the camera won’t start, the guard types the 12-letter code."],
  ["What stops two people booking the same desk?", "The database. Desk bookings have a unique index per desk and day, and room bookings an exclusion constraint on overlapping times, so a race between two taps still ends with one booking."],
  ["Do we have to use Atlas?", "No. Deskly works on its own. With Atlas connected, check-ins become attendance, meetings book rooms, and arrivals become Atlas notifications."],
  ["What do visitors get?", "An email with a QR pass, the office address and a map link. The pass works only on the visit day and stops at midnight IST."],
];

export default function Landing() {
  return (
    <RevealRoot className="dk">
      <header className="dk-nav">
        <div className="dk-wrap dk-nav-in">
          <Wordmark size={18} />
          <nav className="dk-links" aria-label="Sections">
            <a href="#product">Product</a>
            <a href="#day">A day in the office</a>
            <a href="#india">For Indian teams</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="dk-nav-cta">
            <Link href="/signin" className="dk-link-quiet">Sign in</Link>
            <Link href="/signin" className="btn btn-primary btn-sm">Open the demo</Link>
          </div>
        </div>
      </header>

      <section className="dk-hero">
        <div className="dk-wrap">
          <div className="dk-hero-grid">
            <div>
              <p className="dk-kicker reveal"><span className="dk-rule" />Desks · rooms · visitor passes</p>
              <h1 className="dk-h1 reveal" style={{ ["--d" as string]: "80ms" }}>Know who’s in on Tuesday before you leave home.</h1>
            </div>
            <div className="dk-hero-side reveal" style={{ ["--d" as string]: "180ms" }}>
              <p className="dk-lead">Deskly puts your floor plan online. People book the days they come in and sit near their team, meeting rooms stop double-booking, and guests arrive with a QR pass instead of signing a paper register.</p>
              <div className="dk-cta">
                <Link href="/signin" className="btn btn-primary btn-lg">Open the live demo <IconArrow /></Link>
                <a href="#atlas" className="dk-link">How it plugs into Atlas</a>
              </div>
            </div>
          </div>
        </div>
        <div className="dk-wrap dk-hero-stage reveal" id="product" style={{ ["--d" as string]: "260ms" }}>
          <HeroPlan />
          <div className="dk-captions">
            <span><b>01</b> Desks light up as people book Tuesday</span>
            <span><b>02</b> Kabini turns busy for the 2 pm design review</span>
            <span><b>03</b> Rahul’s pass is ready before he reaches the gate</span>
          </div>
        </div>
      </section>

      <section className="dk-sec">
        <div className="dk-wrap dk-split">
          <div className="dk-copy reveal">
            <p className="dk-label">01 · Desks by the day</p>
            <h2 className="dk-h2">Mon, Thu, done. Your week in three taps.</h2>
            <p>Most hybrid policies in India are “come in three days a week”. So Deskly books whole days, not hours. Tick the days, and each one gets a desk next to teammates who are already in.</p>
            <ul className="dk-ticks">
              <li>Nobody checks in by 11:00 IST: the desk goes back to the pool.</li>
              <li>Repeat every Tuesday and Thursday, and it books itself two weeks ahead.</li>
              <li>Limits are enforced on the server: days ahead, days per week, the capacity cap.</li>
            </ul>
          </div>
          <div className="dk-week reveal" style={{ ["--d" as string]: "120ms" }} aria-label="Example week">
            <div className="dk-week-head"><span>WEEK OF 21 DEC · KABIR RAO</span><span>3 OF 3 DAYS</span></div>
            <div className="dk-week-row">
              {WEEK.map((w) => (
                <div key={w.d} className={`dk-day ${w.on ? "on" : ""}`}>
                  <span className="dk-wd">{w.d}</span>
                  <span className="dk-dn">{w.n}</span>
                  <span className="dk-desk">{w.desk ?? "Remote"}</span>
                  <span className="dk-mates">{w.mates.slice(0, 4).map((h, i) => <i key={i} style={{ ["--h" as string]: h }} />)}</span>
                </div>
              ))}
            </div>
            <div className="dk-week-foot">
              <span className="dk-sug">Suggested for Wed: <b className="mono">A-04</b>, next to Meera · 1.6 m</span>
            </div>
          </div>
        </div>
      </section>

      <section className="dk-sec dk-sec-line" id="day">
        <div className="dk-wrap">
          <div className="dk-head reveal">
            <p className="dk-label">02 · A Tuesday at Indiranagar HQ</p>
            <h2 className="dk-h2">What actually happens, in order.</h2>
          </div>
          <ol className="dk-log">
            {LOG.map((l, i) => (
              <li key={l.t} className="reveal" style={{ ["--d" as string]: `${i * 90}ms` }}>
                <span className="dk-t">{l.t}<small>IST</small></span>
                <span className={`dk-tag ${l.tone}`}>{l.tag}</span>
                <p>{l.line}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="dk-sec">
        <div className="dk-wrap dk-split dk-split-rev">
          <div className="dk-kiosk reveal" aria-label="Room display example">
            <div className="dk-kiosk-top"><span>4TH FLOOR · 12 SEATS</span><span className="dk-kiosk-clock">3:41 pm</span></div>
            <div className="dk-kiosk-name">Hampi</div>
            <div className="dk-kiosk-state"><i />Free until 4:30 pm</div>
            <div className="dk-kiosk-btns"><span className="dk-kb primary">Book 30 min</span><span className="dk-kb">Check in</span></div>
            <div className="dk-kiosk-bar"><b style={{ left: "16%", width: "8%" }} /><b style={{ left: "62%", width: "9%" }} /><span style={{ left: "64%" }} /></div>
          </div>
          <div className="dk-copy reveal" style={{ ["--d" as string]: "120ms" }}>
            <p className="dk-label">03 · Rooms</p>
            <h2 className="dk-h2">The old phone in the drawer becomes the room display.</h2>
            <p>Open the room’s display link on any tablet or spare Android and mount it by the door. It says Free until 4:30 or Busy · Design review, and anyone walking past can book 30 minutes.</p>
            <ul className="dk-ticks">
              <li>Drag across the timeline to book. An overlapping slot is refused by the database.</li>
              <li>“Find a room now” lists what’s free for the next 30 or 60 minutes with enough seats.</li>
              <li>Nobody checks in within ten minutes of the start: the room frees up.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="dk-sec dk-sec-line" id="india">
        <div className="dk-wrap">
          <div className="dk-head reveal">
            <p className="dk-label">04 · Made for offices here</p>
            <h2 className="dk-h2">The details that matter in Bengaluru, Pune and Gurugram.</h2>
          </div>
          <dl className="dk-specs">
            {SPECS.map(([k, v], i) => (
              <div key={k} className="reveal" style={{ ["--d" as string]: `${(i % 2) * 80}ms` }}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="dk-sec" id="atlas">
        <div className="dk-wrap dk-split">
          <div className="dk-copy reveal">
            <p className="dk-label">05 · Atlas add-on</p>
            <h2 className="dk-h2">Check in at a desk, and Atlas already knows you’re in.</h2>
            <p>Connect Deskly to Atlas with one <span className="mono">dk_live_</span> key. Atlas pushes the roster, books rooms for meetings, and shows desk days on the calendar. Deskly sends webhooks back for check-ins, no-shows, arrivals and rooms.</p>
            <p className="dk-small">Keys are shown once and stored as a hash. A bad or revoked key gets a 401.</p>
          </div>
          <pre className="dk-code reveal" style={{ ["--d" as string]: "120ms" }}>
{`GET  /api/v1/office-today
→ { "booked": 18, "checked_in": 12,
    "capacity": 32, "visitors_expected": 2,
    "visitors_inside": 0 }

POST /api/v1/rooms/r_kabini/book
{ "title": "Design review",
  "starts_at": "2026-12-22T14:00+05:30",
  "ends_at":   "2026-12-22T15:00+05:30",
  "organiser_ref": "atlas_ishaan",
  "external_ref":  "mtg_8812" }
→ 201 booked · 409 room_taken`}
          </pre>
        </div>
      </section>

      <section className="dk-sec dk-sec-line" id="faq">
        <div className="dk-wrap dk-faq-grid">
          <div className="dk-head reveal">
            <p className="dk-label">06 · Questions</p>
            <h2 className="dk-h2">Plain answers.</h2>
          </div>
          <div className="dk-faq">
            {FAQ.map(([q, a], i) => (
              <details key={q} className="reveal" style={{ ["--d" as string]: `${i * 60}ms` }} open={i === 0}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="dk-close">
        <div className="dk-wrap dk-close-in reveal">
          <h2 className="dk-h2">Walk around Neelgiri Labs’ office.</h2>
          <p>A working demo: 30 people, two floors, 40 desks, five rooms and a front desk. Pick a role and book something.</p>
          <Link href="/signin" className="btn btn-primary btn-lg">Open the live demo <IconArrow /></Link>
        </div>
      </section>

      <footer className="dk-foot">
        <div className="dk-wrap dk-foot-in">
          <div className="dk-sign">
            <Wordmark size={22} href={null} />
            <ByHvt width={86} />
          </div>
          <div className="dk-foot-cols">
            <div><span className="dk-label">Product</span><a href="#product">Floor map</a><a href="#day">Check-in and no-shows</a><a href="#atlas">Atlas API</a></div>
            <div><span className="dk-label">Try it</span><Link href="/signin">Demo sign-in</Link><a href="#faq">FAQ</a></div>
          </div>
        </div>
        <div className="dk-wrap dk-legal"><span>© 2026 Deskly · A product by HVT</span><span>All times IST · Neelgiri Labs is a fictional company</span></div>
      </footer>
    </RevealRoot>
  );
}
