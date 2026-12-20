import Link from "next/link";
import { Fragment, Suspense } from "react";
import { pickTeam, requireViewer } from "@/lib/server/session";
import { findCheckin, isLocked, lockAt, membersOf, scheduleFor, teamToday, teamTz } from "@/lib/domain/checkins";
import { buildDigest, participationLine } from "@/lib/domain/digest";
import { sortBoard } from "@/lib/domain/blockers";
import { formatDay, formatTime, localParts, tzLabel } from "@/lib/time";
import { Avatar, Empty, Icon, Kbd, Md, PageHead } from "@/components/ui";
import { TeamTabs } from "@/components/nav";
import { BlockerCard } from "@/components/blocker-card";
import { openInAppCheckin, setOffTodayAction } from "../../actions";

export const metadata = { title: "Today" };

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  const team = pickTeam(v, sp.team);
  if (!team) return <div className="card"><Empty title="You're not in a team yet" icon="users">Ask an admin to add you, or sync teams from Atlas with PUT /api/v1/teams/:ref.</Empty></div>;

  const day = teamToday(v.db, team, v.now);
  const sched = scheduleFor(v.db, team.id);
  const tz = teamTz(v.db, team);
  const digest = buildDigest(v.db, team, day);
  const blockers = sortBoard(v.db.blockers.filter((b) => b.team_id === team.id && b.status !== "resolved"));
  blockers.sort((a, b) => (a.severity === b.severity ? a.created_at.localeCompare(b.created_at) : a.severity === "blocked" ? -1 : 1));
  const members = membersOf(v.db, team.id);
  const rows = v.db.checkins.filter((c) => c.team_id === team.id && c.day === day);
  const submitted = rows.filter((c) => c.status === "submitted").sort((a, b) => (a.submitted_at ?? "").localeCompare(b.submitted_at ?? ""));
  const waiting = Math.max(0, members.length - submitted.length - digest.participation.skipped.length);
  const locked = isLocked(v.db, team, day, v.now);
  const lockTime = formatTime(lockAt(v.db, team, day).toISOString(), tz);

  const isMember = !v.readOnly && members.some((m) => m.id === v.person.id);
  const myDay = localParts(v.now, v.person.timezone).day;
  const mine = isMember ? findCheckin(v.db, team.id, v.person.id, myDay) : undefined;
  const manualOff = v.db.absences.some((a) => a.person_id === v.person.id && a.day === myDay && a.source === "manual");
  const offToday = v.db.absences.some((a) => a.person_id === v.person.id && a.day === myDay);
  const name = (id: string) => v.db.people.find((p) => p.id === id)?.name ?? "—";
  const tasksOf = (cid: string) => v.db.checkin_tasks.filter((t) => t.checkin_id === cid && t.kind === "today");
  const rate = digest.participation.rate;
  const sent = v.db.summaries.find((s) => s.team_id === team.id && s.day === day);
  const done = mine?.status === "submitted";
  const away = !done && (offToday || mine?.status === "skipped");

  const primary = isMember ? (
    done ? (
      <Link className="btn btn-sm" href={`/app/checkin?team=${team.id}`}><Icon name="pen" size={14} />Edit check-in</Link>
    ) : away ? null : (
      <form action={openInAppCheckin}><input type="hidden" name="team" value={team.id} /><button className="btn btn-primary btn-sm">Check in<Kbd>C</Kbd></button></form>
    )
  ) : null;

  return (
    <div>
      <PageHead
        overline={formatDay(day, { weekday: "long", day: "numeric", month: "long" })}
        title={team.name}
        desc={<>Prompt {sched.prompt_time} in each person&apos;s local time · digest {sched.summary_time} {tzLabel(tz)} · {locked ? <>answers locked at {lockTime}, later edits are marked</> : <>editable until {lockTime}</>}</>}
        actions={<><Suspense><TeamTabs teams={v.teams} current={team.id} base="/app/today" /></Suspense>{primary}</>}
      />

      <div className="grid-4 stagger" style={{ marginBottom: 24 }}>
        <div className="card stat">
          <div className="overline">Checked in</div>
          <div className="v">{digest.participation.submitted}<small> / {digest.participation.expected}</small></div>
          <div className="meter" style={{ marginTop: 10 }}><i style={{ width: `${Math.round((rate ?? 0) * 100)}%` }} /></div>
        </div>
        <div className="card stat">
          <div className="overline">Open blockers</div>
          <div className="v" style={{ color: blockers.length ? "var(--red)" : undefined }}>{blockers.length}</div>
          <div className="t-xs t-3" style={{ marginTop: 6 }}>{blockers.filter((b) => b.severity === "blocked").length} fully blocked</div>
        </div>
        <div className="card stat">
          <div className="overline">Away today</div>
          <div className="v">{digest.participation.skipped.length}</div>
          <div className="t-xs t-3 trunc" style={{ marginTop: 6 }}>{digest.participation.skipped.length ? digest.participation.skipped.map((s) => s.name.split(" ")[0]).join(", ") : "Everyone is in"}</div>
        </div>
        <div className="card stat">
          <div className="overline">Team mood</div>
          <div className="v">{digest.mood ? <>{digest.mood.average}<small> / 5</small></> : <span className="t-3">—</span>}</div>
          <div className="t-xs t-3" style={{ marginTop: 6 }}>{digest.mood ? `Average of ${digest.mood.answers}` : sched.mood_enabled ? "Shown at 3+ answers" : "Off for this team"}</div>
        </div>
      </div>

      <div className="grid-main">
        <div className="stack-lg">
          <section>
            <div className="sec-head">
              <h2 className="t-h2"><span className="t-red"><Icon name="blockers" size={15} /></span>Blockers first <span className="sec-count">{blockers.length}</span></h2>
              <Link href={`/app/blockers?team=${team.id}`} className="btn btn-ghost btn-sm">Board<Icon name="arrow" size={13} /></Link>
            </div>
            <div className="card list stagger">
              {blockers.length ? blockers.map((b) => <BlockerCard key={b.id} b={b} v={v} today={day} />) : <Empty title="Nothing is blocked">New blockers from today&apos;s check-ins land here first.</Empty>}
            </div>
          </section>

          <section>
            <div className="sec-head">
              <h2 className="t-h2">Check-ins <span className="sec-count">{submitted.length}</span></h2>
              {waiting > 0 && <span className="t-xs t-3">{waiting} still to come</span>}
            </div>
            <div className="card list stagger">
              {submitted.length ? submitted.map((c) => {
                const tasks = tasksOf(c.id);
                const extra = c.answers.extra.filter((e) => e.answer);
                const blocked = v.db.blockers.some((b) => b.checkin_id === c.id && b.status !== "resolved");
                return (
                  <article key={c.id} className="li">
                    <Avatar name={name(c.person_id)} />
                    <div className="li-main">
                      <div className="li-title">
                        <span>{name(c.person_id)}</span>
                        <span className="mono t-xs t-3" style={{ fontWeight: 400 }}>{c.submitted_at ? formatTime(c.submitted_at, v.person.timezone) : ""}</span>
                        {c.edited_after_lock && <span className="pill">edited after lock</span>}
                        {blocked && <span className="pill pill-red">blocked</span>}
                      </div>
                      <div className="ci-body"><Md text={c.answers.today} /></div>
                      {tasks.length > 0 && <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>{tasks.map((t) => <span key={t.task_ref} className="chip"><b>{t.task_ref}</b><span>{t.title_snapshot}</span></span>)}</div>}
                      <details className="ci-more">
                        <summary><Icon name="chev" size={12} />Yesterday{extra.length ? " and more" : ""}</summary>
                        <dl className="qa">
                          <dt>Yesterday</dt>
                          <dd><Md text={c.answers.yesterday} /></dd>
                          {extra.map((e) => {
                            const label = sched.questions.find((q) => q.id === e.question_id)?.label ?? "Extra";
                            return <Fragment key={e.question_id}><dt title={label} className="trunc">{label}</dt><dd><Md text={e.answer} /></dd></Fragment>;
                          })}
                        </dl>
                      </details>
                    </div>
                  </article>
                );
              }) : <Empty title="No check-ins yet today" icon="clock">Prompts go out at {sched.prompt_time} in each person&apos;s local time. Standup shows a team rate, never a list of who hasn&apos;t posted.</Empty>}
            </div>
          </section>
        </div>

        <aside className="stack">
          {isMember && (
            <div className="card card-pad enter" style={done ? undefined : { borderColor: "var(--amber-line)" }}>
              <div className="overline">Your check-in</div>
              {done ? (
                <div className="stack-sm" style={{ marginTop: 10 }}>
                  <div className="row"><span className="pill pill-green"><Icon name="check" size={11} stroke={2.2} />Done</span><span className="t-sm t-3 mono">{formatTime(mine!.submitted_at!, v.person.timezone)}</span></div>
                  <div className="t-sm t-2">{locked ? `Answers locked at ${lockTime}. Edits now show as edited.` : `You can edit until ${lockTime}.`}</div>
                </div>
              ) : away ? (
                <div className="stack-sm" style={{ marginTop: 10 }}>
                  <div className="t-sm t-2">{mine?.skip_reason ?? "You're off today"}. No prompt, and you&apos;re not counted.</div>
                  {manualOff && <form action={setOffTodayAction}><input type="hidden" name="off" value="0" /><button className="btn btn-sm">I&apos;m working after all</button></form>}
                </div>
              ) : (
                <div className="stack-sm" style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: "-0.02em" }}>Three boxes, about a minute.</div>
                  <div className="t-sm t-2">Yesterday is prefilled from your last plan.</div>
                  <form action={openInAppCheckin}><input type="hidden" name="team" value={team.id} /><button className="btn btn-primary btn-block">Check in now<Kbd>C</Kbd></button></form>
                  <form action={setOffTodayAction}><input type="hidden" name="off" value="1" /><button className="btn btn-ghost btn-sm btn-block">I&apos;m off today</button></form>
                </div>
              )}
            </div>
          )}

          <Link href={`/app/summary?team=${team.id}&day=${day}`} className="card card-pad row" style={{ alignItems: "flex-start" }}>
            <span className="mail-ico summary"><Icon name="summary" size={14} /></span>
            <div className="grow">
              <div className="t-h3">Today&apos;s digest</div>
              <div className="t-sm t-3">{sent ? `Sent ${formatTime(sent.sent_at, tz)} to ${team.summary_recipients === "team" ? "the team" : "the lead"}` : `Goes out at ${sched.summary_time} ${tzLabel(tz)}`}</div>
            </div>
            <Icon name="chev" size={14} />
          </Link>

          <div className="card card-pad">
            <div className="overline">Participation</div>
            <div className="t-sm t-2" style={{ marginTop: 8 }}>{participationLine(digest)}</div>
            <div className="t-xs t-3" style={{ marginTop: 8 }}>A team rate only. Nobody gets a list of who hasn&apos;t posted.</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
