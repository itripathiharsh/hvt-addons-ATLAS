import { data } from "@/lib/data";
import { DomainError } from "@/lib/domain";
import { apiKeyOrThrow, body, json, route } from "@/lib/http";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Atlas books a room for a meeting. Re-sending the same external_ref moves the
 * existing booking (meeting edited) instead of creating a second one.
 * Overlaps are rejected with 409 room_taken.
 */
export const POST = route<Ctx>(async (req, ctx) => {
  await apiKeyOrThrow(req);
  const { id } = await ctx.params;
  const b = await body<{ title?: string; starts_at?: string; ends_at?: string; organiser_ref?: string; attendees_refs?: string[]; external_ref?: string }>(req);
  if (!b.starts_at || !b.ends_at) throw new DomainError("invalid", "starts_at and ends_at are required.", 400);
  if (!b.organiser_ref) throw new DomainError("invalid", "organiser_ref (Atlas profile id) is required.", 400);
  const organiser = await data.personByRef(b.organiser_ref);
  if (!organiser) throw new DomainError("not_found", "organiser_ref is not in Deskly yet. Sync the roster with PUT /api/v1/people/:external_ref first.", 404);
  if (b.attendees_refs !== undefined && (!Array.isArray(b.attendees_refs) || b.attendees_refs.some((x) => typeof x !== "string")))
    throw new DomainError("invalid", "attendees_refs must be an array of Atlas profile ids.", 400);
  const before = b.external_ref ? await data.roomBookingByRef(b.external_ref) : undefined;
  const booking = await data.bookRoom({
    roomId: id,
    personId: organiser.id,
    title: b.title ?? "Meeting",
    startsAt: b.starts_at,
    endsAt: b.ends_at,
    // Stored as Deskly person ids, so attendees can check the room in; unknown refs are skipped.
    attendees: (await Promise.all((b.attendees_refs ?? []).map((r) => data.personByRef(r)))).filter((p) => !!p).map((p) => p!.id),
    externalRef: b.external_ref ?? null,
  });
  return json({ booking: { id: booking.id, room_id: booking.room_id, title: booking.title, starts_at: booking.starts_at, ends_at: booking.ends_at, status: booking.status, external_ref: booking.external_ref }, updated: !!before }, before ? 200 : 201);
});
