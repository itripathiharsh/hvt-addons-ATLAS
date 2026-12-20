import { requirePerson, MANAGER_ROLES, ADMIN_ROLES } from "@/lib/session";
import { Settings } from "./Settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const me = await requirePerson(MANAGER_ROLES);
  return <Settings isAdmin={ADMIN_ROLES.includes(me.role)} />;
}
