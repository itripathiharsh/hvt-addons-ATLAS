"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Severity } from "@/lib/types";
import { clockNow, getStore, isSupabaseConfigured } from "@/lib/store";
import { DEMO_PEOPLE } from "@/lib/seed/seed";
import { EDIT_COOKIE, SESSION_COOKIE, baseUrl, getViewer, sign, unsign } from "@/lib/server/session";
import { ensureCheckin, lookupToken, MAX_EXTRA_QUESTIONS, setOffToday, submitCheckin } from "@/lib/domain/checkins";
import { acknowledgeBlocker, resolveBlocker } from "@/lib/domain/blockers";
import { runTick, type TickReport } from "@/lib/domain/scheduler";
import { audit, EVENT_NAMES } from "@/lib/domain/events";
import { newApiKey, randomToken, uid } from "@/lib/crypto";
import { latestWeekday, localParts, nextWeekday, zonedToUtc } from "@/lib/time";
import { flushSoon, flushWebhooks } from "@/lib/server/webhooks";

const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" };

async function mustViewer() {
  const v = await getViewer();
  if (!v) redirect("/demo");
  return v;
}

function demoOnly() {
  if (isSupabaseConfigured()) throw new Error("Demo actions are disabled when Supabase is configured");
}

// ---------------------------------------------------------------- demo
export async function demoSignIn(formData: FormData) {
  demoOnly();
  const role = String(formData.get("role")) as keyof typeof DEMO_PEOPLE;
  const pid = DEMO_PEOPLE[role] ?? DEMO_PEOPLE.member;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, sign(pid), { ...cookieOpts, maxAge: 60 * 60 * 24 * 14 });
  redirect(String(formData.get("next") || "/app/today"));
}

export async function signOut() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/");
}

export async function setDemoClock(formData: FormData) {
  demoOnly();
  const hhmm = String(formData.get("hhmm") || "");
  await getStore().write((db) => {
    if (!hhmm) {
      db.meta.demo_clock = null;
      return;
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) return;
    db.meta.demo_clock = { set_at_ms: Date.now(), sim_ms: zonedToUtc(demoDay(db), hhmm, "Asia/Kolkata").getTime() };
  });
  revalidatePath("/", "layout");
}

/** The day the demo clock lives on: the simulated day if the clock is set, else the latest working day. */
function demoDay(db: Parameters<typeof clockNow>[0]) {
  return latestWeekday(localParts(clockNow(db), "Asia/Kolkata").day);
}

/** Demo clock: jump to 09:35 IST on the next working day (to see carry-over and yesterday's prefill). */
export async function nextDemoDay() {
  demoOnly();
  await getStore().write((db) => {
    const day = nextWeekday(localParts(clockNow(db), "Asia/Kolkata").day);
    db.meta.demo_clock = { set_at_ms: Date.now(), sim_ms: zonedToUtc(day, "09:35", "Asia/Kolkata").getTime() };
  });
  revalidatePath("/", "layout");
}

export async function runSchedulerNow(): Promise<TickReport> {
  demoOnly();
  await mustViewer();
  const origin = await baseUrl();
  const report = await getStore().write((db) => runTick(db, clockNow(db), { baseUrl: origin }));
  await flushWebhooks().catch(() => 0);
  revalidatePath("/", "layout");
  return report;
}

export async function runSchedulerForm() {
  await runSchedulerNow();
}

export async function resetDemo() {
  demoOnly();
  await getStore().reset?.();
  revalidatePath("/", "layout");
  redirect("/app/outbox?reset=1");
}

// ---------------------------------------------------------------- answering
export interface AnswerState {
  ok: boolean;
  error?: string;
  locked?: boolean;
  first?: boolean;
  blocker?: boolean;
}

export async function submitAnswer(_prev: AnswerState | null, formData: FormData): Promise<AnswerState> {
  const token = String(formData.get("token") || "");
  const checkinId = String(formData.get("checkin_id") || "");
  const jar = await cookies();
  const editGrant = unsign(jar.get(EDIT_COOKIE)?.value);
  const viewer = await getViewer();

  const text = (k: string, max = 4000) => String(formData.get(k) ?? "").slice(0, max);
  const sev = (formData.get("blocker_severity") === "slow" ? "slow" : "blocked") as Severity;
  const moodRaw = Number(formData.get("mood"));

  try {
    const result = await getStore().write((db) => {
      const now = clockNow(db);
      const c = db.checkins.find((x) => x.id === checkinId);
      if (!c) throw new Error("This check-in no longer exists.");
      // Who is allowed to answer: the token holder, the same browser that just answered (edit grant), or the signed-in non-readonly person.
      let allowed = Boolean(viewer && !viewer.readOnly && viewer.person.id === c.person_id);
      if (!allowed && token) {
        const t = lookupToken(db, token, now);
        if (t.token && t.token.person_id === c.person_id && t.token.team_id === c.team_id && t.token.day === c.day) {
          allowed = t.state === "ok" || (t.state === "used" && editGrant === c.id);
          if (t.state === "expired") throw new Error("This link has expired. Sign in to answer.");
        }
      }
      if (!allowed) throw new Error("This link has already been used. Sign in to edit your answer.");

      const team = db.teams.find((t) => t.id === c.team_id)!;
      const sched = db.schedules.find((s) => s.team_id === team.id);
      const extra = (sched?.questions ?? []).map((q) => ({ question_id: q.id, answer: text(`extra_${q.id}`, 1000) }));
      const still: Record<string, boolean> = {};
      for (const id of formData.getAll("carried").map(String)) still[id] = formData.get(`still_${id}`) === "on";
      const unblocker = text("blocker_unblocker", 80);
      const r = submitCheckin(db, c.id, {
        answers: { yesterday: text("yesterday"), today: text("today"), extra },
        mood: sched?.mood_enabled && moodRaw >= 1 && moodRaw <= 5 ? moodRaw : null,
        todayTasks: formData.getAll("task_today").map(String),
        yesterdayTasks: formData.getAll("task_yesterday").map(String),
          newBlocker: text("blocker_text", 1000).trim()
            ? { text: text("blocker_text", 1000), severity: sev, unblocker_id: db.people.some((p) => p.id === unblocker && p.org_id === team.org_id) ? unblocker : null, project_ref: text("blocker_project", 80) || null }
            : null,
        stillBlocked: still,
      }, now);
      audit(db, team.org_id, viewer?.person.id ?? `link:${c.person_id}`, r.first ? "checkin.submitted" : "checkin.edited", `${team.name} ${c.day}`, now);
      return { ok: true, locked: r.locked, first: r.first, blocker: Boolean(r.blocker), id: c.id };
    });
    jar.set(EDIT_COOKIE, sign(result.id), { ...cookieOpts, maxAge: 60 * 60 * 20 });
    flushSoon();
    revalidatePath("/app", "layout");
    return { ok: true, locked: result.locked, first: result.first, blocker: result.blocker };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function setOffTodayAction(formData: FormData) {
  const v = await mustViewer();
  const off = formData.get("off") === "1";
  await getStore().write((db) => {
    const now = clockNow(db);
    const person = db.people.find((p) => p.id === v.person.id)!;
    setOffToday(db, person.id, localParts(now, person.timezone).day, off);
  });
  revalidatePath("/app", "layout");
}

export async function openInAppCheckin(formData: FormData) {
  const v = await mustViewer();
  if (v.readOnly) throw new Error("Read-only viewers cannot submit standups");
  const teamId = String(formData.get("team"));
  const isMember = v.db.team_members.some((m) => m.team_id === teamId && m.person_id === v.person.id);
  if (!isMember || !v.teams.some((t) => t.id === teamId)) throw new Error("Not your team");
  await getStore().write((db) => {
    const now = clockNow(db);
    ensureCheckin(db, teamId, v.person.id, localParts(now, v.person.timezone).day, now);
  });
  redirect(`/app/checkin?team=${teamId}`);
}

// ---------------------------------------------------------------- blockers
async function blockerGuard(id: string) {
  const v = await mustViewer();
  const b = v.db.blockers.find((x) => x.id === id);
  if (!b) throw new Error("Blocker not found");
  const allowed = !v.readOnly && (v.canManageTeam(b.team_id) || b.raised_by === v.person.id || b.unblocker_id === v.person.id);
  if (!allowed) throw new Error("Only the lead, the person blocked or the unblocker can change this blocker");
  return v;
}

export async function acknowledgeBlockerAction(formData: FormData) {
  const id = String(formData.get("id"));
  await blockerGuard(id);
  await getStore().write((db) => acknowledgeBlocker(db, id, clockNow(db)));
  revalidatePath("/app", "layout");
}

export async function resolveBlockerAction(formData: FormData) {
  const id = String(formData.get("id"));
  const v = await blockerGuard(id);
  const note = String(formData.get("note") || "").slice(0, 300);
  await getStore().write((db) => resolveBlocker(db, id, v.person.id, note, clockNow(db)));
  flushSoon();
  revalidatePath("/app", "layout");
}

// ---------------------------------------------------------------- settings
async function teamManager(teamId: string) {
  const v = await mustViewer();
  if (!v.canManageTeam(teamId)) throw new Error("Only admins and the team lead can change this team");
  return v;
}

export async function saveSchedule(formData: FormData) {
  const teamId = String(formData.get("team"));
  await teamManager(teamId);
  const hhmm = (k: string, fallback: string) => {
    const s = String(formData.get(k) || "");
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : fallback;
  };
  await getStore().write((db) => {
    let s = db.schedules.find((x) => x.team_id === teamId);
    if (!s) {
      s = { team_id: teamId, weekdays: [1, 2, 3, 4, 5], prompt_time: "09:30", summary_time: "11:00", questions: [], mood_enabled: true };
      db.schedules.push(s);
    }
    const days = formData.getAll("weekday").map(Number).filter((n) => n >= 1 && n <= 7);
    s.weekdays = days.length ? days.sort() : s.weekdays;
    s.prompt_time = hhmm("prompt_time", s.prompt_time);
    s.summary_time = hhmm("summary_time", s.summary_time);
    if (s.summary_time <= s.prompt_time) s.summary_time = s.prompt_time;
    s.mood_enabled = formData.get("mood_enabled") === "on";
    const team = db.teams.find((t) => t.id === teamId)!;
    team.visibility = formData.get("visibility") === "org" ? "org" : "team";
    team.summary_recipients = formData.get("summary_recipients") === "team" ? "team" : "lead";
    const qs = formData.getAll("question").map((q) => String(q).trim().slice(0, 140)).filter(Boolean).slice(0, MAX_EXTRA_QUESTIONS);
    s.questions = qs.map((label, i) => ({ id: s!.questions[i]?.label === label ? s!.questions[i].id : `q-${randomToken(6)}`, label, kind: "text" as const }));
  });
  revalidatePath("/app", "layout");
}

export async function createApiKey(_prev: { key?: string; error?: string } | null, formData: FormData) {
  const v = await mustViewer();
  if (!v.canAdmin) return { error: "Only admins can create API keys" };
  const name = String(formData.get("name") || "Atlas").slice(0, 60) || "Atlas";
  const { key, prefix, hash } = newApiKey();
  await getStore().write((db) => {
    const now = clockNow(db);
    db.api_keys.push({ id: uid(), org_id: v.person.org_id, name, prefix, key_hash: hash, created_at: now.toISOString(), last_used_at: null, revoked_at: null });
    audit(db, v.person.org_id, v.person.id, "api_key.created", `${name} (${prefix}…)`, now);
  });
  revalidatePath("/app/settings/api");
  return { key };
}

export async function revokeApiKey(formData: FormData) {
  const v = await mustViewer();
  if (!v.canAdmin) throw new Error("Only admins can revoke API keys");
  const id = String(formData.get("id"));
  await getStore().write((db) => {
    const k = db.api_keys.find((x) => x.id === id && x.org_id === v.person.org_id);
    if (k && !k.revoked_at) {
      k.revoked_at = clockNow(db).toISOString();
      audit(db, v.person.org_id, v.person.id, "api_key.revoked", k.prefix, clockNow(db));
    }
  });
  revalidatePath("/app/settings/api");
}

export async function addWebhook(_prev: { secret?: string; error?: string } | null, formData: FormData) {
  const v = await mustViewer();
  if (!v.canAdmin) return { error: "Only admins can add webhooks" };
  const url = String(formData.get("url") || "").trim();
  const { isAllowedWebhookUrl } = await import("@/lib/server/webhooks");
  if (!isAllowedWebhookUrl(url)) return { error: "Enter a public http(s) URL (private/internal/metadata hosts are blocked)" };
  const events = formData.getAll("event").map(String).filter((e) => (EVENT_NAMES as string[]).includes(e));
  if (!events.length) return { error: "Pick at least one event" };
  const secret = `whsec_${randomToken(32)}`;
  await getStore().write((db) => {
    db.webhook_endpoints.push({ id: uid(), org_id: v.person.org_id, url, secret, events, active: true, created_at: clockNow(db).toISOString() });
  });
  revalidatePath("/app/settings/api");
  return { secret };
}

export async function deleteWebhook(formData: FormData) {
  const v = await mustViewer();
  if (!v.canAdmin) throw new Error("Only admins can remove webhooks");
  const id = String(formData.get("id"));
  await getStore().write((db) => {
    db.webhook_endpoints = db.webhook_endpoints.filter((e) => !(e.id === id && e.org_id === v.person.org_id));
  });
  revalidatePath("/app/settings/api");
}

export async function addAbsence(formData: FormData) {
  const v = await mustViewer();
  const personId = String(formData.get("person"));
  const day = String(formData.get("day"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Pick a date");
  const target = v.db.people.find((p) => p.id === personId && p.org_id === v.person.org_id);
  if (!target) throw new Error("Person not found in your organisation");
  const isSelf = personId === v.person.id && !v.readOnly;
  const leadOfThem = !v.readOnly && v.db.team_members.some((m) => m.person_id === personId && v.canManageTeam(m.team_id));
  if (!isSelf && !leadOfThem && !(v.canAdmin && !v.readOnly)) throw new Error("Not allowed");
  const note = String(formData.get("note") || "") || null;
  await getStore().write((db) => {
    if (!db.absences.some((a) => a.person_id === personId && a.day === day)) {
      db.absences.push({ id: uid(), person_id: personId, day, source: "manual", note });
    }
    // Also mark any pending check-ins for (personId, day) as skipped so digest denominators stay accurate.
    for (const c of db.checkins) {
      if (c.person_id === personId && c.day === day && c.status === "pending") {
        c.status = "skipped";
        c.skip_reason = note || "Away";
      }
    }
  });
  revalidatePath("/app", "layout");
}

export async function addOrgHoliday(formData: FormData) {
  const v = await mustViewer();
  if (!v.canAdmin) throw new Error("Only admins can edit holidays");
  const day = String(formData.get("day"));
  const name = String(formData.get("name") || "").trim().slice(0, 80);
  const state = String(formData.get("state") || "") || null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !name) throw new Error("Day and name are required");
  await getStore().write((db) => {
    db.holidays.push({ id: uid(), org_id: v.person.org_id, state_code: state, day, name, verify: false });
  });
  revalidatePath("/app/settings");
}

export async function removeOrgHoliday(formData: FormData) {
  const v = await mustViewer();
  if (!v.canAdmin) throw new Error("Only admins can edit holidays");
  const id = String(formData.get("id"));
  await getStore().write((db) => {
    db.holidays = db.holidays.filter((h) => !(h.id === id && h.org_id === v.person.org_id));
  });
  revalidatePath("/app/settings");
}
