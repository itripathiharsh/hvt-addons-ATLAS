# HVT Add-ons — Credentials, Roles & End-to-End Testing Guide

> All 5 add-ons run in **Local Demo Mode** (`http://localhost:3101` – `3105`).
> Demo sign-in is **passwordless (one-click role picker)** — click any persona on each app's sign-in page to set the demo session cookie and test real permissions immediately. No external Supabase credentials or passwords are required in local demo mode.

---

## Quick Directory

| # | App | Port | Landing URL | Sign-In URL | Demo Company | Core Purpose |
|---|---|---|---|---|---|---|
| 1 | **Duedate** | `3101` | [http://localhost:3101/](http://localhost:3101/) | [http://localhost:3101/signin](http://localhost:3101/signin) | **Kaveri AgroTech Pvt Ltd** (53 staff: 41 KA, 12 MH) | Indian statutory compliance calendar & audit trail (PF, ESI, PT, TDS, LWF, GST, ROC) |
| 2 | **Hirewise** | `3102` | [http://localhost:3102/](http://localhost:3102/) | [http://localhost:3102/login](http://localhost:3102/login) | **Sahyadri Labs** (140 staff, Pune / Bengaluru) | Branded public careers site, ATS inbox & employee referral bonus tracker |
| 3 | **Pulse** | `3103` | [http://localhost:3103/](http://localhost:3103/) | [http://localhost:3103/demo](http://localhost:3103/demo) | **Neemtree Labs** (40 active, 3 leavers) | Anonymous eNPS & team pulse surveys with 5-person privacy threshold & action feed |
| 4 | **Deskly** | `3104` | [http://localhost:3104/](http://localhost:3104/) | [http://localhost:3104/signin](http://localhost:3104/signin) | **Neelgiri Labs · Indiranagar HQ** (30 staff, 2 floors) | Hybrid hot-desk booking on SVG floor maps, tablet room kiosks & QR visitor passes |
| 5 | **Standup** | `3105` | [http://localhost:3105/](http://localhost:3105/) | [http://localhost:3105/demo](http://localhost:3105/demo) | **Kaveri Labs** (11 staff across IN + Dubai) | 60-second timezone-aware async check-ins, India holiday skips & blocker escalation |

---

## 1. Duedate — Indian Statutory Compliance Calendar (`http://localhost:3101`)

### What It Does
Duedate calculates every recurring Indian statutory obligation based on company entity type, headcount, PF/ESI flags, and active states (**FY 2026–27** rules), enforces separation of duty between **preparer → reviewer/CA**, records challan/TRRN proof + government deadline extensions, alerts at **T-7 / T-3 / due day / overdue**, and exports `.ics` calendar feeds.

### Sign-In Credentials (Click on `/signin`)
Company profile: **Kaveri AgroTech Pvt Ltd** (`PAN: AAKCK4821Q` · `TAN: BLRK04821E` · `PF: KN/BNG/0048213` · `ESI: 53000123450001001` · `CIN: U01100KA2019PTC104821`)

| User Name | Email / Login ID | Role | Title / Entity | What This Role Can Do & What to Test |
|---|---|---|---|---|
| **Ananya Rao** | `ananya@kaveri-agrotech.example` | `owner` | Founder & CEO | Full access: toggle compliance rules on/off, invite/manage team, generate `dd_live_*` API keys, record official government extensions, update company headcount/states. |
| **Meera Iyer** | `meera@kaveri-agrotech.example` | `preparer` | HR & Payroll Lead | Files assigned payroll/PF/ESI/PT obligations and uploads challan/TRRN proof numbers (for example, test the open **November PF ECR**). Cannot verify her own filings. |
| **Rohit Kulkarni** | `rohit@kaveri-agrotech.example` | `reviewer` | Finance Controller | Verifies filed items (locking the audit record) and files `tax_return` items (such as the seeded late **Q2 Form 24Q** TDS return). |
| **Suresh Hegde** | `suresh@hegde-co.example` | `ca` | Partner, Hegde & Co. (External CA) | Scoped external CA permissions: files/verifies TDS & assigned obligations, views audit evidence, **blocked** from modifying company settings or API keys. |

### Special Routes & API Testing
- **Fresh Company Onboarding Flow**: On `/signin`, click **"Start a fresh, empty company"** → routes to `/app/setup?onboarding=1` to test applicability rule generation from scratch.
- **API Keys**: Sign in as `owner` (`Ananya Rao`) → `/app/settings/api` → issue a `dd_live_...` Bearer token for `/api/v1/*`.
- **iCal Feed**: Create a calendar feed token in `/app/settings` → subscribable at `GET /api/ical/<token>.ics`.
- **Daily Reminder Cron**: `POST /api/cron/daily` (optional `Authorization: Bearer <CRON_SECRET>` in local dev; Bearer secret required in production).

---

## 2. Hirewise — Careers Site, Referrals & ATS (`http://localhost:3102`)

### What It Does
Hirewise hosts a company-branded careers page (`/c/[slug]`) with Google Jobs JSON-LD schema, processes direct & employee-referred applications through stages, automates employee referral bonus eligibility & payout tracking (e.g. `₹40,000` default / `₹75,000` Engineering / `₹1,00,000` Engineering Senior after a 90-day probation period, up to a `₹3,00,000/yr` cap), and serves webhooks + REST endpoints to Atlas.

### Sign-In Credentials (Click on `/login`)
Demo org: **Sahyadri Labs** (`slug: sahyadri-labs`, 140 employees across Pune & Bengaluru)

| User Name | Email / Login ID | Role | Team · Level | What This Role Can Do & What to Test |
|---|---|---|---|---|
| **Meera Iyer** | `meera.iyer@sahyadrilabs.example` | `admin` | People · Lead | Full admin: customize careers site look & custom domain, configure referral bonus rules & annual cap, generate `hw_live_*` API keys/webhooks, inspect notification outbox. |
| **Rohan Kulkarni** | `rohan.kulkarni@sahyadrilabs.example` | `recruiter` | People · Senior | Create/edit/publish job openings and review, shortlist, interview, or advance candidates in `/app/inbox`. |
| **Vikram Shetty** | `vikram.shetty@sahyadrilabs.example` | `hiring_manager` | Engineering · Lead | Department-scoped access: sees and reviews candidates only for **Engineering** roles, blocked from admin settings or non-Engineering pipelines. |
| **Ananya Rao** | `ananya.rao@sahyadrilabs.example` | `employee` | Engineering · Senior | Employee portal: copy personal referral link (`/c/sahyadri-labs/r/<code>`), refer a friend, track payout milestones & probation countdown, check referral leaderboard (`#1 Siddharth Joshi`, `#2 Ananya Rao`, `#3 Imran Sheikh`). |

*(Additional non-login seeded employees present in DB leaderboard/teams: `siddharth.joshi@sahyadrilabs.example`, `kavya.menon@sahyadrilabs.example`, `imran.sheikh@sahyadrilabs.example`.)*

### Special Routes & API Testing
- **Public Careers Gallery**: [http://localhost:3102/c/sahyadri-labs](http://localhost:3102/c/sahyadri-labs) (submit an application as a candidate without signing in).
- **Candidate Inbox**: `/app/inbox` (recruiter/hiring manager pipeline triage).
- **API Keys**: Sign in as `admin` (`Meera Iyer`) → `/app/settings/api` → issue a `hw_live_...` token.
- **Daily Probation & Digest Cron**: `GET /api/cron/daily`.

---

## 3. Pulse — Anonymous eNPS & Team Health (`http://localhost:3103`)

### What It Does
Pulse measures eNPS and workplace sentiment anonymously across 4 categories while **structurally isolating respondent identity from answer rows** (the `participation` table logs *who* voted, while `responses` has zero `person_id` link). Analytics strictly enforce a **5-response minimum group threshold** and **subtraction protection** (so small groups like *Finance & People (5)* or *Operations (9)* cannot be inferred by subtracting visible totals).

### Sign-In Credentials (Click on `/demo`)
Demo org: **Neemtree Labs** (40 active staff + 3 leavers across Engineering `15`, Sales `11`, Operations `9`, Finance & People `5`)

| User Name | Email / Login ID | Role | Title | What This Role Can Do & What to Test |
|---|---|---|---|---|
| **Ananya Rao** | `ananya.rao@neemtree.example` | `admin` | Head of People (HR Admin) | Full results heatmap (verify **Finance & People** and **Operations** stay masked/protected), survey builder, 65-question EN/HI library, publish **"You said, we did"** action updates, view `/app/outbox`, issue `pu_live_*` API keys. |
| **Vikram Mehta** | `vikram.mehta@neemtree.example` | `leadership` | Co-founder & CEO | Read-only executive access: view company/department eNPS scores, historical trends (6 closed cycles + current open pulse + onboarding/exit streams), verbatim comments, and action updates. Cannot edit surveys. |
| **Rohan Iyer** | `rohan.iyer@neemtree.example` | `manager` | Engineering Manager | Team-scoped visibility: sees **only** his own 7-report sub-team rollup (and only once >= 5 responses are submitted). |
| **Sneha Kulkarni** | `sneha.kulkarni@neemtree.example` | `employee` | Software Engineer | Complete an open pulse survey (EN or HI) and read published **"You said, we did"** responses from leadership. |

### Special Routes & API Testing
- **Outbox & Single-Use Survey Tokens**: Sign in as `Ananya Rao` (`admin`) → `/app/outbox` to inspect dispatched email/WhatsApp notifications and click real single-use magic survey links (`/a/<token>`).
- **API Keys**: Prefix `pu_live_...` generated under Settings.
- **Daily Schedule Cron**: `GET /api/cron/daily` *(Note: requires `Authorization: Bearer <CRON_SECRET>` even in local dev — returns `401` if unset).*

---

## 4. Deskly — Hot Desks, Room Kiosks & Visitor Passes (`http://localhost:3104`)

### What It Does
Deskly turns an office floor plan into an interactive SVG workspace: employees book whole-day hot desks ("Sit with my team", recurring Tue/Thu, QR check-in with automatic 11:00 AM no-show release), reserve meeting rooms synced to tablet displays (`/display/[token]`), and invite guests with instant pre-registered QR gate passes (`/pass/[code]`). Under India's **DPDP Act**, visitor records retain only a 90-day anonymized log.

### Sign-In Credentials (Click on `/signin`)
Demo office: **Neelgiri Labs · Indiranagar HQ** (Bengaluru · 30 employees · **3rd Floor Collab** [`Engineering pod`, `Design studio`, `Café & lounge`, rooms **Nandi**, **Kabini**, **Tulsi booth**] + **4th Floor Focus** [`Quiet zone`, `Sales & Ops`, rooms **Hampi**, **Coorg**]).

| User Name | Demo ID / Email | Role | Department | What This Role Can Do & What to Test |
|---|---|---|---|---|
| **Kabir Rao** | `p_kabir` (`kabir@neelgiri.example`) | `employee` | Engineering | Home dashboard, book desks on `/app/desks` ("Sit with my team", recurring Tue/Thu), reserve rooms on `/app/rooms`, invite visitors & generate QR `/pass/<code>` links on `/app/visitors`. |
| **Arjun Shetty** | `p_arjun` (`arjun@neelgiri.example`) | `office_manager` | Operations | Full workspace operations: override bookings, manage office floors/rooms, front-desk access, generate tablet `/display/<token>` URLs. |
| **Lakshmi Narayan** | `p_lakshmi` (`lakshmi@neelgiri.example`) | `front_desk` | Operations | Dedicated `/app/front-desk` kiosk tools: camera QR pass scanner, manual pass code lookup (test pre-registered visitors **Rahul Menon** & **Sana Qureshi**), register walk-ins, check visitors in/out. |
| **Priya Raman** | `p_priya` (`priya@neelgiri.example`) | `admin` | Leadership | Full company admin access across all floors, desks (owns permanently assigned seat `B-01`), rooms, visitors, front desk, and API keys. |

### Special Routes & API Testing
- **QR Desk Check-In**: `/checkin/<deskId>` (e.g. click a desk code/QR URL to mark arrival before the 11:00 AM release cutoff).
- **Tablet Room Display Kiosk**: `/display/<token>` (accessible from `/app/rooms` — live Free/Busy board with 15-minute extend/release controls).
- **Visitor Gate Pass**: `/pass/<code>` (accessible from `/app/visitors` — renders scannable QR pass for today's invited guests).
- **API Keys & Cron**: Prefix `dk_live_...` (`/api/app/api-keys`, consumed by `/api/v1/office-today`, `/api/v1/bookings`, `/api/v1/rooms/available`, `/api/v1/rooms/[id]/book`, etc.); Cron `POST /api/jobs/run` (`DESKLY_CRON_SECRET` Bearer required in prod).

---

## 5. Standup — 60-Second Async Daily Check-Ins (`http://localhost:3105`)

### What It Does
Standup sends daily check-in prompts in each member's local morning timezone (`09:30 IST` in Bengaluru/Pune/Chennai, `09:30 GST` for remote Dubai designer `Farhan Shaikh`), pre-fills yesterday's completed work, links directly to Atlas `TSK-*` tasks, automatically skips **state-specific Indian holidays** (e.g. Pongal, Ugadi, Gudi Padwa) and approved leave, and tracks blockers from **open → acknowledged → resolved**.

### Sign-In Credentials (Click on `/demo`)
Demo company: **Kaveri Labs** (11 staff split into **Payroll squad** and **Mobile app**)

| User Name | ID / Email | Role | Squad & Location | What This Role Can Do & What to Test |
|---|---|---|---|---|
| **Ananya Rao** | `p-ananya` (`ananya@kaveri.example`) | `lead` | Lead, Payroll squad · Bengaluru | Read team morning digests, acknowledge or resolve open blockers, configure Payroll squad cadence, questions & digest time. |
| **Arjun Shetty** | `p-arjun` (`arjun@kaveri.example`) | `member` | Backend engineer · Bengaluru | Submit a 60-second check-in with Yesterday auto-prefill, link Atlas `TSK-*` tasks, raise a blocker, or toggle `"I'm off today"`. |
| **Meera Iyer** | `p-meera` (`meera@kaveri.example`) | `admin` | Head of Engineering · Chennai | Company-wide control: configure teams, Indian state holidays & absences, generate `su_live_*` API keys & webhooks (`/app/settings/api`), and trigger the Demo Clock in `/app/outbox`. |
| **Nikhil Bhat** | `p-nikhil` (`nikhil@kaveri.example`) | `viewer` | Founder · Bengaluru | Strict read-only observer across all teams (`openInAppCheckin` and `submitAnswer` are server-enforced read-only / blocked for viewers). |

### Special Routes & API Testing
- **Outbox & Timezone Clock Simulator**: `/app/outbox` → advance the Demo Clock to trigger morning prompt batches and test single-use `/a/<token>` check-in links directly without waiting for wall-clock time.
- **API Keys**: Sign in as `admin` (`Meera Iyer`) → `/app/settings/api` → issue a `su_live_...` Bearer token for `/api/v1/*`.
- **Scheduler Cron**: `POST /api/cron/tick`.
