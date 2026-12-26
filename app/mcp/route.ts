import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getDb } from "../../lib/db";
import { authUser } from "../../lib/domain/auth";
import { buildServer } from "../../lib/mcp";

export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const db = getDb();
  let me: string;
  try { me = await authUser(db, req.headers.get("authorization")); }
  catch { return Response.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } }); }
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer(db, me).connect(transport);
  return transport.handleRequest(req);
}
// Stateless server: no standalone event stream or session to delete.
const notAllowed = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export { notAllowed as GET, notAllowed as DELETE };
