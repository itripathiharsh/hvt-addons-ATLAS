import { data } from "@/lib/data";
import { apiKeyOrThrow, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const k = await apiKeyOrThrow(req);
  const offices = await data.listOffices();
  return json({
    product: "deskly",
    api_version: "v1",
    organisation: { id: k.org.id, name: k.org.name },
    key: k.key,
    offices: offices.map((o) => ({ id: o.id, name: o.name, city: o.city, timezone: "Asia/Kolkata" })),
  });
});
