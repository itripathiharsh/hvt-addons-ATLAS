import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getStore } from "./db";
import type { Membership, Organisation, Role } from "./db/types";
import { hmac, safeEqual } from "./util";

const COOKIE = "pulse_session";

export interface Session {
  member: Membership;
  org: Organisation;
}

export const sign = (memberId: string) => `${memberId}.${hmac(`session:${memberId}`).slice(0, 40)}`;

export function verify(value: string | undefined): string | null {
  if (!value) return null;
  const i = value.lastIndexOf(".");
  if (i < 1) return null;
  const id = value.slice(0, i);
  return safeEqual(sign(id), value) ? id : null;
}

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const id = verify(jar.get(COOKIE)?.value);
  if (!id) return null;
  const store = getStore();
  const member = await store.get("memberships", id);
  if (!member) return null;
  const org = await store.get("organisations", member.orgId);
  return org ? { member, org } : null;
}

export async function requireSession(roles?: Role[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/demo");
  if (roles && !roles.includes(s.member.role)) redirect(homeFor(s.member.role));
  return s;
}

export function homeFor(role: Role) {
  if (role === "employee") return "/app/feed";
  if (role === "manager") return "/app/team";
  return "/app";
}

export async function setSession(memberId: string) {
  const jar = await cookies();
  jar.set(COOKIE, sign(memberId), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

export const canAdmin = (r: Role) => r === "owner" || r === "admin";
export const canSeeCompany = (r: Role) => r === "owner" || r === "admin" || r === "leadership";
