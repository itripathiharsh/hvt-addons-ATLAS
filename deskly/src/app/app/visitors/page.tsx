import { requirePerson } from "@/lib/session";
import { data } from "@/lib/data";
import { istDay } from "@/lib/time";
import { VisitorsBoard } from "./VisitorsBoard";

export const metadata = { title: "Visitors" };

export default async function VisitorsPage() {
  await requirePerson();
  const org = await data.getOrg();
  return <VisitorsBoard today={istDay()} retentionDays={org.visitor_retention_days} />;
}
