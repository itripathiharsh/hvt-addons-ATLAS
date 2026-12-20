import type { Role } from "@/lib/types";

export type NavIconKey = "home" | "desk" | "room" | "guest" | "scan" | "plan" | "chart" | "key" | "sliders" | "mail";
export type NavItem = { href: string; label: string; icon: NavIconKey; hint?: string };
export type NavGroup = { label: string | null; items: NavItem[] };

const MANAGERS: Role[] = ["owner", "admin", "office_manager"];

/** Sidebar groups for a role (only routes that exist in src/app/app). */
export function navFor(role: Role): NavGroup[] {
  const groups: NavGroup[] = [];
  if (role !== "front_desk") {
    groups.push({
      label: null,
      items: [
        { href: "/app", label: "Home", icon: "home", hint: "G H" },
        { href: "/app/desks", label: "Desks", icon: "desk", hint: "G D" },
        { href: "/app/rooms", label: "Rooms", icon: "room", hint: "G R" },
        { href: "/app/visitors", label: "Visitors", icon: "guest", hint: "G V" },
      ],
    });
  }
  const office: NavItem[] = [];
  if (role !== "employee") office.push({ href: "/app/front-desk", label: "Front desk", icon: "scan", hint: "G F" });
  if (MANAGERS.includes(role)) {
    office.push({ href: "/app/floor-plan", label: "Floor plan", icon: "plan" }, { href: "/app/analytics", label: "Analytics", icon: "chart" });
  }
  if (office.length) groups.push({ label: "Office", items: office });
  const admin: NavItem[] = [];
  if (MANAGERS.includes(role)) admin.push({ href: "/app/settings", label: "Settings", icon: "sliders" });
  admin.push({ href: "/app/outbox", label: MANAGERS.includes(role) ? "Outbox & webhooks" : "Emails", icon: "mail" });
  groups.push({ label: MANAGERS.includes(role) ? "Admin" : "You", items: admin });
  return groups;
}

export const flatNav = (role: Role) => navFor(role).flatMap((g) => g.items);
