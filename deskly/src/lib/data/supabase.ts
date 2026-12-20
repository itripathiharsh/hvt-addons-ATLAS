/**
 * Partial Supabase adapter (service-role, server-side only).
 *
 * Implemented: the Atlas-facing API surface and the two booking writes, where
 * Postgres itself rejects double bookings (unique index 23505, EXCLUDE 23P01).
 * Everything else falls back to a 501 from data/index.ts. See README → "Not done".
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DomainError, validateRoomSlot } from "../domain";
import { sha256 } from "../crypto";
import { addDays, istDay } from "../time";
import type { BookDeskInput, BookRoomInput } from "./local";

let client: SupabaseClient | null = null;
function sb(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
  return client;
}

function fail(error: { code?: string; message: string } | null): never | void {
  if (!error) return;
  if (error.code === "23505") throw new DomainError("desk_taken", "That desk (or your day) is already booked.");
  if (error.code === "23P01") throw new DomainError("room_taken", "That room is already booked for an overlapping time.");
  throw new DomainError("db_error", error.message, 500);
}

export function supabaseAdapter() {
  return {
    async getOrg() {
      const { data, error } = await sb().from("organisations").select("*").limit(1).single();
      fail(error);
      return data;
    },
    async listOffices() {
      const { data, error } = await sb().from("offices").select("*").order("name");
      fail(error);
      return data ?? [];
    },
    async getPerson(id: string) {
      const { data, error } = await sb().from("people").select("*").eq("id", id).maybeSingle();
      fail(error);
      return data ?? undefined;
    },
    async listPeople() {
      const { data, error } = await sb().from("people").select("*").eq("active", true).order("name");
      fail(error);
      return data ?? [];
    },
    async verifyApiKey(raw: string) {
      if (!raw.startsWith("dk_live_")) return null;
      const { data } = await sb().from("api_keys").select("id,name,prefix,created_at,org_id,organisations(*)").eq("key_hash", sha256(raw)).is("revoked_at", null).maybeSingle();
      if (!data) return null;
      await sb().from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
      const { organisations, org_id: _o, ...key } = data as Record<string, unknown> & { organisations: unknown };
      return { key, org: organisations };
    },
    async bookDesk(input: BookDeskInput) {
      // Policy checks (week limit, capacity, zone reservations) run in the
      // deskly_book_desk() SQL function; the unique index is the last word.
      const { data, error } = await sb().rpc("deskly_book_desk", {
        p_person: input.personId,
        p_desk: input.deskId,
        p_day: input.day,
        p_half: input.half ?? "full",
        p_source: input.source ?? "web",
      });
      fail(error);
      return data;
    },
    async bookRoom(input: BookRoomInput) {
      validateRoomSlot(input.startsAt, input.endsAt);
      const { data, error } = await sb()
        .from("room_bookings")
        .insert({
          room_id: input.roomId,
          person_id: input.personId,
          title: input.title,
          starts_at: input.startsAt,
          ends_at: input.endsAt,
          attendees: input.attendees ?? [],
          external_ref: input.externalRef ?? null,
          status: input.checkInNow ? "checked_in" : "booked",
        })
        .select()
        .single();
      fail(error);
      return data;
    },
    async cancelRoomByExternalRef(ref: string) {
      const { data, error } = await sb().from("room_bookings").update({ status: "cancelled" }).eq("external_ref", ref).in("status", ["booked", "checked_in"]).select();
      fail(error);
      if (!data?.length) throw new DomainError("not_found", "No active room booking with that external_ref.", 404);
      return data;
    },
    async personByRef(ref: string) {
      const { data } = await sb().from("people").select("*").eq("external_ref", ref).maybeSingle();
      return data ?? undefined;
    },
    async upsertPersonByRef(ref: string, body: Record<string, unknown>) {
      const { data: org } = await sb().from("organisations").select("id").limit(1).single();
      const { data, error } = await sb()
        .from("people")
        .upsert({ org_id: org?.id, external_ref: ref, ...body }, { onConflict: "org_id,external_ref" })
        .select()
        .single();
      fail(error);
      return { person: data, created: false };
    },
    async bookingsForRef(ref: string, from: string, to: string) {
      const { data, error } = await sb()
        .from("desk_bookings")
        .select("day,half,status,checked_in_at,desks(code,floors(office_id,offices(name,city))),people!inner(external_ref)")
        .eq("people.external_ref", ref)
        .gte("day", from)
        .lte("day", to)
        .neq("status", "cancelled")
        .order("day");
      fail(error);
      return data ?? [];
    },
    async officeToday(officeId?: string) {
      const { data, error } = await sb().rpc("deskly_office_today", { p_office: officeId ?? null, p_day: istDay() });
      fail(error);
      return data;
    },
    async availableRooms(officeId: string, startsAt: string, endsAt: string, minCapacity = 1) {
      const { data, error } = await sb().rpc("deskly_rooms_available", { p_office: officeId, p_from: startsAt, p_to: endsAt, p_min_capacity: minCapacity });
      fail(error);
      return data ?? [];
    },
    async weekSummary(officeId: string, from: string, days: number) {
      const to = addDays(from, days - 1);
      const { data, error } = await sb().rpc("deskly_week_summary", { p_office: officeId, p_from: from, p_to: to });
      fail(error);
      return data ?? [];
    },
    async runJobs() {
      const { data, error } = await sb().rpc("deskly_run_jobs", { p_now: new Date().toISOString() });
      fail(error);
      return data;
    },
  };
}
