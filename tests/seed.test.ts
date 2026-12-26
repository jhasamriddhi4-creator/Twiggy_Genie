import { test, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { seed } from "../lib/db/seed";

const db = drizzle(new PGlite());
const n = async (q: string) => Number((await db.execute(sql.raw(`select count(*) n from ${q}`))).rows[0].n);
beforeAll(async () => { await migrate(db, { migrationsFolder: "drizzle" }); await seed(db); await seed(db); }, 60000);

test("seeds all rows once", async () => {
  expect(await n("restaurants")).toBe(120);
  expect(await n("dishes")).toBe(3000);
  expect(await n("restaurants where not is_open")).toBe(9);
});
test("no jain-friendly dish is egg or nonveg", async () => {
  expect(await n("dishes where jain_friendly and veg_type <> 'veg'")).toBe(0);
});
test("database rejects a zero quantity", async () => {
  await expect(db.execute(sql`insert into cart_items values (gen_random_uuid(), 'D0001', 0)`)).rejects.toThrow();
});
