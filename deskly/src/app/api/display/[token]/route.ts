import { data } from "@/lib/data";
import { body, json, route } from "@/lib/http";
import { DomainError } from "@/lib/domain";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ token: string }> };

/** The room kiosk: the display token in the URL is its only credential. */
export const GET = route<Ctx>(async (_req, ctx) => json(await data.roomDisplay((await ctx.params).token)));

export const POST = route<Ctx>(async (req, ctx) => {
  const { token } = await ctx.params;
  const b = await body<{ action: "book" | "checkin"; minutes?: number }>(req);
  if (b.action === "book") return json(await data.kioskBook(token, [15, 30, 60].includes(b.minutes ?? 0) ? b.minutes! : 30), 201);
  if (b.action === "checkin") return json(await data.kioskCheckIn(token));
  throw new DomainError("invalid", "Unknown action.", 400);
});
