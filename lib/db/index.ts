import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
export function getDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const g = globalThis as { sql?: ReturnType<typeof postgres> };
  return drizzle((g.sql ??= postgres(url, { prepare: false, max: 5 })));
}
