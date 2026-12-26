import { getDb } from "../lib/db";
import { seed } from "../lib/db/seed";
await seed(getDb()); console.log("Seeded"); process.exit(0);
