import { requirePerson } from "@/lib/session";
import { data } from "@/lib/data";
import { addDays, istDay, isWeekend, weekStart } from "@/lib/time";
import { DeskPlanner } from "./DeskPlanner";

export const metadata = { title: "Desks" };

export default async function DesksPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const me = await requirePerson();
  await data.tickJobs();
  const sp = await searchParams;
  const today = istDay();
  let day = sp.day && /^\d{4}-\d{2}-\d{2}$/.test(sp.day) ? sp.day : today;
  while (isWeekend(day)) day = addDays(day, 1);
  const office = (await data.listOffices())[0];
  const from = isWeekend(today) ? addDays(weekStart(today), 7) : weekStart(today);
  return (
    <DeskPlanner me={{ id: me.id, name: me.name, team: me.team }} from={from} initialDay={day}
      sub={`${office.name} · check in between ${office.checkin_opens} and ${office.checkin_cutoff} IST, or the desk is released for someone else`} />
  );
}
