import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { requireViewer } from "@/lib/server/session";
import { isSupabaseConfigured } from "@/lib/store";
import { Avatar, Footer, Icon, Kbd, Mark } from "@/components/ui";
import { AppChrome, type NavGroup } from "@/components/nav";
import { formatDay, localParts, tzLabel } from "@/lib/time";
import { signOut } from "../actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const v = await requireViewer();
  const local = !isSupabaseConfigured();
  const teamIds = new Set(v.teams.map((t) => t.id));
  const openBlockers = v.db.blockers.filter((b) => teamIds.has(b.team_id) && b.status !== "resolved").length;
  const lp = localParts(v.now, v.person.timezone);
  const org = v.db.organisations.find((o) => o.id === v.person.org_id);
  const manages = v.canAdmin || v.teams.some((t) => t.lead_id === v.person.id);
  const sim = Boolean(v.db.meta.demo_clock) && local;
  const myTeam = v.readOnly ? null : v.teams.find((t) => v.db.team_members.some((m) => m.team_id === t.id && m.person_id === v.person.id))?.id ?? null;

  const groups: NavGroup[] = [
    {
      label: "Team",
      items: [
        { href: "/app/today", label: "Today", icon: "today", key: "T", keepTeam: true },
        { href: "/app/blockers", label: "Blockers", icon: "blockers", count: openBlockers, key: "B", keepTeam: true },
        { href: "/app/summary", label: "Summary", icon: "summary", key: "S", keepTeam: true },
        { href: "/app/history", label: "History", icon: "history", key: "H", keepTeam: true },
      ],
    },
    {
      label: "Workspace",
      items: [
        ...(manages ? [{ href: "/app/settings", label: "Teams & schedules", icon: "settings", key: "," }] : []),
        ...(v.canAdmin ? [{ href: "/app/settings/api", label: "API keys & webhooks", icon: "key", key: "A" }] : []),
        ...(local ? [{ href: "/app/outbox", label: "Outbox", icon: "inbox", key: "O" }] : []),
      ],
    },
  ].filter((g) => g.items.length);

  const sideTop = (
    <Link href="/app/today" className="ws" aria-label={`${org?.name ?? "Workspace"} home`}>
      <span className="ws-mark"><Mark size={24} /></span>
      <span className="col grow">
        <span className="ws-name trunc">{org?.name ?? "Workspace"}</span>
        <span className="ws-sub">{v.teams.length} team{v.teams.length === 1 ? "" : "s"} · Standup</span>
      </span>
    </Link>
  );

  const sideFoot = (
    <div className="me">
      <Avatar name={v.person.name} />
      <div className="col grow">
        <span className="me-name trunc">{v.person.name}</span>
        <span className="me-role trunc">{v.role} · {v.person.city}</span>
      </div>
      <form action={signOut}><button className="btn btn-ghost btn-sm btn-icon" aria-label="Switch role or sign out" title="Switch role / sign out"><Icon name="out" size={15} /></button></form>
    </div>
  );

  const topLeft = (
    <>
      <span className="hide-sm">{org?.name}</span>
      <span className="sep hide-sm">/</span>
      <b className="trunc">{formatDay(lp.day, { weekday: "short", day: "numeric", month: "short" })}</b>
    </>
  );

  const topRight = (
    <>
      {local ? (
        <Link href="/app/outbox" className={`clock-chip${sim ? " sim" : ""}`} title={sim ? "Demo clock is set. Change it on the Outbox page." : "Real time. Set a demo clock on the Outbox page."}>
          <span className="live" />
          {lp.hhmm} {tzLabel(v.person.timezone)}
          {sim && <span className="tag hide-sm">demo</span>}
        </Link>
      ) : (
        <span className="clock-chip"><span className="live" />{lp.hhmm} {tzLabel(v.person.timezone)}</span>
      )}
      <span className="hide-sm kbds t-3 t-xs" style={{ gap: 6 }}>
        {myTeam && <><Kbd>C</Kbd><span>check in</span></>}
      </span>
    </>
  );

  return (
    <Suspense>
      <AppChrome
        groups={groups}
        teams={v.teams.map((t) => ({ id: t.id, name: t.name }))}
        checkinTeam={myTeam}
        demo={local}
        sideTop={sideTop}
        sideFoot={sideFoot}
        topLeft={topLeft}
        topRight={topRight}
        footer={<Footer />}
      >
        {children}
      </AppChrome>
    </Suspense>
  );
}
