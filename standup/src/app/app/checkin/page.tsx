import { redirect } from "next/navigation";
import { pickTeam, requireViewer } from "@/lib/server/session";
import { findCheckin, membersOf } from "@/lib/domain/checkins";
import { answerProps } from "@/lib/server/answer";
import { localParts } from "@/lib/time";
import { AnswerForm } from "@/components/answer-form";
import { Empty } from "@/components/ui";

export const metadata = { title: "Check in" };

export default async function InAppCheckin({ searchParams }: { searchParams: Promise<{ team?: string }> }) {
  const sp = await searchParams;
  const v = await requireViewer();
  const team = pickTeam(v, sp.team);
  if (!team || !membersOf(v.db, team.id).some((m) => m.id === v.person.id)) return <div className="card"><Empty title="You're not a member of this team" icon="users" /></div>;
  const day = localParts(v.now, v.person.timezone).day;
  const c = findCheckin(v.db, team.id, v.person.id, day);
  if (!c) redirect(`/app/today?team=${team.id}`);
  if (c.status === "skipped") return <div className="card"><Empty title="You're off today" icon="sun">{c.skip_reason}. No prompt, and you're not counted.</Empty></div>;
  return (
    <div className="content-narrow" style={{ paddingBottom: 96 }}>
      <AnswerForm {...answerProps(v.db, c, v.now, { doneHref: `/app/today?team=${team.id}` })} inApp />
    </div>
  );
}
