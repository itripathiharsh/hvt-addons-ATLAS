import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { responseRate } from "@/lib/surveys";
import { THEME_LABEL, questionText } from "@/lib/library";
import { formatDay } from "@/lib/util";
import { AnonymityPromise, PageHead } from "@/components/ui";
import { closeSurveyAction, openSurveyAction, remindAction } from "../../../actions";
import { effectiveThreshold } from "@/lib/anonymity";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getStore().get("surveys", id);
  return { title: s?.title ?? "Survey" };
}

export default async function SurveyDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { org } = await requireSession(["owner", "admin"]);
  const store = getStore();
  const s = await store.get("surveys", id);
  if (!s || s.orgId !== org.id) notFound();
  const sqs = (await store.all("survey_questions", { surveyId: id })).sort((a, b) => a.position - b.position);
  const qmap = new Map((await store.all("questions")).map((q) => [q.id, q]));
  const rate = await responseRate(org.id, [id]);
  const pending = (await store.all("participation", { surveyId: id })).filter((p) => !p.sentAt && p.scheduledFor).length;
  const threshold = effectiveThreshold(org);
  const resultsHref = s.kind === "pulse" || s.kind === "enps" ? `/app/results?period=${s.period}` : `/app/results?survey=${s.id}`;
  return (
    <>
      <PageHead title={s.title} sub={<>{s.status === "open" ? "Open" : s.status[0].toUpperCase() + s.status.slice(1)} · {s.closesAt ? `${formatDay(s.opensAt)} → ${formatDay(s.closesAt)}` : "rolling, sent per person"}{s.audienceDepartments.length ? ` · ${s.audienceDepartments.join(", ")}` : " · everyone"}</>}>
        <Link className="btn" href={resultsHref}>See results</Link>
        {(s.status === "draft" || s.status === "scheduled") && (
          <form action={openSurveyAction}><input type="hidden" name="id" value={s.id} /><button className="btn btn-primary">Send now</button></form>
        )}
        {s.status === "open" && s.closesAt && (
          <>
            <form action={remindAction}><button className="btn">Send due reminders</button></form>
            <form action={closeSurveyAction}><input type="hidden" name="id" value={s.id} /><button className="btn btn-ghost btn-danger">Close survey</button></form>
          </>
        )}
      </PageHead>
      <div className="grid g-3">
        <div className="card rise">
          <div className="card-head"><h3>Response rate</h3><span className="kpi-value" style={{ fontSize: 24 }}>{rate.rate}%</span></div>
          <p className="muted" style={{ marginBottom: 12, fontSize: 12.5 }}>{rate.responded} of {rate.invited} invited have answered{pending ? ` · ${pending} check-ins scheduled` : ""}. This comes from the participation table, which records that someone answered, never what.</p>
          <div className="stack" style={{ gap: 10 }}>
            {rate.byDepartment.map((d, i) => (
              <div key={d.department}>
                <div className="row between" style={{ fontSize: 12.5, marginBottom: 4 }}><span>{d.department}</span><span className="tabular muted">{d.responded}/{d.invited}</span></div>
                <div className="bar"><span style={{ width: `${d.rate}%`, ["--i" as string]: i } as CSSProperties} /></div>
              </div>
            ))}
          </div>
          {rate.responded < threshold && <div className="notice notice-warn" style={{ marginTop: 14 }}>Results appear once {threshold} people have answered.</div>}
        </div>
        <div className="card span-2 rise" style={{ ["--i" as string]: 1 } as CSSProperties}>
          <div className="card-head"><h3>What people see</h3><span className="muted" style={{ fontSize: 12 }}>{sqs.length} questions</span></div>
          <AnonymityPromise threshold={threshold} named={!s.anonymous} />
          <ol style={{ margin: "14px 0 0", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 10 }}>
            {sqs.map((sq) => {
              const q = qmap.get(sq.questionId);
              if (!q) return null;
              return (
                <li key={sq.id}>
                  <div style={{ fontWeight: 550 }}>{questionText(q, "en", org.name)}</div>
                  {q.text.hi && <div className="muted" lang="hi" style={{ fontSize: 13 }}>{questionText(q, "hi", org.name)}</div>}
                  <div className="row" style={{ gap: 6, marginTop: 4 }}><span className="badge">{THEME_LABEL[q.theme]}</span><span className="badge">{q.kind}</span></div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </>
  );
}
