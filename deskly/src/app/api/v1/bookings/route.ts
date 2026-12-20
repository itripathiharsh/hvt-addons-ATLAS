import { data } from "@/lib/data";
import { DomainError } from "@/lib/domain";
import { apiKeyOrThrow, json, route } from "@/lib/http";
import { addDays, istDay } from "@/lib/time";

export const dynamic = "force-dynamic";

/** Desk days for one person, for Atlas Attendance ("Planned: office") and Calendar. */
export const GET = route(async (req) => {
  await apiKeyOrThrow(req);
  const sp = req.nextUrl.searchParams;
  const person = sp.get("person");
  if (!person) throw new DomainError("invalid", "person (the Atlas external_ref) is required.", 400);
  const from = sp.get("from") ?? istDay();
  const to = sp.get("to") ?? addDays(from, 13);
  if (![from, to].every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))) throw new DomainError("invalid", "from and to are YYYY-MM-DD (IST).", 400);
  return json({ person, from, to, timezone: "Asia/Kolkata", bookings: await data.bookingsForRef(person, from, to) });
});
