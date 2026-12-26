import { test, expect, beforeAll, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { seed } from "../lib/db/seed";

const db = drizzle(new PGlite());
vi.mock("../lib/db", () => ({ getDb: () => db }));
const api = await import("../app/api/[...path]/route");
const mcp = await import("../app/mcp/route");
beforeAll(async () => { await migrate(db, { migrationsFolder: "drizzle" }); await seed(db); }, 60000);

async function connect(token: string) {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://x/mcp"), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
    fetch: async (u, init) => { const r = new Request(u, init); return r.method === "POST" ? mcp.POST(r) : mcp.GET(); } }));
  return client;
}
test("eval token works for a full order over MCP", async () => {
  const res = await api.POST(new Request("http://x/api/eval/token", { method: "POST",
    body: JSON.stringify({ diet: "nonveg", allergens: ["peanuts"], city: "Bangalore", budget: 500 }) }));
  const client = await connect((await res.json()).token);
  expect((await client.listTools()).tools.map(t => t.name)).toEqual(["search_restaurants", "get_menu", "add_to_cart",
    "view_cart", "preview_order", "place_order", "track_order", "cancel_order"]);
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r: any = await client.callTool({ name, arguments: args });
    return { error: r.isError ? r.content[0].text : null, data: r.structuredContent };
  };
  const found = (await call("search_restaurants", { max_eta_minutes: 60 })).data.restaurants;
  await call("get_menu", { restaurant_id: found[0].id });
  expect((await call("add_to_cart", { dish_id: found[0].dishes[0].id })).error).toBeNull();
  expect((await call("place_order", { confirmation_id: "made-up" })).error).toContain("BAD_CONFIRMATION");
  const { confirmationId } = (await call("preview_order")).data;
  const { orderId } = (await call("place_order", { confirmation_id: confirmationId })).data;
  expect((await call("track_order", { order_id: orderId })).data.status).toBe("PLACED");
  expect((await call("cancel_order", { order_id: orderId })).data.status).toBe("CANCELLED");
});
test("rejects a missing token", async () => {
  expect((await mcp.POST(new Request("http://x/mcp", { method: "POST" }))).status).toBe(401);
});
