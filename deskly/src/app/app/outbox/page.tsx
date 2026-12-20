import { requirePerson, MANAGER_ROLES } from "@/lib/session";
import { Outbox } from "./Outbox";

export const metadata = { title: "Outbox" };

export default async function OutboxPage() {
  const me = await requirePerson();
  return <Outbox isManager={MANAGER_ROLES.includes(me.role)} />;
}
