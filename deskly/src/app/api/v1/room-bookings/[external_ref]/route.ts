import { data } from "@/lib/data";
import { apiKeyOrThrow, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ external_ref: string }> };

/** Atlas cancelled the meeting: free the room. */
export const DELETE = route<Ctx>(async (req, ctx) => {
  await apiKeyOrThrow(req);
  const { external_ref } = await ctx.params;
  const cancelled = await data.cancelRoomByExternalRef(decodeURIComponent(external_ref));
  return json({ cancelled: cancelled.length, external_ref: decodeURIComponent(external_ref) });
});
