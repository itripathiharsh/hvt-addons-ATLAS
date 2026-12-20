/**
 * Demo seed: a fictional 40-person company ("Neemtree Labs", not a real customer) with 4 departments,
 * 6 closed monthly pulses of generated answers and one open pulse that is part-answered.
 * "Finance & People" has 5 people and never reaches 5 responses, so it is always greyed out.
 */
import type {
  ActionItem,
  AnswerRow,
  DB,
  Membership,
  Organisation,
  OutboxMessage,
  Participation,
  Person,
  Question,
  ResponseRow,
  Survey,
  SurveyQuestion,
} from "./db/types";
import { EMPTY_DB } from "./db/local";
import { DEFAULT_PULSE_SET, EXIT_SET, LIBRARY, ONBOARDING_SET } from "./library";
import { managerKey, tenureBand } from "./anonymity";
import { addDays, addMonths, istDay, mulberry32, newToken, periodOf, sha256 } from "./util";

export const DEMO_ORG_ID = "org-neemtree";
export const DEMO_COMPANY = "Neemtree Labs";

export const DEMO_MEMBERS = {
  admin: "mem-admin",
  leadership: "mem-leadership",
  manager: "mem-manager",
  employee: "mem-employee",
} as const;

type Dept = "Engineering" | "Sales" | "Operations" | "Finance & People";
export const DEPARTMENTS: Dept[] = ["Engineering", "Sales", "Operations", "Finance & People"];
export const LOCATIONS = ["Bengaluru", "Pune", "Gurugram"];

// [name, dept, location, managerIndex|null, joinedOn]
const ROSTER: [string, Dept, string, number | null, string][] = [
  // Engineering (15)
  ["Rohan Iyer", "Engineering", "Bengaluru", null, "2019-08-12"], // 0 eng manager
  ["Sneha Kulkarni", "Engineering", "Bengaluru", 0, "2022-03-07"], // 1 demo employee
  ["Arjun Nair", "Engineering", "Bengaluru", 0, "2021-06-21"],
  ["Meera Pillai", "Engineering", "Bengaluru", 0, "2023-01-16"],
  ["Kabir Sethi", "Engineering", "Bengaluru", 0, "2024-02-05"],
  ["Divya Raman", "Engineering", "Bengaluru", 0, "2020-11-02"],
  ["Farhan Qureshi", "Engineering", "Bengaluru", 0, "2025-09-15"],
  ["Ishita Bose", "Engineering", "Bengaluru", 0, "2026-08-03"],
  ["Tanvi Deshpande", "Engineering", "Pune", null, "2020-04-13"], // 8 eng lead pune
  ["Nikhil Joshi", "Engineering", "Pune", 8, "2022-10-10"],
  ["Pooja Gokhale", "Engineering", "Pune", 8, "2023-07-24"],
  ["Siddharth Rao", "Engineering", "Pune", 8, "2025-01-20"],
  ["Ananya Menon", "Engineering", "Pune", 8, "2026-06-01"],
  ["Varun Hegde", "Engineering", "Bengaluru", 8, "2021-12-06"],
  ["Lakshmi Srinivasan", "Engineering", "Bengaluru", 8, "2024-09-09"],
  // Sales (11)
  ["Karan Malhotra", "Sales", "Gurugram", null, "2020-02-17"], // 15 sales head
  ["Riya Kapoor", "Sales", "Gurugram", 15, "2022-05-02"],
  ["Aditya Chauhan", "Sales", "Gurugram", 15, "2023-04-10"],
  ["Neha Arora", "Sales", "Gurugram", 15, "2024-07-15"],
  ["Mohit Bansal", "Sales", "Gurugram", 15, "2025-03-03"],
  ["Simran Gill", "Sales", "Gurugram", 15, "2026-10-12"],
  ["Rahul Shetty", "Sales", "Bengaluru", 15, "2021-09-13"],
  ["Shreya Reddy", "Sales", "Bengaluru", 15, "2023-11-20"],
  ["Vivek Kumar", "Sales", "Bengaluru", 15, "2022-08-01"],
  ["Aisha Khan", "Sales", "Bengaluru", 15, "2024-12-02"],
  ["Gaurav Tiwari", "Sales", "Bengaluru", 15, "2025-06-16"],
  // Operations (9)
  ["Priya Patil", "Operations", "Pune", null, "2019-11-18"], // 26 ops head
  ["Omkar Jadhav", "Operations", "Pune", 26, "2021-02-08"],
  ["Sakshi More", "Operations", "Pune", 26, "2022-12-12"],
  ["Harsh Vora", "Operations", "Pune", 26, "2024-04-22"],
  ["Rutuja Pawar", "Operations", "Pune", 26, "2025-08-04"],
  ["Amit Shinde", "Operations", "Pune", 26, "2023-03-27"],
  ["Deepa Krishnan", "Operations", "Bengaluru", 26, "2020-07-06"],
  ["Suresh Gowda", "Operations", "Bengaluru", 26, "2022-01-24"],
  ["Nandini Murthy", "Operations", "Bengaluru", 26, "2026-02-09"],
  // Finance & People (5)
  ["Ananya Rao", "Finance & People", "Bengaluru", null, "2020-01-06"], // 35 HR admin
  ["Manish Agarwal", "Finance & People", "Bengaluru", 35, "2021-05-17"],
  ["Kavya Shenoy", "Finance & People", "Bengaluru", 35, "2023-09-04"],
  ["Rakesh Jain", "Finance & People", "Bengaluru", 35, "2024-10-14"],
  ["Fatima Sheikh", "Finance & People", "Bengaluru", 35, "2025-11-03"],
];

// People who have left (inactive) — they got the exit survey.
const LEAVERS: [string, Dept, string, number | null, string, string][] = [
  ["Yash Thakur", "Engineering", "Bengaluru", 0, "2022-04-04", "-70"],
  ["Pallavi Saxena", "Sales", "Gurugram", 15, "2023-02-13", "-45"],
  ["Imran Siddiqui", "Operations", "Pune", 26, "2021-10-25", "-20"],
];

const emailOf = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@neemtree.example`;

// Baseline 1–5 means per department per theme, and how they move over the 7 periods (index 0 = oldest).
const DEPT_BASE: Record<Dept, Record<string, number>> = {
  Engineering: { workload: 3.0, manager: 3.9, growth: 3.6, recognition: 3.5, wellbeing: 3.1, belonging: 3.9, tools: 3.8, pay: 3.5, leadership: 3.5, hybrid: 3.7 },
  Sales: { workload: 3.2, manager: 3.5, growth: 3.4, recognition: 3.9, wellbeing: 3.3, belonging: 3.7, tools: 3.2, pay: 3.3, leadership: 3.6, hybrid: 3.2 },
  Operations: { workload: 3.5, manager: 3.6, growth: 3.0, recognition: 3.2, wellbeing: 3.5, belonging: 3.6, tools: 2.9, pay: 3.0, leadership: 3.3, hybrid: 3.0 },
  "Finance & People": { workload: 3.3, manager: 3.8, growth: 3.3, recognition: 3.4, wellbeing: 3.6, belonging: 4.0, tools: 3.5, pay: 3.6, leadership: 3.7, hybrid: 3.6 },
};
// Company-wide improvement per period, and Engineering workload/wellbeing dipping in the latest month.
const TREND = [0, 0.05, 0.12, 0.15, 0.22, 0.3, 0.34];

const EXTRA_ROTATION: string[][] = [
  ["lib-belonging-1", "lib-pay-1"],
  ["lib-tools-1", "lib-leadership-1"],
  ["lib-hybrid-1", "lib-belonging-1"],
  ["lib-pay-1", "lib-tools-1"],
  ["lib-leadership-1", "lib-hybrid-1"],
  ["lib-belonging-1", "lib-tools-1"],
  ["lib-pay-1", "lib-leadership-1"],
];

const COMMENTS: Record<string, { pos: string[]; neg: string[] }> = {
  enps: {
    pos: [
      "Good people and I'm learning a lot.",
      "My manager actually listens. That's rare.",
      "Flexible hours made a big difference when my mother was unwell.",
      "Interesting work and nobody shouts in meetings.",
      "Salary always comes on time and HR replies the same day.",
    ],
    neg: [
      "Too many priorities change every week.",
      "Pay is behind the market for my role.",
      "The Pune office feels like an afterthought.",
      "Growth path isn't clear after two years here.",
      "Weekend calls with clients are becoming normal.",
    ],
  },
  general: {
    pos: [
      "Keep the Friday demo sessions, they're the best part of the week.",
      "The Diwali celebration this year was lovely, thank you.",
      "Keep sharing the monthly numbers with everyone.",
    ],
    neg: [
      "Please fix the Wi-Fi on the Pune second floor.",
      "Fewer status meetings, more time to do the work.",
      "The cab policy for late shifts needs another look.",
      "Clearer promotion criteria would help a lot.",
      "Travel reimbursements take more than a month to come through.",
      "Release weeks are too intense. We need a better plan for on-call.",
      "Office AC on the Bengaluru 3rd floor is too cold.",
    ],
  },
  onboarding: {
    pos: ["My buddy was very helpful in week one.", "Laptop and logins were ready on day one."],
    neg: ["Took a week to get access to the tools I needed.", "Would have liked a clearer 30-60-90 plan."],
  },
  exit: {
    pos: ["Thank you for the learning. I'd come back."],
    neg: ["Better offer elsewhere, but the team was great.", "Commute from Wakad became too much."],
  },
};

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

export function buildSeed(today = istDay()): DB {
  const rnd = mulberry32(20261216);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const noise = () => (rnd() + rnd() + rnd() - 1.5) * 1.1; // ~normal-ish, sd ~0.55
  const db = EMPTY_DB();

  const org: Organisation = {
    id: DEMO_ORG_ID,
    name: DEMO_COMPANY,
    threshold: 5,
    protectBySubtraction: true,
    languages: ["en", "hi"],
    reminderDays: [2, 4],
    retentionYears: 3,
    createdAt: `${addMonths(periodOf(today), -15)}-01T09:00:00.000Z`,
  };
  db.organisations.push(org);
  db.questions.push(...structuredClone(LIBRARY));
  const qById = new Map<string, Question>(LIBRARY.map((q) => [q.id, q]));

  // People
  const people: Person[] = ROSTER.map(([name, department, location, , joinedOn], i) => ({
    id: `per-${String(i + 1).padStart(2, "0")}`,
    orgId: org.id,
    externalRef: `atlas-${1000 + i}`,
    email: emailOf(name),
    name,
    department,
    location,
    managerPersonId: null,
    joinedOn,
    active: true,
    lastWorkingDate: null,
  }));
  ROSTER.forEach(([, , , mgr], i) => {
    if (mgr !== null) people[i].managerPersonId = people[mgr].id;
  });
  const leavers: Person[] = LEAVERS.map(([name, department, location, mgr, joinedOn, lwd], i) => ({
    id: `per-x${i + 1}`,
    orgId: org.id,
    externalRef: `atlas-${2000 + i}`,
    email: emailOf(name),
    name,
    department,
    location,
    managerPersonId: mgr !== null ? people[mgr].id : null,
    joinedOn,
    active: false,
    lastWorkingDate: addDays(today, Number(lwd)),
  }));
  db.people.push(...people, ...leavers);

  const members: Membership[] = [
    { id: DEMO_MEMBERS.admin, orgId: org.id, role: "admin", name: "Ananya Rao", email: people[35].email, title: "Head of People", personId: people[35].id },
    { id: DEMO_MEMBERS.leadership, orgId: org.id, role: "leadership", name: "Vikram Mehta", email: "vikram.mehta@neemtree.example", title: "Co-founder & CEO", personId: null },
    { id: DEMO_MEMBERS.manager, orgId: org.id, role: "manager", name: "Rohan Iyer", email: people[0].email, title: "Engineering Manager", personId: people[0].id },
    { id: DEMO_MEMBERS.employee, orgId: org.id, role: "employee", name: "Sneha Kulkarni", email: people[1].email, title: "Software Engineer", personId: people[1].id },
  ];
  db.memberships.push(...members);

  const mood = new Map(people.map((p) => [p.id, noise() * 0.6]));
  const deptOf = (p: Person) => p.department as Dept;

  function addSurvey(s: Omit<Survey, "orgId" | "createdAt" | "nextSurveyId" | "createdBy">, questionIds: string[]) {
    const survey: Survey = { ...s, orgId: org.id, createdAt: `${s.opensAt}T04:30:00.000Z`, createdBy: DEMO_MEMBERS.admin, nextSurveyId: null };
    db.surveys.push(survey);
    questionIds.forEach((qid, i) => db.survey_questions.push({ id: `sq-${s.id}-${i}`, surveyId: s.id, questionId: qid, position: i } satisfies SurveyQuestion));
    return survey;
  }

  function respond(survey: Survey, qids: string[], p: Person, day: string, periodIdx: number) {
    const response: ResponseRow = {
      id: crypto.randomUUID(),
      surveyId: survey.id,
      submittedOn: day,
      department: p.department,
      location: p.location,
      tenureBand: tenureBand(p.joinedOn, day),
      managerKey: managerKey(p.managerPersonId),
    };
    const answers: AnswerRow[] = [];
    const m = mood.get(p.id) ?? 0;
    const base = DEPT_BASE[deptOf(p)] ?? DEPT_BASE.Engineering;
    const trend = TREND[periodIdx] ?? 0.3;
    let positive = m > 0;
    for (const qid of qids) {
      const q = qById.get(qid)!;
      if (rnd() < 0.04) continue; // skipped
      const a: AnswerRow = { id: crypto.randomUUID(), responseId: response.id, questionId: qid, valueNum: null, valueChoice: null, valueText: null };
      if (q.kind === "scale5") {
        let mean = (base[q.theme] ?? 3.5) + trend + m;
        if (deptOf(p) === "Engineering" && (q.theme === "workload" || q.theme === "wellbeing") && periodIdx >= 5) mean -= 0.55;
        if (q.theme === "onboarding") mean = 3.9 + m;
        if (q.theme === "exit") mean = 3.2 + m;
        a.valueNum = clamp(Math.round(mean + noise()), 1, 5);
      } else if (q.kind === "nps") {
        const v = clamp(Math.round(7.1 + trend * 3.2 + m * 1.6 + noise() * 1.5), 0, 10);
        a.valueNum = q.theme === "exit" ? clamp(v - 2, 0, 10) : v;
        positive = a.valueNum >= 8;
      } else if (q.kind === "single") {
        a.valueChoice = [pick(q.options ?? [{ en: "" }]).en];
      } else if (q.kind === "multi") {
        const opts = q.options ?? [];
        a.valueChoice = opts.filter(() => rnd() < 0.3).map((o) => o.en);
        if (!a.valueChoice.length && opts.length) a.valueChoice = [opts[0].en];
      } else {
        if (rnd() > 0.45) continue;
        const pool = COMMENTS[q.theme] ?? COMMENTS.general;
        a.valueText = pick(positive ? pool.pos : pool.neg);
      }
      answers.push(a);
    }
    db.responses.push(response);
    db.answers.push(...answers);
  }

  function participate(survey: Survey, p: Person, sentAt: string, respondedOn: string | null, reminded: string[] = []): Participation {
    const part: Participation = {
      id: crypto.randomUUID(),
      surveyId: survey.id,
      personId: p.id,
      tokens: [],
      scheduledFor: null,
      sentAt,
      remindedAt: reminded,
      responded: !!respondedOn,
      respondedOn,
    };
    db.participation.push(part);
    return part;
  }

  // ---- Monthly pulses: 6 closed + the current one (open, part-answered) ----
  const current = periodOf(today);
  for (let i = 0; i < 7; i++) {
    const period = addMonths(current, i - 6);
    const isCurrent = i === 6;
    const opensAt = isCurrent ? (addDays(today, -4) < `${period}-01` ? `${period}-01` : addDays(today, -4)) : `${period}-03`;
    const closesAt = addDays(opensAt, 14);
    const qids = [...DEFAULT_PULSE_SET.slice(0, 7), ...EXTRA_ROTATION[i], DEFAULT_PULSE_SET[7]];
    const survey = addSurvey(
      {
        id: `sv-pulse-${period}`,
        kind: "pulse",
        title: `Monthly pulse · ${new Date(`${period}-01`).toLocaleString("en-IN", { month: "long", year: "numeric" })}`,
        anonymous: true,
        schedule: { cadence: "every4weeks", durationDays: 14 },
        opensAt,
        closesAt,
        status: isCurrent ? "open" : "closed",
        period,
        audienceDepartments: [],
      },
      qids,
    );
    if (i > 0) db.surveys[db.surveys.length - 2].nextSurveyId = survey.id;

    const activeThen = people.filter((p) => p.joinedOn <= opensAt);
    const leaversThen = leavers.filter((p) => p.joinedOn <= opensAt && (p.lastWorkingDate ?? "9999") > opensAt);
    let financeCount = 0;
    const rate = isCurrent ? 0.56 : 0.74 + i * 0.02;
    for (const p of [...activeThen, ...leaversThen]) {
      let responds = rnd() < rate;
      if (p.id === people[1].id && isCurrent) responds = false; // the demo employee still has it to answer
      if (p.department === "Finance & People" && responds) {
        financeCount++;
        if (financeCount > (isCurrent ? 2 : 4)) responds = false; // keeps this team under 5
      }
      const span = isCurrent ? Math.max(0, Math.min(3, (new Date(today).getTime() - new Date(opensAt).getTime()) / 86400000)) : 9;
      const day = addDays(opensAt, Math.floor(rnd() * (span + 1)));
      const reminded = [addDays(opensAt, 2), addDays(opensAt, 4)].filter((d) => d <= (isCurrent ? today : closesAt) && (!responds || day > d));
      const part = participate(survey, p, `${opensAt}T04:30:00.000Z`, responds ? day : null, reminded.map((d) => `${d}T04:30:00.000Z`));
      if (responds) respond(survey, qids, p, day, i);
      else if (isCurrent) {
        // Local outbox: the invite this person "received". Only its hash is kept on participation.
        const token = newToken();
        part.tokens.push({ hash: sha256(token), channel: "email", createdAt: `${opensAt}T04:30:00.000Z` });
        db.outbox.push({
          id: crypto.randomUUID(),
          orgId: org.id,
          to: p.email,
          toName: p.name,
          subject: `${DEMO_COMPANY} · 60-second pulse (anonymous)`,
          body: `Hi ${p.name.split(" ")[0]}, this month's pulse is open. It takes about a minute. Your answers are anonymous: results are only shown for groups of 5 or more.`,
          link: `/a/${token}`,
          kind: "invite",
          surveyId: survey.id,
          createdAt: `${opensAt}T04:30:00.000Z`,
        } satisfies OutboxMessage);
      }
    }
  }

  // ---- Rolling onboarding check-ins (day 7 / 30 / 90) ----
  const onb = [7, 30, 90].map((d) =>
    addSurvey(
      {
        id: `sv-onboarding-d${d}`,
        kind: "onboarding",
        title: `Onboarding · day ${d} check-in`,
        anonymous: true,
        schedule: { cadence: "rolling", dayOffset: d, durationDays: 10 },
        opensAt: org.createdAt.slice(0, 10),
        closesAt: null,
        status: "open",
        period: periodOf(org.createdAt),
        audienceDepartments: [],
      },
      ONBOARDING_SET,
    ),
  );
  const joiners = people.filter((p) => p.joinedOn >= addDays(today, -520));
  for (const p of joiners) {
    onb.forEach((s, idx) => {
      const offset = [7, 30, 90][idx];
      const due = addDays(p.joinedOn, offset);
      if (due > today) {
        db.participation.push({ id: crypto.randomUUID(), surveyId: s.id, personId: p.id, tokens: [], scheduledFor: due, sentAt: null, remindedAt: [], responded: false, respondedOn: null });
        return;
      }
      if (due < org.createdAt.slice(0, 10)) return;
      const responds = rnd() < 0.85;
      const day = addDays(due, Math.floor(rnd() * 3));
      participate(s, p, `${due}T04:30:00.000Z`, responds ? day : null);
      if (responds) respond(s, ONBOARDING_SET, p, day, 6);
    });
  }

  // ---- Rolling exit survey ----
  const exit = addSurvey(
    {
      id: "sv-exit",
      kind: "exit",
      title: "Exit survey",
      anonymous: true,
      schedule: { cadence: "rolling", durationDays: 14 },
      opensAt: org.createdAt.slice(0, 10),
      closesAt: null,
      status: "open",
      period: periodOf(org.createdAt),
      audienceDepartments: [],
    },
    EXIT_SET,
  );
  for (const p of leavers) {
    const sent = addDays(p.lastWorkingDate!, -10);
    const day = addDays(sent, 2);
    participate(exit, p, `${sent}T04:30:00.000Z`, day);
    respond(exit, EXIT_SET, p, day, 6);
  }

  // ---- Actions / "You said, we did" ----
  const acts: ActionItem[] = [
    {
      id: "act-1",
      orgId: org.id,
      title: "Fix Wi-Fi on the Pune second floor",
      theme: "tools",
      groupType: "location",
      groupValue: "Pune",
      ownerName: "Priya Patil",
      dueOn: addDays(today, -30),
      status: "done",
      published: true,
      body: "You told us the Pune Wi-Fi dropped every afternoon. We added two access points and a backup line. Calls should hold now. Tell us if they don't.",
      publishedAt: `${addDays(today, -28)}T06:00:00.000Z`,
      createdAt: `${addDays(today, -60)}T06:00:00.000Z`,
    },
    {
      id: "act-2",
      orgId: org.id,
      title: "Publish promotion criteria for every level",
      theme: "growth",
      groupType: "company",
      groupValue: null,
      ownerName: "Ananya Rao",
      dueOn: addDays(today, 20),
      status: "in_progress",
      published: true,
      body: "Many of you said it isn't clear what it takes to move up. We're writing down the criteria for every level and will share them in January town hall.",
      publishedAt: `${addDays(today, -12)}T06:00:00.000Z`,
      createdAt: `${addDays(today, -20)}T06:00:00.000Z`,
    },
    {
      id: "act-3",
      orgId: org.id,
      title: "Rethink on-call during release weeks",
      theme: "workload",
      groupType: "department",
      groupValue: "Engineering",
      ownerName: "Rohan Iyer",
      dueOn: addDays(today, 30),
      status: "open",
      published: false,
      body: "",
      publishedAt: null,
      createdAt: `${addDays(today, -2)}T06:00:00.000Z`,
    },
  ];
  db.actions.push(...acts);

  // Shuffle stored responses and answers so storage order reveals nothing.
  const shuffle = <T,>(xs: T[]) => {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
  };
  shuffle(db.responses);
  shuffle(db.answers);
  db.meta.seededAt = new Date().toISOString();
  return db;
}
