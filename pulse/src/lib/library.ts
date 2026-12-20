import type { LocalText, Question, QuestionKind, Theme } from "./db/types";

/** Shown under every 1–5 question. */
export const SCALE5_LABELS: LocalText[] = [
  { en: "Strongly disagree", hi: "पूरी तरह असहमत" },
  { en: "Disagree", hi: "असहमत" },
  { en: "Neutral", hi: "न सहमत, न असहमत" },
  { en: "Agree", hi: "सहमत" },
  { en: "Strongly agree", hi: "पूरी तरह सहमत" },
];

export const THEME_LABEL: Record<Theme, string> = {
  enps: "eNPS",
  workload: "Workload",
  manager: "Manager",
  growth: "Growth",
  recognition: "Recognition",
  pay: "Pay & benefits",
  belonging: "Belonging",
  tools: "Tools",
  wellbeing: "Wellbeing",
  leadership: "Leadership",
  hybrid: "Hybrid work",
  onboarding: "Onboarding",
  exit: "Exit",
  general: "General",
};

/** Themes that roll up into 0–100 scores on the dashboard and heatmap. */
export const SCORED_THEMES: Theme[] = [
  "workload",
  "manager",
  "growth",
  "recognition",
  "pay",
  "belonging",
  "tools",
  "wellbeing",
  "leadership",
  "hybrid",
];

type Def = [id: string, theme: Theme, kind: QuestionKind, en: string, hi?: string, options?: LocalText[]];

const opt = (...xs: (string | [string, string])[]): LocalText[] =>
  xs.map((x) => (Array.isArray(x) ? { en: x[0], hi: x[1] } : { en: x }));

/** {company} is replaced with the organisation's name when shown. */
const DEFS: Def[] = [
  // eNPS
  ["lib-enps", "enps", "nps", "On a scale of 0–10, how likely are you to recommend {company} as a place to work?", "0 से 10 के पैमाने पर, आप {company} को काम करने की जगह के रूप में किसी को सुझाने की कितनी संभावना रखते हैं?"],
  ["lib-enps-why", "enps", "text", "What's the main reason for your score?", "आपके स्कोर की मुख्य वजह क्या है?"],

  // Workload
  ["lib-workload-1", "workload", "scale5", "My workload is manageable most weeks.", "ज़्यादातर हफ़्तों में मेरे काम का बोझ संभालने लायक होता है।"],
  ["lib-workload-2", "workload", "scale5", "Deadlines on my team are realistic."],
  ["lib-workload-3", "workload", "scale5", "I rarely need to work late nights or weekends to keep up."],
  ["lib-workload-4", "workload", "scale5", "Work is shared fairly across my team."],
  ["lib-workload-5", "workload", "text", "What would make your workload more manageable?"],

  // Manager
  ["lib-manager-1", "manager", "scale5", "My manager gives me useful feedback.", "मेरे मैनेजर मुझे काम का उपयोगी फ़ीडबैक देते हैं।"],
  ["lib-manager-2", "manager", "scale5", "My manager cares about me as a person."],
  ["lib-manager-3", "manager", "scale5", "I can raise a problem with my manager without worrying about it."],
  ["lib-manager-4", "manager", "scale5", "My manager makes priorities clear."],
  ["lib-manager-5", "manager", "scale5", "I have a regular one-to-one with my manager."],
  ["lib-manager-6", "manager", "text", "What's one thing your manager could do differently?"],

  // Growth
  ["lib-growth-1", "growth", "scale5", "I can see a path to grow here.", "मुझे यहाँ आगे बढ़ने का रास्ता दिखता है।"],
  ["lib-growth-2", "growth", "scale5", "I'm learning new skills in my role."],
  ["lib-growth-3", "growth", "scale5", "Promotions here are fair and clearly explained."],
  ["lib-growth-4", "growth", "scale5", "I have had a useful conversation about my career in the last 6 months."],
  ["lib-growth-5", "growth", "single", "Which would help your growth most?", undefined, opt("A mentor", "Training budget", "Bigger projects", "Clearer promotion criteria", "Moving teams")],

  // Recognition
  ["lib-recognition-1", "recognition", "scale5", "I get recognised when I do good work.", "अच्छा काम करने पर मुझे सराहना मिलती है।"],
  ["lib-recognition-2", "recognition", "scale5", "The people who do the work get the credit."],
  ["lib-recognition-3", "recognition", "scale5", "I feel my contribution matters to the company."],
  ["lib-recognition-4", "recognition", "text", "Who or what deserves a shout-out this month? (No names needed.)"],

  // Pay & benefits
  ["lib-pay-1", "pay", "scale5", "My salary is credited on time every month.", "मेरी सैलरी हर महीने समय पर खाते में आती है।"],
  ["lib-pay-2", "pay", "scale5", "I think I'm paid fairly for my role."],
  ["lib-pay-3", "pay", "scale5", "I understand how my pay and increments are decided."],
  ["lib-pay-4", "pay", "scale5", "Our health insurance covers what my family needs."],
  ["lib-pay-5", "pay", "multi", "Which benefits matter most to you?", undefined, opt("Health cover for parents", "Meal allowance", "Learning budget", "Fuel / travel allowance", "Extra leave", "Childcare support")],

  // Belonging
  ["lib-belonging-1", "belonging", "scale5", "I feel I belong on my team.", "मुझे लगता है कि मैं अपनी टीम का हिस्सा हूँ।"],
  ["lib-belonging-2", "belonging", "scale5", "People here are treated with respect, whatever their background."],
  ["lib-belonging-3", "belonging", "scale5", "I can be myself at work."],
  ["lib-belonging-4", "belonging", "scale5", "Festivals and celebrations here include everyone."],
  ["lib-belonging-5", "belonging", "scale5", "I have a friend at work I can count on."],
  ["lib-belonging-6", "belonging", "scale5", "I can speak in the language I'm comfortable in without being judged."],

  // Tools
  ["lib-tools-1", "tools", "scale5", "I have the tools and equipment I need to do my job well.", "मेरे पास अपना काम अच्छे से करने के लिए ज़रूरी टूल और उपकरण हैं।"],
  ["lib-tools-2", "tools", "scale5", "Our internal processes help more than they get in the way."],
  ["lib-tools-3", "tools", "scale5", "The office internet and power backup are reliable."],
  ["lib-tools-4", "tools", "text", "Which tool or process slows you down the most?"],

  // Wellbeing
  ["lib-wellbeing-1", "wellbeing", "scale5", "I can switch off from work after hours.", "काम के घंटों के बाद मैं काम से अलग हो पाता/पाती हूँ।"],
  ["lib-wellbeing-2", "wellbeing", "scale5", "My daily commute is manageable."],
  ["lib-wellbeing-3", "wellbeing", "scale5", "I can take leave for festivals and family occasions without guilt."],
  ["lib-wellbeing-4", "wellbeing", "scale5", "My team is flexible when I have family needs (a parent's hospital visit, school events)."],
  ["lib-wellbeing-5", "wellbeing", "scale5", "My stress at work is at a level I can handle."],
  ["lib-wellbeing-6", "wellbeing", "scale5", "I feel safe travelling to and from work, including late shifts."],

  // Leadership
  ["lib-leadership-1", "leadership", "scale5", "I trust the leadership team to make good decisions.", "मुझे भरोसा है कि लीडरशिप टीम सही फ़ैसले लेती है।"],
  ["lib-leadership-2", "leadership", "scale5", "Leadership explains the reasons behind big decisions."],
  ["lib-leadership-3", "leadership", "scale5", "I know what the company's priorities are this quarter."],
  ["lib-leadership-4", "leadership", "scale5", "I believe the company has a strong future."],
  ["lib-leadership-5", "leadership", "text", "What would you ask the leadership team if you could ask anything?"],

  // Hybrid work
  ["lib-hybrid-1", "hybrid", "scale5", "Our office days are worth the commute.", "ऑफ़िस वाले दिन आने-जाने की मेहनत के लायक होते हैं।"],
  ["lib-hybrid-2", "hybrid", "scale5", "Remote colleagues are included as much as people in the office."],
  ["lib-hybrid-3", "hybrid", "scale5", "I have a good setup for working from home."],
  ["lib-hybrid-4", "hybrid", "single", "How many office days a week would suit you best?", undefined, opt("0", "1", "2", "3", "4", "5")],

  // Onboarding
  ["lib-onboarding-1", "onboarding", "scale5", "I have what I need to do my job (laptop, access, logins).", "मेरे पास काम करने के लिए ज़रूरी सब कुछ है (लैपटॉप, एक्सेस, लॉगिन)।"],
  ["lib-onboarding-2", "onboarding", "scale5", "I know what's expected of me in my first 90 days."],
  ["lib-onboarding-3", "onboarding", "scale5", "My team has made me feel welcome."],
  ["lib-onboarding-4", "onboarding", "scale5", "The job is what I was told it would be when I was hired."],
  ["lib-onboarding-5", "onboarding", "text", "What's one thing that would have made your first weeks easier?"],

  // Exit
  ["lib-exit-1", "exit", "single", "What's the main reason you're leaving?", "आपके नौकरी छोड़ने की मुख्य वजह क्या है?", opt(["Better pay elsewhere", "कहीं और बेहतर सैलरी"], ["Career growth", "करियर में आगे बढ़ना"], ["My manager", "मेरे मैनेजर"], ["Workload or stress", "काम का बोझ या तनाव"], ["Relocation or family", "शहर बदलना या परिवार"], ["Commute", "आने-जाने में दिक्कत"], ["Further studies", "आगे की पढ़ाई"], ["Something else", "कुछ और"])],
  ["lib-exit-2", "exit", "multi", "What would have kept you here?", undefined, opt("A raise", "A promotion or new role", "A different manager", "More flexibility", "Less workload", "Nothing, it was the right time")],
  ["lib-exit-3", "exit", "nps", "How likely are you to recommend {company} as a place to work, now that you're leaving?"],
  ["lib-exit-4", "exit", "single", "Would you consider coming back one day?", undefined, opt("Yes", "Maybe", "No")],
  ["lib-exit-5", "exit", "scale5", "My offboarding (handover, F&F settlement, relieving letter) has been smooth."],
  ["lib-exit-6", "exit", "text", "Anything you'd like the company to hear before you go?"],

  // General
  ["lib-general-1", "general", "text", "What's one thing we should change?", "कोई एक चीज़ जो हमें बदलनी चाहिए?"],
  ["lib-general-2", "general", "text", "What's one thing we should keep doing?"],
];

export const LIBRARY: Question[] = DEFS.map(([id, theme, kind, en, hi, options]) => ({
  id,
  orgId: null,
  theme,
  kind,
  text: hi ? { en, hi } : { en },
  options: options ?? null,
  isLibrary: true,
}));

/** The default pulse: eNPS + 5 themes + one open question. About 60 seconds. */
export const DEFAULT_PULSE_SET = [
  "lib-enps",
  "lib-enps-why",
  "lib-workload-1",
  "lib-manager-1",
  "lib-growth-1",
  "lib-recognition-1",
  "lib-wellbeing-1",
  "lib-general-1",
];

export const ONBOARDING_SET = ["lib-onboarding-1", "lib-onboarding-2", "lib-onboarding-3", "lib-onboarding-4", "lib-onboarding-5"];
export const EXIT_SET = ["lib-exit-1", "lib-exit-2", "lib-exit-3", "lib-exit-4", "lib-exit-5", "lib-exit-6"];

export function questionText(q: Pick<Question, "text">, lang: "en" | "hi", company: string): string {
  const t = (lang === "hi" && q.text.hi) || q.text.en;
  return t.replaceAll("{company}", company);
}
