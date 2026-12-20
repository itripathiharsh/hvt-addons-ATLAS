import type { CSSProperties } from "react";
import { requireSession, canAdmin } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { SCORED_THEMES, THEME_LABEL } from "@/lib/library";
import { formatDay } from "@/lib/util";
import { EmptyState, PageHead } from "@/components/ui";
import { IconCheck } from "@/components/icons";
import { createActionItem, updateActionItem } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Actions" };

const STATUS = { open: ["Open", "badge"], in_progress: ["In progress", "badge badge-warn"], done: ["Done", "badge badge-good"] } as const;

export default async function Actions() {
  const { org, member } = await requireSession(["owner", "admin", "leadership", "manager"]);
  const store = getStore();
  let items = (await store.all("actions", { orgId: org.id })).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (member.role === "manager" && member.personId) {
    const me = await store.get("people", member.personId);
    items = items.filter((a) => a.groupType === "company" || (a.groupType === "department" && a.groupValue === me?.department) || (a.groupType === "location" && a.groupValue === me?.location));
  }
  const people = await store.all("people", { orgId: org.id });
  const depts = [...new Set(people.map((p) => p.department))].sort();
  const locs = [...new Set(people.map((p) => p.location))].sort();
  const admin = canAdmin(member.role);
  return (
    <>
      <PageHead title="Actions" sub="Turn a result into a fix with an owner and a date. Publishing it posts a “You said, we did” update to everyone, which is why people keep answering." />
      <div className={admin ? "grid side-grid" : "grid"}>
        <div className="stack">
          {items.length === 0 && <EmptyState icon={<IconCheck />} title="No actions yet">Pick a low score on the dashboard and turn it into a fix with an owner and a date.</EmptyState>}
          {items.map((a, i) => (
            <div key={a.id} className="card rise" style={{ ["--i" as string]: i } as CSSProperties}>
              <div className="row between" style={{ alignItems: "flex-start" }}>
                <div>
                  <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
                    <span className={STATUS[a.status][1]}>{STATUS[a.status][0]}</span>
                    {a.theme && <span className="badge">{THEME_LABEL[a.theme]}</span>}
                    <span className="badge">{a.groupType === "company" ? "Whole company" : a.groupValue}</span>
                    {a.published && <span className="badge badge-rose">Published</span>}
                  </div>
                  <h3 style={{ fontSize: 16 }}>{a.title}</h3>
                  <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Owner: {a.ownerName || "—"} · due {formatDay(a.dueOn)}</div>
                  {a.published && a.body && <p style={{ marginTop: 10, maxWidth: 680 }} className="secondary">{a.body}</p>}
                </div>
                {admin && (
                  <form action={updateActionItem} className="row">
                    <input type="hidden" name="id" value={a.id} />
                    <input type="hidden" name="intent" value="status" />
                    <select className="select" name="status" defaultValue={a.status} style={{ height: 32, width: 130 }}>
                      <option value="open">Open</option><option value="in_progress">In progress</option><option value="done">Done</option>
                    </select>
                    <button className="btn btn-sm">Save</button>
                  </form>
                )}
              </div>
              {admin && !a.published && (
                <form action={updateActionItem} className="stack" style={{ marginTop: 14, gap: 8 }}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="intent" value="publish" />
                  <textarea className="textarea" name="body" placeholder="You told us… so we… (shown to everyone)" style={{ minHeight: 70 }} />
                  <div><button className="btn btn-primary btn-sm">Publish as “You said, we did”</button></div>
                </form>
              )}
              {admin && a.published && (
                <form action={updateActionItem} style={{ marginTop: 10 }}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="intent" value="unpublish" />
                  <button className="btn btn-ghost btn-sm">Unpublish</button>
                </form>
              )}
            </div>
          ))}
        </div>
        {admin && (
          <form action={createActionItem} className="card stack rise">
            <h3>New action</h3>
            <div className="field"><label className="label" htmlFor="title">What will change?</label><input className="input" id="title" name="title" required placeholder="Fix the Pune office Wi-Fi" /></div>
            <div className="grid g-2" style={{ gap: 10 }}>
              <div className="field"><label className="label" htmlFor="theme">Theme</label><select className="select" id="theme" name="theme"><option value="">—</option>{SCORED_THEMES.map((t) => (<option key={t} value={t}>{THEME_LABEL[t]}</option>))}</select></div>
              <div className="field"><label className="label" htmlFor="dueOn">Due</label><input className="input" type="date" id="dueOn" name="dueOn" /></div>
            </div>
            <div className="grid g-2" style={{ gap: 10 }}>
              <div className="field"><label className="label" htmlFor="groupType">For</label><select className="select" id="groupType" name="groupType"><option value="company">Whole company</option><option value="department">A department</option><option value="location">A location</option></select></div>
              <div className="field"><label className="label" htmlFor="groupValue">Which</label><select className="select" id="groupValue" name="groupValue"><option value="">—</option><optgroup label="Departments">{depts.map((d) => (<option key={d}>{d}</option>))}</optgroup><optgroup label="Locations">{locs.map((d) => (<option key={d}>{d}</option>))}</optgroup></select></div>
            </div>
            <div className="field"><label className="label" htmlFor="ownerName">Owner</label><input className="input" id="ownerName" name="ownerName" placeholder="Priya Patil" /></div>
            <button className="btn btn-primary">Create action</button>
          </form>
        )}
      </div>
    </>
  );
}
