import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionPerson } from "@/lib/session";
import { data } from "@/lib/data";
import { fmtDay, istDay } from "@/lib/time";
import { CheckInButton } from "@/app/app/parts";
import { Footer, Wordmark } from "@/components/Brand";

export const dynamic = "force-dynamic";
export const metadata = { title: "Desk check-in" };

/** Where a desk's QR sticker points. Scanning a free desk books and checks you in. */
export default async function DeskCheckIn({ params }: { params: Promise<{ deskId: string }> }) {
  const { deskId } = await params;
  const me = await getSessionPerson();
  if (!me) redirect(`/signin?next=${encodeURIComponent(`/checkin/${deskId}`)}`);
  const bundle = await data.getOfficeBundle();
  const desk = bundle.desks.find((d) => d.id === deskId && d.active);
  const zone = desk?.zone_id ? bundle.zones.find((z) => z.id === desk.zone_id) : undefined;
  const today = istDay();
  const mine = (await data.myBookings(me.id, today, today)).find((b) => b.status === "booked" || b.status === "checked_in");
  return (
    <div className="auth">
      <div style={{ width: "min(440px, 100%)", margin: "0 auto", padding: "40px 16px", display: "grid", gap: 20, alignContent: "center" }}>
        <Wordmark href="/app" />
        <div className="card stack-lg fade-in">
          {!desk ? <p>This desk sticker isn’t recognised. The desk may have been removed from the floor plan.</p> : (
            <>
              <div className="stack-sm">
                <span className="eyebrow">{zone?.name ?? "Desk"} · {fmtDay(today)}</span>
                <span className="mono" style={{ fontSize: 56, fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1 }}>{desk.code}</span>
              </div>
              <p className="secondary">
                {mine?.desk_id === desk.id
                  ? mine.status === "checked_in" ? "You’re checked in here for the day." : "This is your desk today. Check in to keep it."
                  : mine ? `You’re booked at ${mine.desk?.code} today. Change your booking first to sit here.` : "Not booked by you. If it’s free, checking in books it for today."}
              </p>
              {!(mine?.status === "checked_in") && !(mine && mine.desk_id !== desk.id) && <CheckInButton deskId={desk.id} big label={`Check in at ${desk.code}`} />}
              <Link className="btn btn-block" href="/app/desks">Open the map</Link>
            </>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
}
