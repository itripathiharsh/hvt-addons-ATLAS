import { requireSession } from "@/lib/auth";
import { getStore } from "@/lib/db";
import { ByHvt, Wordmark } from "@/components/ui";
import { CommandPalette, Crumb, MobileNav, SearchButton, SideNav, TopSearch, WorkspaceSwitcher } from "@/components/Nav";
import { IconLock, IconLogout } from "@/components/icons";
import { signOut } from "../actions";
import { effectiveThreshold } from "@/lib/anonymity";
import Link from "next/link";

export const dynamic = "force-dynamic";

const ROLE_LABEL = { owner: "Owner", admin: "HR admin", leadership: "Leadership", manager: "Manager", employee: "Employee" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { member, org } = await requireSession();
  const local = getStore().mode === "local";
  const initials = member.name.split(" ").map((x) => x[0]).join("").slice(0, 2);
  const threshold = effectiveThreshold(org);
  return (
    <div className="shell">
      <aside className="sidebar">
        <WorkspaceSwitcher org={org.name} role={ROLE_LABEL[member.role]} local={local} />
        <SearchButton />
        <SideNav role={member.role} local={local} />
        <div className="sidebar-foot">
          <div className="side-note">
            <IconLock />
            <span>Groups under {threshold} responses are always hidden, for every filter.</span>
          </div>
          <div className="whoami">
            <span className="avatar">{initials}</span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 500, fontSize: 13, lineHeight: 1.25 }}>{member.name}</div>
              <div className="muted" style={{ fontSize: 11.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{member.title}</div>
            </div>
            <form action={signOut}>
              <button className="btn btn-ghost btn-sm" title="Sign out" aria-label="Sign out"><IconLogout /></button>
            </form>
          </div>
        </div>
      </aside>
      <div className="main">
        <div className="topbar">
          <div className="row" style={{ gap: 12, minWidth: 0 }}>
            <Link href="/" className="show-sm" aria-label="Pulse home"><Wordmark size={14} /></Link>
            <Crumb org={org.name} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            {local && <span className="badge hide-sm">Fictional demo company</span>}
            <span className="badge badge-rose">{ROLE_LABEL[member.role]}</span>
            <TopSearch />
          </div>
        </div>
        <MobileNav role={member.role} local={local} />
        <main className="content">{children}</main>
        <ByHvt />
      </div>
      <CommandPalette role={member.role} local={local} />
    </div>
  );
}
