import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/server/session";
import { MAX_EXTRA_QUESTIONS, membersOf, scheduleFor } from "@/lib/domain/checkins";
import { STATES } from "@/lib/seed/holidays";
import { formatDay, localParts, tzLabel } from "@/lib/time";
import { Avatar, PageHead } from "@/components/ui";
import { SettingsTabs } from "@/components/settings-tabs";
import { addAbsence, addOrgHoliday, removeOrgHoliday, saveSchedule } from "../../actions";

export const metadata = { title: "Settings" };
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  const manageable = v.teams.filter((t) => v.canManageTeam(t.id));
  if (!manageable.length) redirect("/app/today");
  const today = localParts(v.now, "Asia/Kolkata").day;
  const year = sp.year === "2027" ? "2027" : today.slice(0, 4) === "2027" ? "2027" : "2026";
  const hol = v.db.holidays.filter((h) => h.day.startsWith(year) && (h.org_id === null || h.org_id === v.person.org_id)).sort((a, b) => a.day.localeCompare(b.day));
  const upcomingAbs = v.db.absences.filter((a) => a.day >= today).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 12);
  const name = (id: string) => v.db.people.find((p) => p.id === id)?.name ?? "—";

  return (
    <div>
      <PageHead
        overline="Settings"
        title="Teams, schedules & calendar"
        desc="When each team is asked, what it is asked, who reads the digest, and the days nobody should be asked at all."
        actions={v.canAdmin && <SettingsTabs active="teams" />}
      />

      <div className="stack-lg" style={{ gap: 20 }}>
      {manageable.map((team) => {
        const s = scheduleFor(v.db, team.id);
        const members = membersOf(v.db, team.id);
        const qs = [...s.questions.map((q) => q.label), ...Array(Math.max(0, MAX_EXTRA_QUESTIONS - s.questions.length)).fill("")];
        return (
          <form key={team.id} action={saveSchedule} className="card enter">
            <input type="hidden" name="team" value={team.id} />
            <div className="card-head">
              <div style={{ minWidth: 0 }}>
                <div className="t-h2">{team.name}</div>
                <div className="t-xs t-3">Lead: {team.lead_id ? name(team.lead_id) : "none"}{team.external_ref ? <> · Atlas ref <code>{team.external_ref}</code></> : null}</div>
              </div>
              <button className="btn btn-primary btn-sm">Save changes</button>
            </div>
            <div className="card-pad stack-lg" style={{ gap: 22 }}>
            <div className="grid-3">
              <div>
                <span className="label">Standup days</span>
                <div className="row wrap" style={{ gap: 4 }}>
                  {DAYS.map((d, i) => (
                    <label key={d} className="opt opt-inline t-sm">
                      <input type="checkbox" name="weekday" value={i + 1} defaultChecked={s.weekdays.includes(i + 1)} />{d}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid-2" style={{ gap: 10 }}>
                <div><label className="label" htmlFor={`pt-${team.id}`}>Prompt (each person's local time)</label><input id={`pt-${team.id}`} type="time" name="prompt_time" defaultValue={s.prompt_time} className="input" /></div>
                <div><label className="label" htmlFor={`st-${team.id}`}>Summary & lock (lead's time)</label><input id={`st-${team.id}`} type="time" name="summary_time" defaultValue={s.summary_time} className="input" /></div>
              </div>
              <div className="stack" style={{ gap: 8 }}>
                <label className="row t-sm t-2" style={{ alignItems: "flex-start" }}><input type="checkbox" name="mood_enabled" defaultChecked={s.mood_enabled} style={{ marginTop: 3 }} /> Ask for mood (team average only, shown at 3+ answers)</label>
                <label className="t-sm t-2 row" style={{ gap: 8 }}>Digest goes to
                  <select name="summary_recipients" defaultValue={team.summary_recipients} className="select select-sm">
                    <option value="lead">the lead</option><option value="team">the whole team</option>
                  </select>
                </label>
                <label className="t-sm t-2 row" style={{ gap: 8 }}>Visible to
                  <select name="visibility" defaultValue={team.visibility} className="select select-sm">
                    <option value="team">the team</option><option value="org">the whole organisation</option>
                  </select>
                </label>
              </div>
            </div>
            <div>
              <span className="label">Questions</span>
              <div className="t-xs t-3" style={{ marginBottom: 8 }}>Yesterday, today and blockers are always asked. Add up to {MAX_EXTRA_QUESTIONS} more (5 in total). Leave a box empty to remove it.</div>
              <div className="grid-2">
                <div className="stack" style={{ gap: 6 }}>
                  {["What did you do yesterday?", "What will you do today?", "Anything blocking you?"].map((q) => <input key={q} className="input" value={q} disabled aria-label={q} />)}
                </div>
                <div className="stack" style={{ gap: 6 }}>
                  {qs.map((q, i) => <input key={i} name="question" className="input" defaultValue={q} placeholder={i === 0 ? "e.g. Any PRs that need a review?" : "Optional question"} aria-label={`Extra question ${i + 1}`} maxLength={140} />)}
                </div>
              </div>
            </div>
            <div>
              <span className="label">Members · {members.length}</span>
              <div className="row wrap" style={{ gap: 6 }}>
                {members.map((m) => (
                  <span key={m.id} className="chip" style={{ height: 28, paddingLeft: 4 }}><Avatar name={m.name} size="sm" /><span>{m.name}</span><b>{m.state_code ?? "—"} · {tzLabel(m.timezone)}</b></span>
                ))}
              </div>
              <div className="t-xs t-3" style={{ marginTop: 8 }}>When Atlas is connected, members and leads sync from Atlas teams with <code>PUT /api/v1/teams/:ref</code>.</div>
            </div>
            </div>
          </form>
        );
      })}

      <div className="grid-2">
        <div className="card card-pad stack">
          <div className="row between">
            <div className="t-h2">Holiday calendar</div>
            <div className="seg"><a href="/app/settings?year=2026" className={year === "2026" ? "active" : ""}>2026</a><a href="/app/settings?year=2027" className={year === "2027" ? "active" : ""}>2027</a></div>
          </div>
          <div className="alert alert-amber t-sm">Library dates are marked <strong>verify</strong>: festival dates follow the lunar calendar and each state publishes its own gazette list. Check them before you rely on them.</div>
          <div style={{ maxHeight: 380, overflow: "auto", border: "1px solid var(--line)", borderRadius: 8 }}>
            <table className="tbl">
              <thead><tr><th>Day</th><th>Holiday</th><th>Where</th><th /></tr></thead>
              <tbody>
                {hol.map((h) => (
                  <tr key={h.id}>
                    <td style={{ whiteSpace: "nowrap" }} className="mono t-xs">{formatDay(h.day)}</td>
                    <td className="strong">{h.name}{h.verify && <span className="pill pill-amber" style={{ marginLeft: 6 }}>verify</span>}</td>
                    <td className="t-xs">{h.state_code ? STATES[h.state_code] ?? h.state_code : "National"}{h.org_id && <span className="pill" style={{ marginLeft: 6 }}>company</span>}</td>
                    <td>{h.org_id && v.canAdmin && <form action={removeOrgHoliday}><input type="hidden" name="id" value={h.id} /><button className="btn btn-sm btn-ghost">Remove</button></form>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {v.canAdmin && (
            <form action={addOrgHoliday} className="row wrap" style={{ gap: 6 }}>
              <input type="date" name="day" className="input input-sm" style={{ width: 150 }} required aria-label="Day" />
              <input name="name" className="input input-sm grow" style={{ width: 160 }} placeholder="Company holiday, e.g. Founders' day" required aria-label="Name" />
              <select name="state" className="select select-sm" style={{ width: 140 }} aria-label="State"><option value="">All states</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
              <button className="btn btn-sm">Add</button>
            </form>
          )}
        </div>
        <div className="card card-pad stack">
          <div className="t-h2">Leave & days off</div>
          <div className="t-sm t-3">When Atlas is connected, approved leave arrives with <code>PUT /api/v1/absences</code>. You can also add a day here.</div>
          <table className="tbl">
            <thead><tr><th>Who</th><th>Day</th><th>Source</th></tr></thead>
            <tbody>
              {upcomingAbs.map((a) => (
                <tr key={a.id}><td className="strong">{name(a.person_id)}</td><td className="mono t-xs">{formatDay(a.day)}</td><td><span className="pill">{a.source === "atlas_leave" ? "Atlas leave" : "Manual"}</span></td></tr>
              ))}
              {!upcomingAbs.length && <tr><td colSpan={3} className="t-3">No upcoming leave.</td></tr>}
            </tbody>
          </table>
          <form action={addAbsence} className="row wrap" style={{ gap: 6 }}>
            <select name="person" className="select select-sm" style={{ width: 200 }} aria-label="Person">
              {[...new Map(manageable.flatMap((t) => membersOf(v.db, t.id)).map((p) => [p.id, p])).values()].map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input type="date" name="day" className="input input-sm" style={{ width: 150 }} required aria-label="Day" />
            <button className="btn btn-sm">Add day off</button>
          </form>
        </div>
      </div>
    </div>
    </div>
  );
}
