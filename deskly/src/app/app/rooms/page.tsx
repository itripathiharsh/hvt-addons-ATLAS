import { requirePerson } from "@/lib/session";
import { data } from "@/lib/data";
import { istDay } from "@/lib/time";
import { RoomsBoard } from "./RoomsBoard";

export const metadata = { title: "Rooms" };

export default async function RoomsPage() {
  const me = await requirePerson();
  await data.tickJobs();
  return <RoomsBoard meId={me.id} initialDay={istDay()} />;
}
