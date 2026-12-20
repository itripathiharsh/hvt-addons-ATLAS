import Link from "next/link";

export function SettingsTabs({ active }: { active: "teams" | "api" }) {
  return (
    <div className="seg">
      <Link href="/app/settings" className={active === "teams" ? "active" : ""}>Teams & schedules</Link>
      <Link href="/app/settings/api" className={active === "api" ? "active" : ""}>API keys & webhooks</Link>
    </div>
  );
}
