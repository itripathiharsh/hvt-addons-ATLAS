// Runs the scheduler once against a running Standup server (local or deployed).
//   npm run scheduler                       → http://localhost:3105
//   STANDUP_URL=https://… CRON_SECRET=… npm run scheduler
const base = (process.env.STANDUP_URL || "http://localhost:3105").replace(/\/$/, "");
const headers = process.env.CRON_SECRET ? { Authorization: `Bearer ${process.env.CRON_SECRET}` } : {};
const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers });
const body = await res.json().catch(() => ({}));
if (!res.ok) {
  console.error(`Scheduler failed: ${res.status}`, body);
  process.exit(1);
}
console.log(`prompted ${body.prompted.length} · skipped ${body.skipped.length} · summaries ${body.summaries.length} · webhooks ${body.webhooks_sent}`);
for (const p of body.prompted) console.log(`  → ${p.person} (${p.team}) at ${p.local} local`);
for (const s of body.skipped) console.log(`  ↷ ${s.person} (${s.team}): ${s.reason}`);
for (const s of body.summaries) console.log(`  ✉ digest for ${s.team} ${s.day}`);
