import { getDb } from "../../../lib/db";
import { authUser } from "../../../lib/domain/auth";
import { runGenie } from "../../../lib/genie";

export const maxDuration = 60;
export async function POST(req: Request) {
  const db = getDb();
  let me: string;
  try { me = await authUser(db, req.headers.get("authorization")); }
  catch { return new Response("Log in again", { status: 401 }); }
  const { messages } = await req.json();
  const result = await runGenie(db, me, messages);
  return result.toUIMessageStreamResponse({ onError: e => { console.error(e); return "Genie could not reply. Try again in a minute."; } });
}
