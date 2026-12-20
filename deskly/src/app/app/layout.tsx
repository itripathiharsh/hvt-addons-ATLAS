import { requirePerson, ROLE_LABEL, MANAGER_ROLES } from "@/lib/session";
import { AppShell } from "@/components/Shell";
import { Footer } from "@/components/Brand";
import { navFor } from "@/lib/nav";
import { data, dataMode } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requirePerson();
  const [org, offices] = await Promise.all([data.getOrg(), data.listOffices()]);
  const office = offices.find((o) => o.id === me.office_id) ?? offices[0];
  return (
    <AppShell
      groups={navFor(me.role)}
      me={{ name: me.name, hue: me.hue, role: me.role, roleLabel: ROLE_LABEL[me.role], team: me.team, isManager: MANAGER_ROLES.includes(me.role) }}
      org={{ name: org.name, office: office.name, city: office.city }}
      demo={dataMode === "local"}
    >
      {children}
      <Footer />
    </AppShell>
  );
}
