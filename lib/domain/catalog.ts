import { and, eq } from "drizzle-orm";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { restaurants, dishes, users } from "../db/schema";
import { AppError, cleanAllergens, unsafeReason } from "./safety";

export type Db = PgDatabase<any, any, any>;
type User = typeof users.$inferSelect;
type Rest = typeof restaurants.$inferSelect;

export async function getUser(db: Db, id: string) {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) throw new AppError("NO_USER", "Sign in again");
  return u;
}
export async function travelMinutes(db: Db, u: User, r: Rest) {
  let { lat, lng } = u;
  if (lat == null || lng == null) { // no address: use the city centre
    const all = await db.select({ lat: restaurants.lat, lng: restaurants.lng }).from(restaurants).where(eq(restaurants.city, u.city));
    lat = all.reduce((s, x) => s + x.lat, 0) / all.length;
    lng = all.reduce((s, x) => s + x.lng, 0) / all.length;
  }
  const rad = Math.PI / 180;
  const h = Math.sin((r.lat - lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(r.lat * rad) * Math.sin((r.lng - lng) * rad / 2) ** 2;
  return Math.ceil((12742 * Math.asin(Math.sqrt(h))) / 20 * 60); // assumes 20 km/h
}
// Allow-list of fields: description never leaves the server.
export const publicDish = (d: typeof dishes.$inferSelect) => ({ id: d.id, name: d.name, price: d.price,
  vegType: d.vegType, jainFriendly: d.jainFriendly, spiceLevel: d.spiceLevel, allergens: d.allergens,
  rating: d.rating, prepMinutes: d.prepMinutes });

export type Filters = { query?: string; cuisine?: string; vegOnly?: boolean; minSpice?: number; maxSpice?: number;
  maxPrice?: number; minRating?: number; maxEtaMinutes?: number; excludeAllergens?: string[] };

export async function searchRestaurants(db: Db, userId: string, f: Filters = {}) {
  const u = await getUser(db, userId);
  const avoid = [...u.allergens, ...cleanAllergens(f.excludeAllergens)];
  const rows = await db.select().from(dishes).innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(and(eq(restaurants.city, u.city), eq(restaurants.isOpen, true)));
  const found = new Map<string, { r: Rest; list: (typeof dishes.$inferSelect)[] }>();
  const q = f.query?.toLowerCase();
  for (const { restaurants: r, dishes: d } of rows) {
    if (unsafeReason(d, u.diet, avoid)) continue;
    if (f.cuisine && r.cuisine.toLowerCase() !== f.cuisine.toLowerCase()) continue;
    if (q && !d.name.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) continue;
    if (f.vegOnly && d.vegType !== "veg") continue;
    if (d.spiceLevel < (f.minSpice ?? 0) || d.spiceLevel > (f.maxSpice ?? 5)) continue;
    if (d.price > (f.maxPrice ?? Infinity) || r.rating < (f.minRating ?? 0)) continue;
    (found.get(r.id) ?? found.set(r.id, { r, list: [] }).get(r.id)!).list.push(d);
  }
  const out = [];
  for (const { r, list } of found.values()) {
    const travel = await travelMinutes(db, u, r);
    const ok = list.filter(d => d.prepMinutes + travel <= (f.maxEtaMinutes ?? Infinity));
    if (ok.length) out.push({ id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating,
      dishes: ok.sort((a, b) => b.rating - a.rating).slice(0, 5)
        .map(d => ({ ...publicDish(d), etaMinutes: d.prepMinutes + travel })) });
  }
  return out.sort((a, b) => b.rating - a.rating).slice(0, 10);
}

export async function getMenu(db: Db, userId: string, restaurantId: string, excludeAllergens: string[] = []) {
  const u = await getUser(db, userId);
  const avoid = [...u.allergens, ...cleanAllergens(excludeAllergens)];
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, restaurantId));
  if (!r) throw new AppError("NOT_FOUND", "Use search_restaurants to get a valid id");
  const all = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id));
  const safe = all.filter(d => !unsafeReason(d, u.diet, avoid));
  return { id: r.id, name: r.name, city: r.city, isOpen: r.isOpen,
    hiddenUnsafeDishes: all.length - safe.length, dishes: safe.map(publicDish) };
}
