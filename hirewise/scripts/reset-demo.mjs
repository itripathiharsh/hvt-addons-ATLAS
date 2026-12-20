// Deletes the local demo store so the next request re-seeds it with fresh, fictional data.
// Usage: npm run seed
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join(process.cwd(), '.data');
for (const f of ['db.json']) {
  const p = path.join(dir, f);
  if (fs.existsSync(p)) fs.rmSync(p);
}
const uploads = path.join(dir, 'uploads');
if (fs.existsSync(uploads)) fs.rmSync(uploads, { recursive: true, force: true });
console.log('Demo data cleared. It will be re-seeded on the next page load.');
