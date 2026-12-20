import Link from "next/link";
import { requirePerson } from "@/lib/session";
import { data } from "@/lib/data";
import { addDays, fmtDay, fmtTime, istDay, istMinutes, isWeekend, weekStart, WEEKDAY_SHORT, weekday } from "@/lib/time";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/Avatar";
import { Empty } from "@/components/Skeleton";
import { Ticker } from "@/components/Motion";
import { BarChart } from "@/components/Charts";
import { CheckInButton } from "./parts";
import { IconArrow, IconCheck, IconDesk, IconGuest, IconPlus, IconRoom, IconUsers } from "@/components/Icons";

export const metadata = { title: "Home" };

export default async function Home() {
  const me = await requirePerson();
  await data.tickJobs();
  const today = istDay();
  const weekend = isWeekend(today);
  // On a weekend, plan the coming week.
  const mon = weekend ? addDays(weekStart(today), 7) : weekStart(today);
  const focusDay = weekend ? mon : today;
  const office = (await data.listOffices())[0];
  const [mine, todayStats, team, rooms, visitors, bundle, week] = await Promise.all([
    data.myBookings(me.id, mon, addDays(mon, 4)),
    data.officeToday(office.id),
    data.teammatesOn(me.id, focusDay),
    data.myRoomBookings(me.id),
    data.listVisitors({ hostId: me.id }),
    data.getOfficeBundle(office.id),
    data.weekSummary(office.id, mon, 5),
  ]);
  const days = Array.from({ length: 5 }, (_, i) => addDays(mon, i));
  const byDay = new Map(mine.filter((b) => b.status === "booked" || b.status === "checked_in").map((b) => [b.day, b]));
  const todayBooking = byDay.get(today);
  const releasedToday = mine.find((b) => b.day === today && b.status === "no_show");
  const officeDays = byDay.size;
  const target = bundle.policy.office_days_target;
  const hour = Math.floor(istMinutes(new Date()) / 60);
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const upcomingVisitors = visitors.filter((v) => v.status === "expected" || v.status === "checked_in").slice(0, 4);
  const focusSummary = week.find((w) => w.day === focusDay);
  const booked = weekend ? focusSummary?.booked ?? 0 : todayStats.booked;
  const cap = bundle.capacity;
  const pct = cap ? Math.round((booked / cap) * 100) : 0;

  return (
    <div className="page">
      <PageHeader title={`${greet}, ${me.name.split(" ")[0]}`} sub={<>{office.name}, {office.city} · {fmtDay(today)} · all times IST{weekend ? " · it’s the weekend, so this is next week" : ""}</>}>
        <Link className="btn" href="/app/visitors#invite"><IconGuest /> Invite a visitor</Link>
        <Link className="btn btn-primary" href="/app/desks"><IconPlus /> Book office days</Link>
      </PageHeader>

      <section className="card fade-in" style={{ ["--d" as string]: "60ms" }}>
        <div className="card-head">
          <div>
            <h2>Your office days · week of {fmtDay(mon, false)}</h2>
            <p>{officeDays} of {target} planned. Your team’s target is {target} days a week; nobody is tracked individually.</p>
          </div>
          <div style={{ width: 140 }} className="stack-sm">
            <span className="micro muted mono" style={{ textAlign: "right" }}>{officeDays}/{target} DAYS</span>
            <div className="meter"><i style={{ width: `${Math.min(100, (officeDays / target) * 100)}%` }} /></div>
          </div>
        </div>
        <div className="week">
          {days.map((d) => {
            const b = byDay.get(d);
            const s = week.find((w) => w.day === d);
            const past = d < today;
            return (
              <Link key={d} href={`/app/desks?day=${d}`} className={`day ${b ? "mine" : ""} ${past ? "past" : ""} ${d === today ? "today" : ""}`}>
                <span className="wd">{WEEKDAY_SHORT[weekday(d)]}{d === today ? " · today" : ""}</span>
                <span className="dn">{Number(d.slice(8))}</span>
                <span className="what">{b ? b.desk?.code : past ? "—" : "Not booked"}</span>
                {s && <span className="meter"><i style={{ width: `${Math.min(100, (s.booked / Math.max(1, s.capacity)) * 100)}%` }} /></span>}
                {b && <span className={`day-tick ${b.status === "checked_in" ? "in" : ""}`}><IconCheck /></span>}
              </Link>
            );
          })}
        </div>
      </section>

      <section className="stats fade-in" style={{ ["--d" as string]: "120ms" }} aria-label="Office today">
        <div className="stat">
          <span className="eyebrow">{weekend ? `Booked · ${fmtDay(focusDay)}` : "Desks booked today"}</span>
          <span className="stat-v"><Ticker value={booked} /><small>/{cap}</small></span>
          <div className={`meter ${pct >= 90 ? "warn" : ""}`}><i style={{ width: `${Math.min(100, pct)}%` }} /></div>
          <span className="stat-sub">{pct}% of the {office.capacity_pct}% capacity cap</span>
        </div>
        <div className="stat">
          <span className="eyebrow">In the office now</span>
          <span className="stat-v"><Ticker value={todayStats.checked_in} /></span>
          <span className="stat-sub">{weekend ? "Office closed today" : `checked in before ${office.checkin_cutoff}`}</span>
        </div>
        <div className="stat">
          <span className="eyebrow">Desks released</span>
          <span className="stat-v"><Ticker value={todayStats.no_shows} /></span>
          <span className="stat-sub">no check-in by {office.checkin_cutoff} IST</span>
        </div>
        <div className="stat">
          <span className="eyebrow">Visitors today</span>
          <span className="stat-v"><Ticker value={todayStats.visitors_expected + todayStats.visitors_inside} /></span>
          <span className="stat-sub">{todayStats.visitors_inside} inside · {todayStats.visitors_expected} expected</span>
        </div>
      </section>

      <div className="grid-main">
        <section className="card fade-in" style={{ ["--d" as string]: "180ms" }}>
          <div className="card-head">
            <div>
              <h3>Desks booked, week of {fmtDay(mon, false)}</h3>
              <p>{bundle.desks.filter((d) => d.active).length} desks · the dashed line is the capacity cap ({cap})</p>
            </div>
            <Link href="/app/desks" className="btn btn-quiet btn-sm">Open map <IconArrow /></Link>
          </div>
          <BarChart max={bundle.desks.filter((d) => d.active).length} cap={cap}
            data={week.map((w) => ({ label: WEEKDAY_SHORT[weekday(w.day)], value: w.booked, highlight: w.day === focusDay }))} />
        </section>

        <section className="card fade-in" style={{ ["--d" as string]: "220ms" }}>
          <div className="card-head"><h3 className="panel-title"><IconDesk /> {weekend ? "Next office day" : "Your desk today"}</h3></div>
          {todayBooking ? (
            <div className="stack">
              <div className="row between">
                <span style={{ fontFamily: "var(--font-head)", fontSize: 40, letterSpacing: "-0.04em", lineHeight: 1 }} className="mono">{todayBooking.desk?.code}</span>
                {todayBooking.status === "checked_in" ? <span className="badge badge-ok">Checked in</span> : <span className="badge badge-warn">Not checked in</span>}
              </div>
              <p className="small secondary">{todayBooking.status === "checked_in" ? `You checked in at ${fmtTime(todayBooking.checked_in_at!)}.` : `Check in between ${office.checkin_opens} and ${office.checkin_cutoff} IST, or the desk goes back to the pool.`}</p>
              {todayBooking.status === "booked" && <CheckInButton />}
            </div>
          ) : weekend ? (
            byDay.get(mon) ? (
              <div className="stack">
                <span style={{ fontFamily: "var(--font-head)", fontSize: 40, letterSpacing: "-0.04em", lineHeight: 1 }} className="mono">{byDay.get(mon)!.desk?.code}</span>
                <p className="small secondary">Booked for {fmtDay(mon)}. Check in by {office.checkin_cutoff} on the day.</p>
              </div>
            ) : (
              <Empty title={`Not booked for ${fmtDay(mon)}`} action={<Link className="btn btn-sm" href={`/app/desks?day=${mon}`}>Pick a desk</Link>}>
                {team.length ? `${team.length} from ${me.team} are already in that day.` : "Book now and teammates will be offered desks near you."}
              </Empty>
            )
          ) : (
            <Empty title={releasedToday ? "Your desk was released" : "Not booked today"} action={<Link className="btn btn-sm" href={`/app/desks?day=${today}`}>Find a desk for today</Link>}>
              {releasedToday ? `Nobody checked in by ${office.checkin_cutoff}, so it went back to the pool.` : "Free desks are on the map. Scanning a desk’s QR sticker books it and checks you in."}
            </Empty>
          )}
        </section>
      </div>

      <div className="grid-3">
        <section className="card fade-in" style={{ ["--d" as string]: "260ms" }}>
          <div className="card-head">
            <div><h3 className="panel-title"><IconUsers /> {me.team} · {weekend ? fmtDay(focusDay) : "today"}</h3></div>
            <span className="badge plain num">{team.length}</span>
          </div>
          {team.length ? (
            <div className="list">
              {team.slice(0, 5).map((t) => (
                <div key={t.person.id} className="list-item">
                  <Avatar name={t.person.name} hue={t.person.hue} />
                  <span className="grow li-title truncate">{t.person.name}</span>
                  <span className="mono tiny muted">{t.desk.code}</span>
                </div>
              ))}
              {team.length > 5 && <div className="list-item tiny muted">and {team.length - 5} more</div>}
            </div>
          ) : (
            <Empty title="Nobody yet">Nobody from {me.team} has booked {weekend ? fmtDay(focusDay) : "today"} yet.</Empty>
          )}
        </section>

        <section className="card fade-in" style={{ ["--d" as string]: "300ms" }}>
          <div className="card-head"><h3 className="panel-title"><IconRoom /> Your rooms</h3><Link className="btn btn-quiet btn-sm" href="/app/rooms">Rooms</Link></div>
          {rooms.length === 0 ? (
            <Empty title="No rooms booked" action={<Link className="btn btn-sm" href="/app/rooms#find">Find a room now</Link>}>Drag across the timeline to book one.</Empty>
          ) : (
            <div className="list">
              {rooms.slice(0, 4).map((r) => (
                <div key={r.id} className="list-item">
                  <div className="grow">
                    <div className="li-title truncate">{r.title}</div>
                    <div className="li-sub mono">{r.room?.name} · {fmtDay(istDay(r.starts_at))} · {fmtTime(r.starts_at)}–{fmtTime(r.ends_at)}</div>
                  </div>
                  <span className={`badge ${r.status === "checked_in" ? "badge-ok" : "badge-sky"}`}>{r.status === "checked_in" ? "In use" : "Booked"}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card fade-in" style={{ ["--d" as string]: "340ms" }}>
          <div className="card-head"><h3 className="panel-title"><IconGuest /> Your guests</h3><Link className="btn btn-quiet btn-sm" href="/app/visitors#invite">Invite</Link></div>
          {upcomingVisitors.length === 0 ? (
            <Empty title="No visitors coming">Invite one and they get a QR pass by email. You’re told when they reach reception.</Empty>
          ) : (
            <div className="list">
              {upcomingVisitors.map((v) => (
                <div key={v.id} className="list-item">
                  <div className="grow">
                    <div className="li-title truncate">{v.name}{v.company && <span className="muted"> · {v.company}</span>}</div>
                    <div className="li-sub mono">{fmtDay(istDay(v.expected_at))} · {fmtTime(v.expected_at)}</div>
                  </div>
                  <span className={`badge ${v.status === "checked_in" ? "badge-ok" : "badge-sky"}`}>{v.status === "checked_in" ? "At reception" : "Expected"}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
