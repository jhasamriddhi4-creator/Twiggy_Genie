import { z } from "zod";
import type { PgDatabase } from "drizzle-orm/pg-core";
import { restaurants, dishes, ALLERGENS } from "./schema";
import r from "../../data/restaurants.json";
import d from "../../data/dishes.json";

const R = z.object({ id: z.string(), name: z.string(), city: z.string(), cuisine: z.string(),
  description: z.string(), lat: z.number(), lng: z.number(), rating: z.number(),
  open_hours: z.string(), is_open: z.boolean(), price_band: z.number().int() });
// Strict on safety fields: a bad or unknown value stops the seed.
const D = z.object({ id: z.string(), restaurant_id: z.string(), name: z.string(),
  veg_type: z.enum(["veg","egg","nonveg"]), jain_friendly: z.boolean(), spice_level: z.number().int(),
  allergens: z.array(z.enum(ALLERGENS)), price: z.number().int().positive(),
  prep_minutes: z.number().int(), rating: z.number() });

export async function seed(db: PgDatabase<any, any, any>) {
  const rs = z.array(R).parse(r).map(({ open_hours, is_open, price_band, ...x }) =>
    ({ ...x, openHours: open_hours, isOpen: is_open, priceBand: price_band }));
  const ds = z.array(D).parse(d).map(({ restaurant_id, veg_type, jain_friendly, spice_level, prep_minutes, ...x }) =>
    ({ ...x, restaurantId: restaurant_id, vegType: veg_type, jainFriendly: jain_friendly,
       spiceLevel: spice_level, prepMinutes: prep_minutes }));
  await db.insert(restaurants).values(rs).onConflictDoNothing();
  for (let i = 0; i < ds.length; i += 500)
    await db.insert(dishes).values(ds.slice(i, i + 500)).onConflictDoNothing();
}
