import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { data } from "./data";
import type { Person, Role } from "./types";

export const SESSION_COOKIE = "dk_demo";

/** Demo sign-in: the cookie names a seeded person. Real auth (Supabase Auth) is not wired yet. */
export async function getSessionPerson(): Promise<Person | null> {
  const id = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const p = await data.getPerson(id);
  return p && p.active ? p : null;
}

export async function requirePerson(roles?: Role[]): Promise<Person> {
  const p = await getSessionPerson();
  if (!p) redirect("/signin");
  if (roles && !roles.includes(p.role)) redirect(p.role === "front_desk" ? "/app/front-desk" : "/app");
  return p;
}

export const ADMIN_ROLES: Role[] = ["owner", "admin"];
export const MANAGER_ROLES: Role[] = ["owner", "admin", "office_manager"];
export const FRONT_DESK_ROLES: Role[] = ["owner", "admin", "office_manager", "front_desk"];

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  office_manager: "Office manager",
  front_desk: "Front desk",
  employee: "Employee",
};
