import { count } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { dishes } from "@/lib/db/schema";
export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const [row] = await getDb().select({ dishes: count() }).from(dishes);
    return Response.json({ ok: true, ...row });
  } catch { return Response.json({ ok: false }, { status: 503 }); }
}
