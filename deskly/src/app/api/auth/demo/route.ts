import { NextResponse, type NextRequest } from "next/server";
import { DEMO_PEOPLE } from "@/lib/data/seed";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const role = String(form?.get("role") ?? req.nextUrl.searchParams.get("role") ?? "employee") as keyof typeof DEMO_PEOPLE;
  const id = DEMO_PEOPLE[role] ?? DEMO_PEOPLE.employee;
  const next = String(form?.get("next") ?? "");
  // Only same-site relative paths (e.g. back to a desk's QR check-in page).
  const dest = next.startsWith("/") && !next.startsWith("//") ? next : role === "front_desk" ? "/app/front-desk" : "/app";
  const res = NextResponse.redirect(new URL(dest, req.url), 303);
  res.cookies.set(SESSION_COOKIE, id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
