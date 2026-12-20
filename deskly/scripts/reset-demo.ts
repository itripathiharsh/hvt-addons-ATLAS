/** Re-seed the local demo store (.data/db.json) for the current week. */
import { resetDb } from "../src/lib/data/store";

const db = resetDb();
console.log(`Demo reset: ${db.people.length} people, ${db.desks.length} desks, ${db.rooms.length} rooms, ${db.desk_bookings.length} desk bookings.`);
