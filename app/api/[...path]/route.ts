import { ZodError } from "zod";
import { getDb } from "../../../lib/db";
import { AppError } from "../../../lib/domain/safety";
import * as auth from "../../../lib/domain/auth";
import { searchRestaurants, getMenu, getUser, type Filters } from "../../../lib/domain/catalog";
import * as o from "../../../lib/domain/orders";

export const dynamic = "force-dynamic";
const STATUS: Record<string, number> = { UNAUTHORIZED: 401, BAD_LOGIN: 401, NOT_FOUND: 404 };

async function handle(req: Request) {
  try {
    const db = getDb(), url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\//, "");
    const route = `${req.method} ${path}`;
    const body = req.method === "GET" ? {} : await req.json().catch(() => ({}));
    if (route === "POST eval/token") return Response.json(await auth.evalToken(db, body));
    if (route === "POST auth/signup") return Response.json(await auth.signup(db, body));
    if (route === "POST auth/login") return Response.json(await auth.logIn(db, body));

    const me = await auth.authUser(db, req.headers.get("authorization"));
    const [head, id, action] = path.split("/");
    const q = url.searchParams;
    const num = (k: string) => (q.has(k) ? Number(q.get(k)) : undefined);
    let out: unknown;
    if (route === "GET profile") {
      const { passwordHash, ...safe } = await getUser(db, me); out = safe;
    } else if (route === "PUT profile") out = await auth.updateProfile(db, me, body);
    else if (route === "GET restaurants") {
      const f: Filters = { query: q.get("query") ?? undefined, cuisine: q.get("cuisine") ?? undefined,
        vegOnly: q.get("veg") === "true", maxPrice: num("maxPrice"), minRating: num("minRating"),
        maxEtaMinutes: num("maxEta") };
      out = await searchRestaurants(db, me, f);
    } else if (req.method === "GET" && head === "restaurants" && id) out = await getMenu(db, me, id);
    else if (route === "GET cart") out = await o.viewCart(db, me);
    else if (route === "POST cart") out = await o.addToCart(db, me, body);
    else if (route === "POST orders/preview") out = await o.previewOrder(db, me, body);
    else if (route === "POST orders") out = await o.placeOrder(db, me, String(body.confirmationId));
    else if (req.method === "GET" && head === "orders" && id) out = await o.trackOrder(db, me, id);
    else if (req.method === "POST" && head === "orders" && action === "cancel") out = await o.cancelOrder(db, me, id);
    else return Response.json({ code: "NOT_FOUND" }, { status: 404 });
    return Response.json(out);
  } catch (e) {
    if (e instanceof AppError) return Response.json({ code: e.code, hint: e.hint }, { status: STATUS[e.code] ?? 400 });
    if (e instanceof ZodError) return Response.json({ code: "BAD_INPUT", hint: e.issues[0]?.message }, { status: 400 });
    console.error(e);
    return Response.json({ code: "SERVER_ERROR" }, { status: 500 });
  }
}
export { handle as GET, handle as POST, handle as PUT };
