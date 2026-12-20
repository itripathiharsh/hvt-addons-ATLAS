"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStore } from "@/lib/db";
import { canAdmin, clearSession, homeFor, requireSession, setSession } from "@/lib/auth";
import { DEMO_MEMBERS } from "@/lib/seed";
import {
  audit,
  closeSurvey,
  createSurvey,
  openSurvey,
  runDailyJobs,
  sendReminders,
  submitAnswers,
  type AnswerValue,
} from "@/lib/surveys";
import { createApiKey, revokeApiKey } from "@/lib/apikeys";
import type { ActionItem, Person, QuestionKind, SurveyKind, SurveySchedule, Theme } from "@/lib/db/types";
import { THEMES } from "@/lib/db/types";
import { MIN_THRESHOLD } from "@/lib/anonymity";
import { istDay, uid } from "@/lib/util";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const SURVEY_KINDS: SurveyKind[] = ["pulse", "enps", "custom"];
const CADENCES: SurveySchedule["cadence"][] = ["once", "weekly", "biweekly", "every4weeks", "quarterly"];
const ACTION_STATUS: ActionItem["status"][] = ["open", "in_progress", "done"];
const GROUP_TYPES: ActionItem["groupType"][] = ["company", "department", "location"];

async function admin() {
  const s = await requireSession();
  if (!canAdmin(s.member.role)) throw new Error("Only HR admins can do this.");
  return s;
}

// ---------------------------------------------------------------- session

export async function signInAs(formData: FormData) {
  const role = str(formData, "role") as keyof typeof DEMO_MEMBERS;
  const id = DEMO_MEMBERS[role];
  if (!id) redirect("/demo");
  const m = await getStore().get("memberships", id);
  if (!m) redirect("/demo");
  await setSession(id);
  redirect(homeFor(m.role));
}

export async function signOut() {
  await clearSession();
  redirect("/demo");
}

// ---------------------------------------------------------------- surveys

export async function createSurveyAction(formData: FormData) {
  const s = await admin();
  const questionIds = formData.getAll("questionIds").map(String).filter(Boolean);
  if (!questionIds.length) redirect("/app/surveys/new?error=questions");
  const action = (str(formData, "action") || "draft") as "draft" | "schedule" | "open";
  const survey = await createSurvey(
    s.org.id,
    {
      kind: (SURVEY_KINDS.includes(str(formData, "kind") as SurveyKind) ? str(formData, "kind") : "pulse") as SurveyKind,
      title: str(formData, "title"),
      questionIds,
      opensAt: str(formData, "opensAt") || istDay(),
      durationDays: Math.min(60, Math.max(1, Number(str(formData, "durationDays")) || 14)),
      cadence: (CADENCES.includes(str(formData, "cadence") as SurveySchedule["cadence"]) ? str(formData, "cadence") : "once") as SurveySchedule["cadence"],
      audienceDepartments: formData.getAll("departments").map(String).filter(Boolean),
      action: (["draft", "schedule", "open"] as const).includes(action) ? action : "draft",
    },
    s.member.id,
  );
  revalidatePath("/app", "layout");
  redirect(`/app/surveys/${survey.id}`);
}

export async function openSurveyAction(formData: FormData) {
  const s = await admin();
  await openSurvey(str(formData, "id"), s.org.id);
  revalidatePath("/app", "layout");
}

export async function closeSurveyAction(formData: FormData) {
  const s = await admin();
  await closeSurvey(str(formData, "id"), s.org.id);
  revalidatePath("/app", "layout");
}

export async function remindAction() {
  const s = await admin();
  const n = await sendReminders(s.org.id);
  await audit(s.org.id, s.member.name, "reminders.sent", `${n} reminders`);
  revalidatePath("/app", "layout");
  redirect(`/app/outbox?sent=${n}`);
}

// ---------------------------------------------------------------- library

export async function addQuestionAction(formData: FormData) {
  const s = await admin();
  const theme = str(formData, "theme") as Theme;
  const kind = str(formData, "kind") as QuestionKind;
  const en = str(formData, "en");
  if (!en || !THEMES.includes(theme) || !(["scale5", "nps", "single", "multi", "text"] as QuestionKind[]).includes(kind)) redirect("/app/questions?error=1");
  const options = str(formData, "options")
    .split(/\n|,/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => ({ en: x }));
  await getStore().insert("questions", [
    {
      id: uid(),
      orgId: s.org.id,
      theme,
      kind,
      text: str(formData, "hi") ? { en, hi: str(formData, "hi") } : { en },
      options: kind === "single" || kind === "multi" ? options : null,
      isLibrary: false,
    },
  ]);
  revalidatePath("/app/questions");
}

// ---------------------------------------------------------------- people

/** CSV columns: email,name,department,location,manager_email,joined_on,external_ref */
export async function importCsvAction(formData: FormData) {
  const s = await admin();
  let text = str(formData, "csv");
  const file = formData.get("file");
  if (file && typeof file === "object" && "text" in file && (file as File).size > 0) text = await (file as File).text();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) redirect("/app/people?imported=0");
  const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const hasHeader = header.includes("email");
  const cols = hasHeader ? header : ["email", "name", "department", "location", "manager_email", "joined_on", "external_ref"];
  const rows = (hasHeader ? lines.slice(1) : lines).map((l) => {
    const cells = l.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
    return Object.fromEntries(cols.map((c, i) => [c, cells[i] ?? ""]));
  });
  const store = getStore();
  const people = await store.all("people", { orgId: s.org.id });
  const byEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));
  let created = 0;
  let updated = 0;
  let skipped = 0;
  for (const r of rows) {
    const email = (r.email ?? "").toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !r.name) {
      skipped++;
      continue;
    }
    const joined = /^\d{4}-\d{2}-\d{2}$/.test(r.joined_on ?? "") ? r.joined_on : istDay();
    const existing = byEmail.get(email);
    const patch: Partial<Person> = {
      name: r.name,
      department: r.department || "Unassigned",
      location: r.location || "Unassigned",
      joinedOn: joined,
      ...(r.external_ref && { externalRef: r.external_ref }),
      active: true,
    };
    if (existing) {
      await store.update("people", existing.id, patch);
      updated++;
    } else {
      const p: Person = { id: uid(), orgId: s.org.id, externalRef: null, email, managerPersonId: null, lastWorkingDate: null, ...(patch as Omit<Person, "id" | "orgId" | "email" | "externalRef" | "managerPersonId" | "lastWorkingDate">) };
      await store.insert("people", [p]);
      byEmail.set(email, p);
      created++;
    }
  }
  // Second pass: managers by email.
  for (const r of rows) {
    const me = byEmail.get((r.email ?? "").toLowerCase());
    const mgr = r.manager_email ? byEmail.get(r.manager_email.toLowerCase()) : undefined;
    if (me && mgr && me.id !== mgr.id) await store.update("people", me.id, { managerPersonId: mgr.id });
  }
  await audit(s.org.id, s.member.name, "people.imported", `${created} new, ${updated} updated, ${skipped} skipped`);
  revalidatePath("/app/people");
  redirect(`/app/people?created=${created}&updated=${updated}&skipped=${skipped}`);
}

// ---------------------------------------------------------------- actions / you said, we did

export async function createActionItem(formData: FormData) {
  const s = await admin();
  const rawType = str(formData, "groupType") as ActionItem["groupType"];
  const groupType = GROUP_TYPES.includes(rawType) ? rawType : "company";
  const rawTheme = str(formData, "theme") as Theme;
  const item: ActionItem = {
    id: uid(),
    orgId: s.org.id,
    title: str(formData, "title") || "Untitled action",
    theme: THEMES.includes(rawTheme) ? rawTheme : null,
    groupType,
    groupValue: groupType === "company" ? null : str(formData, "groupValue") || null,
    ownerName: str(formData, "ownerName"),
    dueOn: str(formData, "dueOn") || null,
    status: "open",
    published: false,
    body: "",
    publishedAt: null,
    createdAt: new Date().toISOString(),
  };
  await getStore().insert("actions", [item]);
  revalidatePath("/app/actions");
}

export async function updateActionItem(formData: FormData) {
  const s = await admin();
  const store = getStore();
  const id = str(formData, "id");
  const item = await store.get("actions", id);
  if (!item || item.orgId !== s.org.id) return;
  const intent = str(formData, "intent");
  if (intent === "publish") {
    await store.update("actions", id, { published: true, body: str(formData, "body") || item.body || item.title, publishedAt: new Date().toISOString() });
  } else if (intent === "unpublish") {
    await store.update("actions", id, { published: false });
  } else if (intent === "status") {
    const status = str(formData, "status") as ActionItem["status"];
    if (ACTION_STATUS.includes(status)) await store.update("actions", id, { status });
  }
  revalidatePath("/app", "layout");
}

// ---------------------------------------------------------------- settings

export async function updateSettings(formData: FormData) {
  const s = await admin();
  const threshold = Math.max(MIN_THRESHOLD, Math.min(50, Number(str(formData, "threshold")) || 5));
  const reminderDays = str(formData, "reminderDays")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0 && n < 30)
    .slice(0, 4);
  await getStore().update("organisations", s.org.id, {
    threshold,
    protectBySubtraction: formData.get("protectBySubtraction") === "on",
    languages: formData.get("hindi") === "on" ? ["en", "hi"] : ["en"],
    reminderDays: reminderDays.length ? reminderDays : [2, 4],
    retentionYears: Math.max(1, Math.min(10, Number(str(formData, "retentionYears")) || 3)),
  });
  await audit(s.org.id, s.member.name, "settings.updated", `threshold ${threshold}`);
  revalidatePath("/app", "layout");
  redirect("/app/settings?saved=1");
}

export interface KeyState {
  raw?: string;
  name?: string;
  error?: string;
}

export async function createKeyAction(_prev: KeyState, formData: FormData): Promise<KeyState> {
  const s = await admin();
  const { raw, key } = await createApiKey(s.org.id, str(formData, "name"));
  await audit(s.org.id, s.member.name, "api_key.created", key.prefix);
  revalidatePath("/app/settings");
  return { raw, name: key.name };
}

export async function revokeKeyAction(formData: FormData) {
  const s = await admin();
  await revokeApiKey(s.org.id, str(formData, "id"));
  await audit(s.org.id, s.member.name, "api_key.revoked", str(formData, "id"));
  revalidatePath("/app/settings");
}

export async function runJobsAction() {
  const s = await admin();
  const r = await runDailyJobs(undefined, s.org.id);
  await audit(s.org.id, s.member.name, "jobs.run", JSON.stringify(r));
  revalidatePath("/app", "layout");
  redirect(`/app/settings?jobs=${encodeURIComponent(JSON.stringify(r))}`);
}

export async function resetDemoAction() {
  await admin();
  const store = getStore();
  if (store.mode !== "local" || !store.reset) return;
  await store.reset();
  revalidatePath("/", "layout");
  redirect("/app?reset=1");
}

// ---------------------------------------------------------------- answering (public)

export async function submitAnswersAction(token: string, values: Record<string, AnswerValue>) {
  // No revalidatePath here: the app pages are dynamic anyway, and revalidating would re-render this
  // answer page on the server as "already answered" before the person sees the thank-you screen.
  return submitAnswers(token, values);
}
