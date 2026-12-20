import { data } from "@/lib/data";
import { DomainError } from "@/lib/domain";
import { apiKeyOrThrow, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Free rooms for a slot, for the "Book a room" picker on Atlas meetings. */
export const GET = route(async (req) => {
  await apiKeyOrThrow(req);
  const sp = req.nextUrl.searchParams;
  const startsAt = sp.get("starts_at");
  const endsAt = sp.get("ends_at");
  if (!startsAt || !endsAt) throw new DomainError("invalid", "starts_at and ends_at (ISO 8601) are required.", 400);
  const officeId = sp.get("office_id") ?? (await data.listOffices())[0].id;
  const minCapacity = Number(sp.get("min_capacity") ?? 1);
  if (!Number.isInteger(minCapacity) || minCapacity < 1) throw new DomainError("invalid", "min_capacity must be a whole number of seats (1 or more).", 400);
  const rooms = await data.availableRooms(officeId, startsAt, endsAt, minCapacity);
  return json({
    office_id: officeId,
    starts_at: new Date(startsAt).toISOString(),
    ends_at: new Date(endsAt).toISOString(),
    rooms: rooms.map((r) => ({ id: r.id, name: r.name, capacity: r.capacity, amenities: r.amenities })),
  });
});
