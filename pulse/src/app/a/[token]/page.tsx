import { resolveToken } from "@/lib/surveys";
import { questionText, SCALE5_LABELS } from "@/lib/library";
import { effectiveThreshold } from "@/lib/anonymity";
import { AnswerFlow, type FlowQuestion } from "./AnswerFlow";
import { AnonymityPromise, ByHvt, Wordmark } from "@/components/ui";
import { IconLock } from "@/components/icons";
import "../answer.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quick survey", robots: { index: false } };

export default async function AnswerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await resolveToken(token);

  if (link.state !== "ok") {
    const msg =
      link.state === "used"
        ? { t: "You've already answered. Thank you.", d: "Each link works once, so nobody can answer twice or on someone else's behalf." }
        : link.state === "closed"
          ? { t: "This survey has closed.", d: "Thanks for stopping by. The next one will come to your inbox." }
          : { t: "This link isn't valid.", d: "It may be mistyped or expired. Use the latest link from your email or from Atlas." };
    return (
      <div className="ans">
        <div className="ans-top"><Wordmark size={15} />{"org" in link && <span className="ans-org">{link.org.name}</span>}</div>
        <div className="ans-card ans-center">
          <h1 className="ans-q">{msg.t}</h1>
          <p className="ans-sub">{msg.d}</p>
        </div>
        <ByHvt />
      </div>
    );
  }

  const { org, survey, questions } = link;
  const threshold = effectiveThreshold(org);
  const hasHindi = org.languages.includes("hi") && questions.every((q) => q.text.hi || q.kind === "text");
  const flow: FlowQuestion[] = questions.map((q) => ({
    id: q.id,
    kind: q.kind,
    theme: q.theme,
    text: { en: questionText(q, "en", org.name), hi: q.text.hi ? questionText(q, "hi", org.name) : questionText(q, "en", org.name) },
    options: (q.options ?? []).map((o) => ({ value: o.en, en: o.en, hi: o.hi ?? o.en })),
  }));

  return (
    <div className="ans">
      <div className="ans-top">
        <span className="row" style={{ gap: 10 }}><Wordmark size={15} /><span className="ans-org">{org.name}</span></span>
        {survey.anonymous && <span className="ans-anon"><IconLock />Anonymous</span>}
      </div>
      <AnswerFlow
        token={token}
        title={survey.title}
        company={org.name}
        firstName={link.firstName}
        anonymous={survey.anonymous}
        threshold={threshold}
        questions={flow}
        hasHindi={hasHindi}
        scaleLabels={SCALE5_LABELS.map((l) => ({ en: l.en, hi: l.hi ?? l.en }))}
        promise={{ en: <AnonymityPromise threshold={threshold} named={!survey.anonymous} />, hi: <AnonymityPromise threshold={threshold} lang="hi" named={!survey.anonymous} /> }}
      />
      <ByHvt />
    </div>
  );
}
