/**
 * Atlas API v1 handlers. Plain (Request) => Response so they can be tested without Next.
 * Auth: Authorization: Bearer pu_live_…  Every number returned has the threshold applied.
 */
import { authenticate } from "./apikeys";
import { getStore } from "./db";
import type { Organisation, Person } from "./db/types";
import { breakdown, latestPeriod, surveysForPeriod, trend, whatChanged } from "./results";
import { appLinksFor, audit, responseRate, triggerExit, triggerOnboarding } from "./surveys";
import { THEME_LABEL } from "./library";
import { effectiveThreshold } from "./anonymity";
import { addMonths, istDay, uid } from "./util";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const error = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

type Authed = { org: Organisation };

async function withAuth(req: Request, fn: (ctx: Authed) => Promise<Response>): Promise<Response> {
  try {
    const auth = await authenticate(req.headers.get("authorization"));
    if (!auth) return error(401, "unauthorized", "Send Authorization: Bearer pu_live_… with an active Pulse API key.");
    return await fn({ org: auth.org });
  } catch (e) {
    console.error(e);
    return error(500, "server_error", "Something went wrong on our side.");
  }
}

const baseUrl = (req: Request) => (process.env.PULSE_BASE_URL || new URL(req.url).origin).replace(/\/$/, "");
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));

export function getMe(req: Request) {
  return withAuth(req, async ({ org }) =>
    json({
      product: "pulse",
      org: { id: org.id, name: org.name },
      threshold: effectiveThreshold(org),
      languages: org.languages,
      api_version: "v1",
    }),
  );
}

export function putPerson(req: Request, externalRef: string) {
  return withAuth(req, async ({ org }) => {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return error(400, "bad_json", "Body must be JSON.");
    }
    const ref = decodeURIComponent(externalRef).trim();
    if (!ref || ref.length > 128) return error(400, "bad_ref", "external_ref is required.");
    const store = getStore();
    const people = await store.all("people", { orgId: org.id });
    const existing = people.find((p) => p.externalRef === ref);
    const str = (k: string, max = 200) => (typeof body[k] === "string" ? (body[k] as string).trim().slice(0, max) : undefined);
    const email = str("email");
    const name = str("name");
    if (!existing && (!email || !name)) return error(422, "missing_fields", "email and name are required for a new person.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return error(422, "bad_email", "email is not valid.");
    if (body.joined_on !== undefined && !isDay(body.joined_on)) return error(422, "bad_date", "joined_on must be YYYY-MM-DD.");
    const managerRef = str("manager_ref");
    const manager = managerRef ? people.find((p) => p.externalRef === managerRef) : undefined;
    const patch: Partial<Person> = {
      ...(email && { email }),
      ...(name && { name }),
      ...(str("department") !== undefined && { department: str("department") || "Unassigned" }),
      ...(str("location") !== undefined && { location: str("location") || "Unassigned" }),
      ...(managerRef !== undefined && { managerPersonId: manager?.id ?? null }),
      ...(isDay(body.joined_on) && { joinedOn: body.joined_on }),
      ...(typeof body.active === "boolean" && { active: body.active }),
    };
    if (existing) {
      const updated = await store.update("people", existing.id, patch);
      return json({ person: publicPerson(updated!), created: false });
    }
    const person: Person = {
      id: uid(),
      orgId: org.id,
      externalRef: ref,
      email: email!,
      name: name!,
      department: "Unassigned",
      location: "Unassigned",
      managerPersonId: null,
      joinedOn: istDay(),
      active: true,
      lastWorkingDate: null,
      ...patch,
    };
    await store.insert("people", [person]);
    await audit(org.id, "api", "person.created", ref);
    return json({ person: publicPerson(person), created: true }, 201);
  });
}

const publicPerson = (p: Person) => ({
  external_ref: p.externalRef,
  email: p.email,
  name: p.name,
  department: p.department,
  location: p.location,
  joined_on: p.joinedOn,
  active: p.active,
});

async function findByRef(orgId: string, ref: unknown) {
  if (typeof ref !== "string" || !ref) return null;
  return (await getStore().all("people", { orgId, externalRef: ref }))[0] ?? null;
}

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function postOnboarding(req: Request) {
  return withAuth(req, async ({ org }) => {
    const body = await readBody(req);
    if (!body) return error(400, "bad_json", "Body must be JSON.");
    const person = await findByRef(org.id, body.external_ref);
    if (!person) return error(404, "unknown_person", "Sync this person first with PUT /api/v1/people/:external_ref.");
    const joinedOn = isDay(body.joined_on) ? body.joined_on : person.joinedOn;
    if (joinedOn !== person.joinedOn) await getStore().update("people", person.id, { joinedOn });
    const checkins = await triggerOnboarding(org.id, person, joinedOn);
    return json({ external_ref: person.externalRef, joined_on: joinedOn, checkins });
  });
}

export function postExit(req: Request) {
  return withAuth(req, async ({ org }) => {
    const body = await readBody(req);
    if (!body) return error(400, "bad_json", "Body must be JSON.");
    if (!isDay(body.last_working_date)) return error(422, "bad_date", "last_working_date must be YYYY-MM-DD.");
    const person = await findByRef(org.id, body.external_ref);
    if (!person) return error(404, "unknown_person", "Sync this person first with PUT /api/v1/people/:external_ref.");
    const r = await triggerExit(org.id, person, body.last_working_date);
    // Atlas may show "sent / answered" — never the answers.
    return json({ external_ref: person.externalRef, ...r });
  });
}

export function getSummary(req: Request) {
  return withAuth(req, async ({ org }) => {
    const url = new URL(req.url);
    const asked = url.searchParams.get("period");
    if (asked && !/^\d{4}-\d{2}$/.test(asked)) return error(422, "bad_period", "period must be YYYY-MM.");
    const period = asked || (await latestPeriod(org.id));
    if (!period) return json({ period: null, threshold: effectiveThreshold(org), enps: null, enps_trend: [], response_rate: null, themes: [], departments: [] });
    const surveys = await surveysForPeriod(org.id, period);
    const ids = surveys.map((s) => s.id);
    const prevIds = (await surveysForPeriod(org.id, addMonths(period, -1))).map((s) => s.id);
    const [now, before, tr, rate, movers] = await Promise.all([
      breakdown(org.id, ids, "department"),
      breakdown(org.id, prevIds, "department"),
      trend(org.id, period, 6),
      responseRate(org.id, ids),
      whatChanged(org.id, period),
    ]);
    const themes = now.overall.ok
      ? now.overall.themes.map((t) => {
          const old = before.overall.ok ? before.overall.themes.find((x) => x.theme === t.theme) : undefined;
          return { theme: t.theme, label: THEME_LABEL[t.theme], score: t.score, delta: old ? t.score - old.score : null };
        })
      : [];
    const top = movers[0];
    return json({
      period,
      threshold: now.threshold,
      shown: now.overall.ok,
      responses: now.overall.ok ? now.overall.n : null,
      enps: now.overall.ok ? (now.overall.enps?.score ?? null) : null,
      enps_trend: tr.map((p) => ({ period: p.period, enps: p.enps })),
      response_rate: ids.length ? rate.rate : null,
      themes,
      departments: now.columns.map((c) =>
        c.hidden ? { name: c.group, score: null, enps: null, n: null, hidden: c.hidden } : { name: c.group, score: c.engagement, enps: c.enps, n: c.n },
      ),
      biggest_mover: top
        ? { theme: top.theme, label: top.theme === "enps" ? "eNPS" : THEME_LABEL[top.theme], group: top.group, delta: top.delta, score: top.now }
        : null,
    });
  });
}

export function getOpenSurveys(req: Request) {
  return withAuth(req, async ({ org }) => {
    const ref = new URL(req.url).searchParams.get("person");
    if (!ref) return error(422, "missing_person", "Pass ?person=:external_ref.");
    const person = await findByRef(org.id, ref);
    if (!person) return json([]);
    const links = await appLinksFor(org.id, person.id);
    const base = baseUrl(req);
    return json(
      links.map(({ survey, token }) => ({
        survey_id: survey.id,
        title: survey.title,
        kind: survey.kind,
        closes_at: survey.closesAt,
        anonymous: survey.anonymous,
        answer_url: `${base}/a/${token}`,
      })),
    );
  });
}
