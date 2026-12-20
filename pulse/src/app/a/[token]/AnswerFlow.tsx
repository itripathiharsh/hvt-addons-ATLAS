"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { IconArrowLeft, IconCheck, IconLock } from "@/components/icons";
import { submitAnswersAction } from "@/app/actions";
import type { QuestionKind, Theme } from "@/lib/db/types";

type L = "en" | "hi";
type Text = { en: string; hi: string };

export interface FlowQuestion {
  id: string;
  kind: QuestionKind;
  theme: Theme;
  text: Text;
  options: { value: string; en: string; hi: string }[];
}

type Value = number | string | string[] | null;

const UI: Record<string, Text> = {
  start: { en: "Start · about a minute", hi: "शुरू करें · लगभग एक मिनट" },
  next: { en: "Next", hi: "आगे" },
  skip: { en: "Skip", hi: "छोड़ें" },
  back: { en: "Back", hi: "पीछे" },
  submit: { en: "Send my answers", hi: "जवाब भेजें" },
  sending: { en: "Sending…", hi: "भेज रहे हैं…" },
  of: { en: "of", hi: "/" },
  typeHere: { en: "Type here. No names needed.", hi: "यहाँ लिखें। किसी का नाम लिखने की ज़रूरत नहीं।" },
  textHint: { en: "Comments are shown as written, without your name, and only once {n} or more people have answered. Please don't name anyone.", hi: "लिखी गई बातें आपके नाम के बिना, और {n} या ज़्यादा लोगों के जवाब के बाद ही दिखती हैं। किसी का नाम न लिखें।" },
  promiseLine: { en: "Anonymous · shown only in groups of {n} or more", hi: "गुमनाम · सिर्फ़ {n} या ज़्यादा के समूह में" },
  pickMany: { en: "Pick any that apply.", hi: "जो भी लागू हों, चुनें।" },
  thanks: { en: "Thank you.", hi: "धन्यवाद।" },
  thanksSub: {
    en: "Your answers are in. They'll be combined with everyone else's, and you'll see what changes in “You said, we did”.",
    hi: "आपके जवाब मिल गए। इन्हें बाकी सबके जवाबों के साथ जोड़ा जाएगा, और जो बदलेगा वह “आपने कहा, हमने किया” में दिखेगा।",
  },
  notLikely: { en: "Not at all likely", hi: "बिल्कुल नहीं" },
  veryLikely: { en: "Extremely likely", hi: "बहुत ज़्यादा" },
  hello: { en: "Hi", hi: "नमस्ते" },
  intro: {
    en: "A few quick questions about how work is going. One per screen, skip any you like.",
    hi: "काम कैसा चल रहा है, इस पर कुछ छोटे सवाल। हर स्क्रीन पर एक सवाल, जो चाहें छोड़ दें।",
  },
};

export function AnswerFlow(props: {
  token: string;
  title: string;
  company: string;
  firstName: string;
  anonymous: boolean;
  threshold: number;
  questions: FlowQuestion[];
  hasHindi: boolean;
  scaleLabels: Text[];
  promise: { en: ReactNode; hi: ReactNode };
}) {
  const { questions } = props;
  const [lang, setLang] = useState<L>("en");
  const [step, setStep] = useState(-1); // -1 intro, questions.length = done
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  const [values, setValues] = useState<Record<string, Value>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const t = (k: keyof typeof UI) => UI[k][lang].replace("{n}", String(props.threshold));
  const total = questions.length;
  const q = step >= 0 && step < total ? questions[step] : null;
  const answered = useMemo(() => Object.values(values).filter((v) => v !== null && v !== "" && !(Array.isArray(v) && !v.length)).length, [values]);

  const go = (n: number) => {
    setDir(n < step ? "back" : "fwd");
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const set = (id: string, v: Value, auto = false) => {
    setValues((s) => ({ ...s, [id]: v }));
    if (auto && v !== null && step < total - 1) setTimeout(() => go(step + 1), 320);
  };
  const submit = () => {
    setError(null);
    start(async () => {
      const r = await submitAnswersAction(props.token, values);
      if (r.ok) go(total);
      else setError(r.error === "used" ? "This link has already been used." : r.error === "closed" ? "This survey has closed." : "Something went wrong. Please try again.");
    });
  };

  const langToggle = props.hasHindi && (
    <div className="ans-lang" role="group" aria-label="Language">
      <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button>
      <button type="button" aria-pressed={lang === "hi"} onClick={() => setLang("hi")} lang="hi">हिन्दी</button>
    </div>
  );
  const promiseLine = props.anonymous && (
    <div className="ans-promise-line"><IconLock />{t("promiseLine")}</div>
  );

  if (step >= total)
    return (
      <div className="ans-card ans-center" lang={lang}>
        <div className="ans-done" aria-hidden>
          <svg viewBox="0 0 72 72" fill="none">
            <circle cx="36" cy="36" r="34" strokeWidth="1.5" pathLength={1} strokeDasharray="1" style={{ animation: "draw 700ms var(--ease-out) both" }} />
            <path d="m25 37 7 7 15-16" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" style={{ animation: "draw 400ms 500ms var(--ease-out) both" }} />
          </svg>
        </div>
        <h1 className="ans-q">{t("thanks")}</h1>
        <p className="ans-sub" style={{ maxWidth: 420 }}>{t("thanksSub")}</p>
        <p className="muted tabular" style={{ fontSize: 13 }}>{answered} of {total} answered · this link won&apos;t work again.</p>
        <Link href="/" className="btn btn-ghost">What is Pulse?</Link>
      </div>
    );

  if (step < 0)
    return (
      <div className="ans-card" lang={lang}>
        <div className="ans-step">
          <div className="row between">
            <span className="ans-kicker">{props.title}</span>
            {langToggle}
          </div>
          <h1 className="ans-q">
            {t("hello")}{props.firstName ? ` ${props.firstName}` : ""}. {lang === "hi" ? <>{props.company} जानना चाहता है कि <em>आप कैसे हैं।</em></> : <>{props.company} would like to know <em>how you&apos;re doing.</em></>}
          </h1>
          <p className="ans-sub">{t("intro")}</p>
          {props.promise[lang]}
          <ul className="ans-facts">
            {(lang === "hi"
              ? ["आपके जवाब आपके नाम या ईमेल के साथ नहीं रखे जाते।", "हम सिर्फ़ तारीख रखते हैं, समय नहीं।", "यह लिंक एक ही बार काम करता है।"]
              : ["Your answers are stored without your name or email.", "We keep the day you answered, not the time.", "This link works once."]
            ).map((f) => (
              <li key={f}><IconCheck />{f}</li>
            ))}
          </ul>
        </div>
        <div className="ans-nav">
          <button className="btn btn-primary" onClick={() => go(0)} autoFocus>{t("start")}</button>
        </div>
      </div>
    );

  const v = values[q!.id] ?? null;
  const isLast = step === total - 1;
  const empty = v === null || v === "" || (Array.isArray(v) && !v.length);
  return (
    <div className="ans-card" lang={lang}>
      <div className="ans-progress" aria-hidden>
        {questions.map((x, k) => <i key={x.id} className={k <= step ? "on" : undefined} />)}
      </div>
      <div className="ans-meta">
        <span>{step + 1} {t("of")} {total}</span>
        {langToggle}
      </div>
      <div key={`${q!.id}-${lang}`} className={`ans-step ${dir === "back" ? "back" : ""}`}>
        <h1 className="ans-q" id={`q-${q!.id}`}>{q!.text[lang]}</h1>

        {q!.kind === "scale5" && (
          <>
            <div className="ans-scale" role="radiogroup" aria-labelledby={`q-${q!.id}`}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={v === n} className="ans-opt" aria-pressed={v === n} aria-label={`${n}: ${props.scaleLabels[n - 1][lang]}`} onClick={() => set(q!.id, v === n ? null : n, true)}>
                  {n}
                </button>
              ))}
            </div>
            <div className="ans-ends"><span>{props.scaleLabels[0][lang]}</span><span>{props.scaleLabels[4][lang]}</span></div>
            <div className="ans-picked" aria-live="polite">{typeof v === "number" ? props.scaleLabels[v - 1][lang] : ""}</div>
          </>
        )}

        {q!.kind === "nps" && (
          <>
            <div className="ans-nps" role="radiogroup" aria-labelledby={`q-${q!.id}`}>
              {Array.from({ length: 11 }, (_, n) => (
                <button key={n} type="button" role="radio" aria-checked={v === n} className="ans-opt" aria-pressed={v === n} aria-label={String(n)} onClick={() => set(q!.id, v === n ? null : n, true)}>
                  {n}
                </button>
              ))}
            </div>
            <div className="ans-ends"><span>0 · {t("notLikely")}</span><span>10 · {t("veryLikely")}</span></div>
          </>
        )}

        {(q!.kind === "single" || q!.kind === "multi") && (
          <div className="stack" style={{ gap: 8 }} role={q!.kind === "single" ? "radiogroup" : "group"} aria-labelledby={`q-${q!.id}`}>
            {q!.kind === "multi" && <p className="muted">{t("pickMany")}</p>}
            {q!.options.map((o) => {
              const on = q!.kind === "single" ? v === o.value : Array.isArray(v) && v.includes(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  className="ans-opt ans-choice"
                  aria-pressed={on}
                  onClick={() => {
                    if (q!.kind === "single") set(q!.id, on ? null : o.value, true);
                    else {
                      const cur = Array.isArray(v) ? v : [];
                      set(q!.id, on ? cur.filter((x) => x !== o.value) : [...cur, o.value]);
                    }
                  }}
                >
                  <span className="tick">{on ? "✓" : ""}</span>
                  {o[lang]}
                </button>
              );
            })}
          </div>
        )}

        {q!.kind === "text" && (
          <>
            <textarea
              className="textarea ans-text"
              aria-labelledby={`q-${q!.id}`}
              placeholder={t("typeHere")}
              maxLength={2000}
              value={typeof v === "string" ? v : ""}
              onChange={(e) => set(q!.id, e.target.value)}
            />
            <p className="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>{t("textHint")}</p>
          </>
        )}
      </div>

      {error && <p className="ans-error" role="alert">{error}</p>}
      <div className="ans-nav">
        <button className="btn btn-back" type="button" onClick={() => go(step - 1)} aria-label={t("back")}><IconArrowLeft /></button>
        {isLast ? (
          <button className="btn btn-primary" type="button" onClick={submit} disabled={pending}>
            {pending ? t("sending") : t("submit")}
          </button>
        ) : (
          <button className={empty ? "btn" : "btn btn-ink"} type="button" onClick={() => go(step + 1)}>
            {empty ? t("skip") : t("next")}
          </button>
        )}
      </div>
      {promiseLine}
    </div>
  );
}
