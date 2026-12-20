// Demo data for local mode. Everything here is fictional: Sahyadri Labs, its people and its applicants.

import crypto from 'node:crypto';
import type {
  Applicant,
  BonusRule,
  Job,
  Membership,
  Organisation,
  PageView,
  Person,
  Referral,
  ReferralLink,
  Role,
  ScreeningQuestion,
  Source,
  TableName,
  Tables,
} from '../types';
import { textToHtml } from '../format';

const DAY = 86_400_000;
const id = () => crypto.randomUUID();

export const DEMO_ORG_SLUG = 'sahyadri-labs';

export const DEMO_USERS: { email: string; name: string; role: Role; department: string; level: string; blurb: string }[] = [
  { email: 'meera.iyer@sahyadrilabs.example', name: 'Meera Iyer', role: 'admin', department: 'People', level: 'Lead', blurb: 'Head of People. Owns the careers site, bonus rules and API keys.' },
  { email: 'rohan.kulkarni@sahyadrilabs.example', name: 'Rohan Kulkarni', role: 'recruiter', department: 'People', level: 'Senior', blurb: 'Recruiter. Manages jobs and works the candidate inbox.' },
  { email: 'vikram.shetty@sahyadrilabs.example', name: 'Vikram Shetty', role: 'hiring_manager', department: 'Engineering', level: 'Lead', blurb: 'Engineering manager. Sees only the roles he is hiring for.' },
  { email: 'ananya.rao@sahyadrilabs.example', name: 'Ananya Rao', role: 'employee', department: 'Engineering', level: 'Senior', blurb: 'Backend engineer. Shares referral links and tracks her referrals.' },
];

const MORE_PEOPLE = [
  { email: 'siddharth.joshi@sahyadrilabs.example', name: 'Siddharth Joshi', department: 'Engineering', level: 'Mid' },
  { email: 'kavya.menon@sahyadrilabs.example', name: 'Kavya Menon', department: 'Design', level: 'Senior' },
  { email: 'imran.sheikh@sahyadrilabs.example', name: 'Imran Sheikh', department: 'Operations', level: 'Mid' },
];

/** A tiny, valid one-page PDF with a line of text, so demo resumes open in the browser. */
export function demoPdf(lines: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const text = lines
    .map((l, i) => `BT /F1 ${i === 0 ? 20 : 11} Tf 56 ${760 - i * (i === 0 ? 0 : 18) - (i > 0 ? 24 : 0)} Td (${esc(l)}) Tj ET`)
    .join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(text)} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, 'latin1'));
}

function referralCode(name: string): string {
  const first = name.split(' ')[0]!.toLowerCase();
  return `${first}-${crypto.randomBytes(2).toString('hex').slice(0, 3)}`;
}

export function buildSeed(now: Date): {
  rows: Partial<{ [K in TableName]: Tables[K][] }>;
  files: { path: string; bytes: Uint8Array }[];
} {
  const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
  const ahead = (days: number) => new Date(now.getTime() + days * DAY).toISOString();
  const day = (iso: string) => iso.slice(0, 10);

  const org: Organisation = {
    id: id(),
    name: 'Sahyadri Labs',
    slug: DEMO_ORG_SLUG,
    logo_url: null,
    brand_color: '#1F7A5C',
    theme: 'light',
    tagline: 'Software that keeps India’s cold chain cold.',
    about:
      'Sahyadri Labs builds route planning and temperature tracking for the trucks, warehouses and pharmacies that move vaccines, dairy and fresh produce across India. We are 140 people across Pune and Bengaluru, and our software watches over 9,000 refrigerated vehicles every night.',
    perks: [
      { title: 'Health cover for your family', body: '₹10 lakh floater for you, your partner, kids and parents.' },
      { title: 'Learning budget', body: '₹50,000 a year for courses, books and conferences.' },
      { title: 'Hybrid by default', body: 'Three days in the studio, two wherever you work best.' },
      { title: 'Field days', body: 'Ride along with a cold-chain driver once a quarter. It changes how you build.' },
    ],
    locations: ['Pune', 'Bengaluru'],
    life_at:
      'Our Pune studio sits in Baner, a short walk from the hills that gave us our name. Fridays end with chai and demos, where anyone can show what they shipped that week.',
    custom_domain: null,
    leaderboard_enabled: true,
    retention_months: 12,
    referral_window_days: 90,
    created_at: ago(200),
  };

  const people: Person[] = [];
  const memberships: Membership[] = [];
  const addPerson = (p: { email: string; name: string; department: string; level: string }, role: Role) => {
    const person: Person = {
      id: id(),
      email: p.email,
      name: p.name,
      department: p.department,
      level: p.level,
      active: true,
      auth_user_id: null,
      created_at: ago(180),
    };
    people.push(person);
    memberships.push({ id: id(), org_id: org.id, person_id: person.id, role, created_at: ago(180) });
    return person;
  };
  const [meera, rohan, vikram, ananya] = DEMO_USERS.map((u) => addPerson(u, u.role)) as Person[];
  const [siddharth, kavya, imran] = MORE_PEOPLE.map((p) => addPerson(p, 'employee')) as Person[];

  const mkJob = (j: Partial<Job> & Pick<Job, 'title' | 'slug' | 'department'>, desc: string): Job => ({
    id: id(),
    org_id: org.id,
    external_ref: null,
    level: null,
    locations: ['Pune'],
    remote: false,
    employment_type: 'full_time',
    experience_min: null,
    experience_max: null,
    salary_min_lpa: null,
    salary_max_lpa: null,
    show_salary: true,
    description_html: textToHtml(desc),
    skills: [],
    status: 'published',
    published_at: ago(20),
    valid_through: ahead(40),
    hiring_manager_id: null,
    created_at: ago(22),
    updated_at: ago(2),
    ...j,
  });

  const backend = mkJob(
    {
      title: 'Senior Backend Engineer',
      slug: 'senior-backend-engineer',
      department: 'Engineering',
      level: 'Senior',
      locations: ['Pune'],
      remote: true,
      experience_min: 5,
      experience_max: 8,
      salary_min_lpa: 28,
      salary_max_lpa: 42,
      skills: ['Go', 'PostgreSQL', 'Kafka', 'Distributed systems'],
      hiring_manager_id: vikram.id,
      external_ref: 'atlas-job-1042',
      published_at: ago(18),
    },
    `Every night our platform reads temperature from 9,000 refrigerated trucks and decides which ones need a call before the milk spoils. You will own the services that ingest those readings and the alerts that come out the other end.

## What you will do
- Design and run Go services that ingest about 40,000 sensor events a second
- Make our alerting pipeline faster and quieter: fewer false alarms, no missed ones
- Pair with the Android team on offline sync for drivers on patchy 4G
- Review code, write design notes, and mentor two mid-level engineers

## What we look for
- 5+ years building backend systems in production
- Real depth in PostgreSQL: indexes, query plans, migrations without downtime
- Comfort with queues and streams (we use Kafka)
- You explain trade-offs clearly in writing`,
  );
  const designer = mkJob(
    {
      title: 'Product Designer',
      slug: 'product-designer',
      department: 'Design',
      level: 'Mid',
      locations: ['Bengaluru'],
      experience_min: 3,
      experience_max: 6,
      salary_min_lpa: 18,
      salary_max_lpa: 28,
      skills: ['Figma', 'Interaction design', 'User research'],
      published_at: ago(12),
    },
    `Our users are dispatchers at 2 a.m., warehouse supervisors in gloves and pharmacists checking a vaccine fridge. Design for them is about clarity under pressure.

## What you will do
- Own the dispatcher console end to end, from research to shipped pixels
- Visit warehouses in Bhiwandi and Hoskote to watch the product in use
- Build and look after our design system with the frontend team

## What we look for
- 3+ years of product design with a portfolio that shows your process
- You can write a clear problem statement before opening Figma
- Kannada, Marathi or Hindi helps on field visits but is not required`,
  );
  const android = mkJob(
    {
      title: 'Android Engineer',
      slug: 'android-engineer',
      department: 'Engineering',
      level: 'Mid',
      locations: ['Bengaluru'],
      experience_min: 2,
      experience_max: 5,
      salary_min_lpa: 16,
      salary_max_lpa: 26,
      skills: ['Kotlin', 'Jetpack Compose', 'Offline-first', 'Bluetooth LE'],
      hiring_manager_id: vikram.id,
      published_at: ago(9),
    },
    `Our driver app runs on ₹8,000 phones, in trucks, on highways with no signal. It pairs with temperature loggers over Bluetooth and has to work every time.

## What you will do
- Build features in Kotlin and Jetpack Compose for 12,000 drivers
- Make sync work offline-first and recover cleanly after a dead zone
- Keep the app fast and small on low-end devices

## What we look for
- 2+ years shipping Android apps to real users
- Experience with Room, WorkManager and background limits
- Bonus: Bluetooth LE or hardware integrations`,
  );
  const csm = mkJob(
    {
      title: 'Customer Success Manager',
      slug: 'customer-success-manager',
      department: 'Operations',
      level: 'Mid',
      locations: ['Pune'],
      experience_min: 3,
      experience_max: 6,
      salary_min_lpa: 12,
      salary_max_lpa: 18,
      show_salary: false,
      skills: ['B2B SaaS', 'Onboarding', 'Logistics'],
      published_at: ago(6),
    },
    `You will look after 30 of our largest customers, from dairy co-operatives to hospital chains, and make sure they get value from Sahyadri every week.

## What you will do
- Run onboarding for new fleets and train their dispatch teams
- Hold quarterly reviews with operations heads
- Bring what you hear back to product, with evidence

## What we look for
- 3+ years in customer success or account management for B2B software
- Calm on the phone when a shipment is at risk
- Marathi or Hindi; English for writing`,
  );
  const intern = mkJob(
    {
      title: 'Data Analyst Intern',
      slug: 'data-analyst-intern',
      department: 'Data',
      level: 'Intern',
      locations: ['Pune'],
      employment_type: 'intern',
      experience_min: 0,
      experience_max: 1,
      salary_min_lpa: 4.8,
      salary_max_lpa: 4.8,
      show_salary: false,
      skills: ['SQL', 'Python', 'Spreadsheets'],
      published_at: ago(25),
      valid_through: ahead(4),
    },
    `A six-month internship with the data team. You will help answer questions like "which routes spoil the most produce in May?" with SQL and a good chart.

- Write SQL against a real (anonymised) warehouse
- Build weekly reports for the operations team
- Present one finding to the whole company at the end`,
  );
  const draft = mkJob(
    {
      title: 'Engineering Manager, Platform',
      slug: 'engineering-manager-platform',
      department: 'Engineering',
      level: 'Lead',
      status: 'draft',
      published_at: null,
      salary_min_lpa: 55,
      salary_max_lpa: 75,
      experience_min: 9,
      experience_max: 14,
    },
    'Draft: lead the platform team of six.',
  );
  const jobs = [backend, designer, android, csm, intern, draft];

  const q = (job: Job, kind: ScreeningQuestion['kind'], label: string, extra: Partial<ScreeningQuestion> = {}): ScreeningQuestion => ({
    id: id(),
    org_id: org.id,
    job_id: job.id,
    kind,
    label,
    options: [],
    required: true,
    knockout: null,
    position: 0,
    created_at: ago(20),
    ...extra,
  });
  const questions: ScreeningQuestion[] = [
    q(backend, 'yes_no', 'Have you run PostgreSQL in production at scale?', { position: 1 }),
    q(backend, 'text', 'Tell us about a system you built that you are proud of.', { position: 2, required: false }),
    q(designer, 'text', 'Link to the case study you want us to read first', { position: 1 }),
    q(android, 'choice', 'Which have you shipped with?', { options: ['Jetpack Compose', 'XML views', 'Both'], position: 1 }),
    q(intern, 'yes_no', 'Are you available full-time for six months from January?', {
      position: 1,
      knockout: { op: 'eq', value: 'no', flag: 'Not available for the full internship' },
    }),
  ];

  // Referral links: one general link per employee; job links are /r/<code>/<job-slug>.
  const links: ReferralLink[] = people.map((p) => ({
    id: id(),
    org_id: org.id,
    person_id: p.id,
    job_id: null,
    code: referralCode(p.name),
    clicks: p.id === ananya.id ? 23 : p.id === siddharth.id ? 11 : Math.floor(Math.random() * 6),
    created_at: ago(170),
  }));
  const linkOf = (p: Person) => links.find((l) => l.person_id === p.id)!;

  const files: { path: string; bytes: Uint8Array }[] = [];
  const applicants: Applicant[] = [];
  const referrals: Referral[] = [];

  const addApplicant = (a: {
    name: string;
    email: string;
    city: string;
    job: Job;
    source: Source;
    status: Applicant['status'];
    daysAgo: number;
    notice: number;
    ctc: number;
    expected: number;
    referral?: Referral;
    answers?: Record<string, string>;
    detail?: string;
  }) => {
    const appId = id();
    const resumePath = `resumes/${org.id}/${appId}.pdf`;
    files.push({
      path: resumePath,
      bytes: demoPdf([
        a.name,
        `${a.city} · ${a.email}`,
        'Demo resume for a fictional applicant.',
        `Applied for ${a.job.title} at ${org.name}.`,
        'Generated by the Hirewise demo seed. Not a real person.',
      ]),
    });
    const created = ago(a.daysAgo);
    const app: Applicant = {
      id: appId,
      org_id: org.id,
      job_id: a.job.id,
      name: a.name,
      email: a.email,
      phone: '+91 98' + String(Math.floor(10_000_000 + Math.random() * 89_999_999)),
      city: a.city,
      links: { linkedin: `https://www.linkedin.com/in/${a.name.toLowerCase().replace(/\s+/g, '-')}-demo` },
      resume_path: resumePath,
      resume_name: `${a.name.replace(/\s+/g, '_')}_Resume.pdf`,
      resume_mime: 'application/pdf',
      answers: a.answers ?? {},
      notice_days: a.notice,
      current_ctc_lpa: a.ctc,
      expected_ctc_lpa: a.expected,
      source: a.source,
      source_detail: a.detail ?? null,
      referral_id: a.referral?.id ?? null,
      status: a.status,
      flags: [],
      external_ref: null,
      status_token: crypto.randomBytes(12).toString('base64url'),
      consent_at: created,
      retain_until: day(new Date(Date.parse(created) + 365 * DAY).toISOString()),
      created_at: created,
      updated_at: created,
    };
    if (a.referral) a.referral.applicant_id = appId;
    applicants.push(app);
    return app;
  };

  const mkReferral = (r: Partial<Referral> & Pick<Referral, 'referrer_id' | 'candidate_email' | 'candidate_name' | 'status'>, daysAgo: number): Referral => {
    const created = ago(daysAgo);
    const ref: Referral = {
      id: id(),
      org_id: org.id,
      job_id: null,
      link_id: null,
      applicant_id: null,
      note: null,
      resume_path: null,
      credited_until: day(new Date(Date.parse(created) + 90 * DAY).toISOString()),
      bonus_amount: null,
      hired_on: null,
      bonus_payable_on: null,
      bonus_due_notified_at: null,
      paid_on: null,
      created_at: created,
      updated_at: created,
      ...r,
    };
    referrals.push(ref);
    return ref;
  };

  const refArjun = mkReferral(
    { referrer_id: ananya.id, candidate_email: 'arjun.mehta@example.com', candidate_name: 'Arjun Mehta', status: 'in_process', job_id: backend.id, link_id: linkOf(ananya).id },
    8,
  );
  const refNeha = mkReferral(
    { referrer_id: ananya.id, candidate_email: 'neha.gupta@example.com', candidate_name: 'Neha Gupta', status: 'submitted', job_id: android.id, note: 'Worked with Neha at my last job; she rebuilt our offline sync.' },
    3,
  );
  const hiredOn = ago(40);
  const refFarah = mkReferral(
    {
      referrer_id: siddharth.id,
      candidate_email: 'farah.khan@example.com',
      candidate_name: 'Farah Khan',
      status: 'bonus_pending',
      job_id: android.id,
      link_id: linkOf(siddharth).id,
      bonus_amount: 75000,
      hired_on: day(hiredOn),
      bonus_payable_on: day(new Date(Date.parse(hiredOn) + 90 * DAY).toISOString()),
    },
    75,
  );
  const refPaid = mkReferral(
    {
      referrer_id: kavya.id,
      candidate_email: 'dev.malhotra@example.com',
      candidate_name: 'Dev Malhotra',
      status: 'bonus_paid',
      job_id: designer.id,
      bonus_amount: 40000,
      hired_on: day(ago(150)),
      bonus_payable_on: day(ago(60)),
      paid_on: day(ago(55)),
      credited_until: day(ago(100)),
    },
    190,
  );
  const refImran = mkReferral(
    { referrer_id: imran.id, candidate_email: 'pooja.desai@example.com', candidate_name: 'Pooja Desai', status: 'not_selected', job_id: csm.id },
    5,
  );

  addApplicant({ name: 'Priya Nair', email: 'priya.nair@example.com', city: 'Kochi', job: backend, source: 'direct', status: 'in_review', daysAgo: 6, notice: 60, ctc: 31, expected: 40, answers: {} });
  addApplicant({ name: 'Arjun Mehta', email: 'arjun.mehta@example.com', city: 'Pune', job: backend, source: 'referral', status: 'shortlisted', daysAgo: 7, notice: 30, ctc: 27, expected: 36, referral: refArjun, detail: linkOf(ananya).code });
  addApplicant({ name: 'Sneha Patil', email: 'sneha.patil@example.com', city: 'Bengaluru', job: designer, source: 'linkedin', status: 'received', daysAgo: 2, notice: 45, ctc: 17, expected: 24 });
  addApplicant({ name: 'Kabir Singh', email: 'kabir.singh@example.com', city: 'Hyderabad', job: android, source: 'google_jobs', status: 'received', daysAgo: 1, notice: 90, ctc: 15, expected: 22 });
  addApplicant({ name: 'Farah Khan', email: 'farah.khan@example.com', city: 'Bengaluru', job: android, source: 'referral', status: 'hired', daysAgo: 70, notice: 30, ctc: 18, expected: 24, referral: refFarah, detail: linkOf(siddharth).code });
  addApplicant({ name: 'Dev Malhotra', email: 'dev.malhotra@example.com', city: 'Bengaluru', job: designer, source: 'referral', status: 'hired', daysAgo: 185, notice: 60, ctc: 16, expected: 22, referral: refPaid });
  addApplicant({ name: 'Pooja Desai', email: 'pooja.desai@example.com', city: 'Pune', job: csm, source: 'referral', status: 'rejected', daysAgo: 4, notice: 30, ctc: 10, expected: 14, referral: refImran });
  addApplicant({ name: 'Rahul Verma', email: 'rahul.verma@example.com', city: 'Nagpur', job: intern, source: 'campus', status: 'received', daysAgo: 3, notice: 0, ctc: 0, expected: 4.8, detail: 'COEP campus drive' });
  void refNeha;

  const bonusRules: BonusRule[] = [
    { id: id(), org_id: org.id, department: null, level: null, amount_inr: 40000, probation_days: 90, cap_per_employee: 300000, created_at: ago(200) },
    { id: id(), org_id: org.id, department: 'Engineering', level: null, amount_inr: 75000, probation_days: 90, cap_per_employee: 300000, created_at: ago(200) },
    { id: id(), org_id: org.id, department: 'Engineering', level: 'Senior', amount_inr: 100000, probation_days: 90, cap_per_employee: 300000, created_at: ago(200) },
  ];

  // 14 days of traffic, per job and source (no personal data, daily rollup).
  const pageViews: PageView[] = [];
  const sources: Source[] = ['direct', 'linkedin', 'google_jobs', 'referral'];
  for (let d = 13; d >= 0; d--) {
    for (const job of jobs.filter((j) => j.status === 'published')) {
      for (const s of sources) {
        const base = s === 'direct' ? 14 : s === 'linkedin' ? 9 : s === 'google_jobs' ? 7 : 4;
        const views = Math.max(0, Math.round(base * (0.6 + Math.random() * 0.8) * (job === backend ? 1.6 : 1)));
        pageViews.push({
          id: id(),
          org_id: org.id,
          job_id: job.id,
          source: s,
          day: day(ago(d)),
          views,
          apply_starts: Math.round(views * (0.08 + Math.random() * 0.1)),
          created_at: ago(d),
        });
      }
    }
  }

  void meera;
  void rohan;
  return {
    rows: {
      organisations: [org],
      people,
      memberships,
      jobs,
      screening_questions: questions,
      applicants,
      referral_links: links,
      referrals,
      bonus_rules: bonusRules,
      page_views: pageViews,
      audit_log: [
        { id: id(), org_id: org.id, actor: 'system', action: 'demo.seeded', target: null, meta: {}, created_at: now.toISOString() },
      ],
    },
    files,
  };
}
