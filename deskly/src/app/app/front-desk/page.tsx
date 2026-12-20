import { requirePerson, FRONT_DESK_ROLES } from "@/lib/session";
import { data } from "@/lib/data";
import { FrontDesk } from "./FrontDesk";

export const metadata = { title: "Front desk" };

export default async function FrontDeskPage() {
  const me = await requirePerson(FRONT_DESK_ROLES);
  const [people, offices] = await Promise.all([data.listPeople(), data.listOffices()]);
  const office = offices.find((o) => o.id === me.office_id) ?? offices[0];
  return <FrontDesk officeName={office.name} people={people.map((p) => ({ id: p.id, name: p.name, team: p.team }))} />;
}
