import { Footer, Wordmark } from "@/components/Brand";
import { Avatar } from "@/components/Avatar";
import { data } from "@/lib/data";
import { DEMO_PEOPLE } from "@/lib/data/seed";
import { IconArrow, IconDesk, IconKey, IconPlan, IconScan } from "@/components/Icons";

export const metadata = { title: "Demo sign-in" };
export const dynamic = "force-dynamic";

const ROLES = [
  { role: "employee", icon: IconDesk, title: "Employee", body: "Book office days on the map, sit with your team, book rooms, invite a guest." },
  { role: "office_manager", icon: IconPlan, title: "Office manager", body: "Edit the floor plan, set the cutoff and capacity, run the front desk, see analytics." },
  { role: "front_desk", icon: IconScan, title: "Front desk", body: "Scan visitor passes with the phone camera, check guests in and out, register walk-ins." },
  { role: "admin", icon: IconKey, title: "Admin", body: "Everything above, plus visitor retention, API keys for Atlas and the webhook log." },
] as const;

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "";
  const people = await Promise.all(ROLES.map((r) => data.getPerson(DEMO_PEOPLE[r.role])));
  return (
    <div className="auth">
      <div className="auth-inner">
        <div className="stack-lg fade-in">
          <Wordmark size={18} />
          <h1>Pick a seat.<br /><span className="muted">Any role works.</span></h1>
          <p className="secondary" style={{ fontSize: 16, lineHeight: 1.6, maxWidth: 440 }}>
            This is a working demo of Neelgiri Labs, a fictional 30-person company in Indiranagar, Bengaluru, with two floors, 40 desks and five rooms. What you do is saved on this machine only.
          </p>
          <p className="tiny muted mono">REAL SIGN-IN ARRIVES WITH SUPABASE AUTH. SEE THE README.</p>
        </div>
        <div className="roles">
          {ROLES.map((r, i) => {
            const p = people[i];
            return (
              <form key={r.role} action="/api/auth/demo" method="post">
                <input type="hidden" name="role" value={r.role} />
                {safeNext && <input type="hidden" name="next" value={safeNext} />}
                <button className="role" style={{ animationDelay: `${80 + i * 70}ms` }} type="submit">
                  <span className="role-ico"><r.icon /></span>
                  <span className="stack-sm" style={{ gap: 4 }}>
                    <span className="row between" style={{ flexWrap: "wrap", gap: 6 }}>
                      <b style={{ fontSize: 15, fontWeight: 600, fontFamily: "var(--font-head)", letterSpacing: "-0.015em" }}>{r.title}</b>
                      {p && <span className="row tiny muted"><Avatar name={p.name} hue={p.hue} /> {p.name}</span>}
                    </span>
                    <span className="small secondary">{r.body}</span>
                  </span>
                  <span className="role-go"><IconArrow /></span>
                </button>
              </form>
            );
          })}
        </div>
      </div>
      <Footer />
    </div>
  );
}
