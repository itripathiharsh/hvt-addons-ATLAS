import type { CSSProperties } from "react";
import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { THEME_LABEL, questionText } from "@/lib/library";
import { THEMES } from "@/lib/db/types";
import { PageHead } from "@/components/ui";
import { addQuestionAction } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Question library" };

const KIND = { scale5: "1–5 agree", nps: "0–10", single: "Single choice", multi: "Multi choice", text: "Free text" } as const;

export default async function Questions() {
  const { org } = await requireSession(["owner", "admin"]);
  const qs = (await getStore().all("questions")).filter((q) => q.orgId === null || q.orgId === org.id);
  const themes = THEMES.filter((t) => qs.some((q) => q.theme === t));
  return (
    <>
      <PageHead title="Question library" sub={`${qs.filter((q) => q.isLibrary).length} ready-made questions in ${themes.length} themes, plus your own. Text is stored per language; ${qs.filter((q) => q.text.hi).length} have Hindi.`} />
      <div className="grid side-grid">
        <div className="stack">
          {themes.map((t, ti) => (
            <div key={t} className="card rise" style={{ ["--i" as string]: ti } as CSSProperties}>
              <div className="card-head"><h3>{THEME_LABEL[t]}</h3><span className="muted" style={{ fontSize: 12 }}>{qs.filter((q) => q.theme === t).length}</span></div>
              <div className="stack" style={{ gap: 8 }}>
                {qs.filter((q) => q.theme === t).map((q) => (
                  <div key={q.id} className="row between" style={{ alignItems: "flex-start", padding: "8px 0", borderTop: "1px solid var(--hairline)" }}>
                    <div>
                      <div>{questionText(q, "en", org.name)}</div>
                      {q.text.hi && <div className="muted" lang="hi" style={{ fontSize: 13 }}>{questionText(q, "hi", org.name)}</div>}
                      {q.options && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{q.options.map((o) => o.en).join(" · ")}</div>}
                    </div>
                    <div className="row" style={{ gap: 6, flex: "none" }}>
                      {!q.isLibrary && <span className="badge badge-warn">Yours</span>}
                      <span className="badge">{KIND[q.kind]}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <form action={addQuestionAction} className="card stack rise">
          <h3>Add your own question</h3>
          <div className="field"><label className="label" htmlFor="en">Question (English)</label><textarea className="textarea" id="en" name="en" required placeholder="How was the Diwali party?" style={{ minHeight: 70 }} /></div>
          <div className="field"><label className="label" htmlFor="hi">Hindi (optional)</label><textarea className="textarea" id="hi" name="hi" lang="hi" style={{ minHeight: 60 }} /></div>
          <div className="grid g-2" style={{ gap: 10 }}>
            <div className="field"><label className="label" htmlFor="theme">Theme</label><select className="select" id="theme" name="theme">{THEMES.map((t) => (<option key={t} value={t}>{THEME_LABEL[t]}</option>))}</select></div>
            <div className="field"><label className="label" htmlFor="kind">Type</label><select className="select" id="kind" name="kind">{Object.entries(KIND).map(([k, l]) => (<option key={k} value={k}>{l}</option>))}</select></div>
          </div>
          <div className="field"><label className="label" htmlFor="options">Options (for choice questions)</label><textarea className="textarea" id="options" name="options" placeholder={"One per line"} style={{ minHeight: 60 }} /></div>
          <button className="btn btn-primary">Add question</button>
        </form>
      </div>
    </>
  );
}
