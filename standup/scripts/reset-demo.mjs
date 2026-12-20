// Deletes the local demo store; it is re-seeded on the next request.
import { rm } from "node:fs/promises";
import path from "node:path";
const file = path.resolve(process.cwd(), process.env.STANDUP_DATA_FILE || ".data/db.json");
await rm(file, { force: true });
console.log(`Removed ${file}. The demo re-seeds on the next request.`);
