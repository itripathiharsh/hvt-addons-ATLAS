import { requirePerson, MANAGER_ROLES } from "@/lib/session";
import { FloorEditor } from "./Editor";

export const metadata = { title: "Floor plan" };

export default async function FloorPlanPage() {
  await requirePerson(MANAGER_ROLES);
  return <FloorEditor />;
}
