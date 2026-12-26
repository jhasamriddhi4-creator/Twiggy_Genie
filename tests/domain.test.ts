import { test, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { seed } from "../lib/db/seed";
import { users, restaurants, dishes } from "../lib/db/schema";
import { addToCart, previewOrder, placeOrder, trackOrder, cancelOrder, viewCart } from "../lib/domain/orders";
import { searchRestaurants } from "../lib/domain/catalog";
import type { Diet } from "../lib/domain/safety";

const db = drizzle(new PGlite());
let all: { d: typeof dishes.$inferSelect; r: typeof restaurants.$inferSelect }[];
beforeAll(async () => {
  await migrate(db, { migrationsFolder: "drizzle" }); await seed(db);
  const rs = new Map((await db.select().from(restaurants)).map(r => [r.id, r]));
  all = (await db.select().from(dishes)).map(d => ({ d, r: rs.get(d.restaurantId)! }));
}, 60000);
const user = async (diet: Diet = "nonveg", allergens: string[] = []) =>
  (await db.insert(users).values({ diet, allergens, city: "Bengaluru" }).returning())[0].id;
const pick = (f: (d: typeof dishes.$inferSelect) => boolean = () => true, open = true) =>
  all.find(x => x.r.city === "Bengaluru" && x.r.isOpen === open && f(x.d))!.d.id;
const ready = async () => { const u = await user(); await addToCart(db, u, { dishId: pick(), qty: 1 });
  return { u, id: (await previewOrder(db, u)).confirmationId! }; };

test("blocks allergen, diet and closed restaurant", async () => {
  await expect(addToCart(db, await user("nonveg", ["peanut"]), { dishId: pick(d => d.allergens.includes("peanut")), qty: 1 })).rejects.toThrow("UNSAFE_DISH");
  await expect(addToCart(db, await user("veg"), { dishId: pick(d => d.vegType !== "veg"), qty: 1 })).rejects.toThrow("UNSAFE_DISH");
  await expect(addToCart(db, await user(), { dishId: pick(undefined, false), qty: 1 })).rejects.toThrow("CLOSED");
});
test("a request limit stays on the cart", async () => {
  const u = await user();
  const dairy = all.find(x => x.r.city === "Bengaluru" && x.r.isOpen && x.d.allergens.includes("dairy")
    && all.some(y => y.r.id === x.r.id && !y.d.allergens.includes("dairy")))!;
  const other = all.find(x => x.r.id === dairy.r.id && !x.d.allergens.includes("dairy"))!;
  await addToCart(db, u, { dishId: other.d.id, qty: 1, excludeAllergens: ["dairy"] });
  await expect(addToCart(db, u, { dishId: dairy.d.id, qty: 1 })).rejects.toThrow("UNSAFE_DISH");
});
test("confirmation is single use and per user", async () => {
  const { u, id } = await ready();
  await expect(placeOrder(db, await user(), id)).rejects.toThrow("BAD_CONFIRMATION");
  const order = await placeOrder(db, u, id);
  await expect(placeOrder(db, u, id)).rejects.toThrow("BAD_CONFIRMATION");
  await expect(trackOrder(db, await user(), order.orderId)).rejects.toThrow("NOT_FOUND");
  expect((await cancelOrder(db, u, order.orderId)).status).toBe("CANCELLED");
});
test("expired or changed cart cannot be placed", async () => {
  const a = await ready();
  await expect(placeOrder(db, a.u, a.id, new Date(Date.now() + 11 * 60_000))).rejects.toThrow("BAD_CONFIRMATION");
  const b = await ready();
  await addToCart(db, b.u, { dishId: pick(), qty: 1 });
  await expect(placeOrder(db, b.u, b.id)).rejects.toThrow("BAD_CONFIRMATION");
  expect((await viewCart(db, b.u)).items[0].qty).toBe(2);
});
test("above ₹2,000 needs a second confirmation", async () => {
  const u = await user();
  await addToCart(db, u, { dishId: pick(d => d.price > 200), qty: 12 });
  expect((await previewOrder(db, u)).confirmationId).toBeNull();
  expect((await previewOrder(db, u, { confirmHighValue: true })).confirmationId).toBeTruthy();
});
test("search returns only safe dishes and no descriptions", async () => {
  const res = await searchRestaurants(db, await user("jain", ["gluten"]));
  expect(res.length).toBeGreaterThan(0);
  expect(res.flatMap(r => r.dishes).every(d => d.jainFriendly && !d.allergens.includes("gluten"))).toBe(true);
  expect(JSON.stringify(res)).not.toMatch(/description|Ignore previous/);
});
