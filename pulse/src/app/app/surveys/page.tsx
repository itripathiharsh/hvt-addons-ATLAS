import Link from "next/link";
import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { formatDay } from "@/lib/util";
import { PageHead } from "@/components/ui";
import { remindAction } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Surveys" };

const STATUS = { draft: "badge", scheduled: "badge badge-warn", open: "badge badge-good", closed: "badge" } as const;
const KIND = { pulse: "Pulse", enps: "eNPS", onboarding: "Onboarding", exit: "Exit", custom: "Custom" } as const;

export default async function SurveysPage() {
  const { org } = await requireSession(["owner", "admin"]);
  const store = getStore();
  const surveys = (await store.all("surveys", { orgId: org.id })).sort((a, b) => b.opensAt.localeCompare(a.opensAt));
  const parts = await store.all("participation");
  const stat = (id: string) => {
    const p = parts.filter((x) => x.surveyId === id && x.sentAt);
    const r = p.filter((x) => x.responded).length;
    return { invited: p.length, responded: r, rate: p.length ? Math.round((r / p.length) * 100) : 0 };
  };
  const sq = await store.all("survey_questions");
  return (
    <>
      <PageHead title="Surveys" sub={`Reminders go out ${org.reminderDays.map((d) => `on day ${d}`).join(" and ")}, only to people who haven't answered.`}>
        <form action={remindAction}><button className="btn">Send due reminders</button></form>
        <Link className="btn btn-primary" href="/app/surveys/new">New survey</Link>
      </PageHead>
      <div className="table-wrap rise">
        <table className="table">
          <thead>
            <tr><th>Survey</th><th>Type</th><th>Status</th><th>Window</th><th>Questions</th><th style={{ width: 220 }}>Responses</th></tr>
          </thead>
          <tbody>
            {surveys.map((s, i) => {
              const st = stat(s.id);
              return (
                <tr key={s.id} className="rise" style={{ ["--i" as string]: Math.min(i, 12) } as CSSProperties}>
                  <td><Link href={`/app/surveys/${s.id}`} style={{ fontWeight: 600 }}>{s.title}</Link>{!s.anonymous && <span className="badge badge-warn" style={{ marginLeft: 8 }}>Named</span>}</td>
                  <td>{KIND[s.kind]}{s.schedule.cadence === "rolling" ? " · rolling" : s.schedule.cadence !== "once" ? ` · ${s.schedule.cadence}` : ""}</td>
                  <td><span className={STATUS[s.status]}>{s.status}</span></td>
                  <td className="muted">{s.closesAt ? `${formatDay(s.opensAt)} → ${formatDay(s.closesAt)}` : "Always on"}</td>
                  <td className="tabular">{sq.filter((x) => x.surveyId === s.id).length}</td>
                  <td>
                    <div className="row" style={{ gap: 10 }}>
                      <div className="bar" style={{ flex: 1 }}><span style={{ width: `${st.rate}%` }} /></div>
                      <span className="tabular muted" style={{ fontSize: 12.5, width: 70, textAlign: "right" }}>{st.responded}/{st.invited}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
