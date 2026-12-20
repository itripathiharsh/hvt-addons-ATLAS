import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { DEFAULT_PULSE_SET, THEME_LABEL, questionText } from "@/lib/library";
import { addDays, istDay } from "@/lib/util";
import { PageHead } from "@/components/ui";
import { Builder } from "./Builder";

export const dynamic = "force-dynamic";
export const metadata = { title: "New survey" };

export default async function NewSurvey({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { org } = await requireSession(["owner", "admin"]);
  const sp = await searchParams;
  const store = getStore();
  const questions = (await store.all("questions")).filter((q) => q.orgId === null || q.orgId === org.id);
  const departments = [...new Set((await store.all("people", { orgId: org.id, active: true })).map((p) => p.department))].sort();
  return (
    <>
      <PageHead title="New survey" sub="Pick 3–5 questions for a pulse, or more for a one-off. Every survey shows the anonymity promise before the first question." />
      {sp.error && <div className="notice notice-warn" style={{ marginBottom: 14 }}>Pick at least one question.</div>}
      <Builder
        defaultSet={DEFAULT_PULSE_SET}
        departments={departments}
        today={istDay()}
        tomorrow={addDays(istDay(), 1)}
        questions={questions.map((q) => ({ id: q.id, theme: q.theme, themeLabel: THEME_LABEL[q.theme], kind: q.kind, text: questionText(q, "en", org.name), hindi: !!q.text.hi, custom: !q.isLibrary }))}
      />
    </>
  );
}
