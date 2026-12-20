import { data } from "@/lib/data";
import { apiKeyOrThrow, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** The "Office today" tile for Atlas CEO Command Centre and HR Operations. */
export const GET = route(async (req) => {
  await apiKeyOrThrow(req);
  return json(await data.officeToday(req.nextUrl.searchParams.get("office_id") ?? undefined));
});
