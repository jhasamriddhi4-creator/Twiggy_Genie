import { sql } from "drizzle-orm";
import { pgTable, pgEnum, text, integer, real, boolean, timestamp, uuid, primaryKey, check, index } from "drizzle-orm/pg-core";

export const ALLERGENS = ["dairy","gluten","soy","peanut","tree_nut","egg","shellfish"] as const;
export const diet = pgEnum("diet", ["veg","jain","eggetarian","nonveg"]);
export const vegType = pgEnum("veg_type", ["veg","egg","nonveg"]);
const at = (n: string) => timestamp(n, { withTimezone: true });

export const restaurants = pgTable("restaurants", {
  id: text("id").primaryKey(), name: text("name").notNull(), city: text("city").notNull(),
  cuisine: text("cuisine").notNull(),
  description: text("description").notNull(), // UNTRUSTED: never returned to a model
  lat: real("lat").notNull(), lng: real("lng").notNull(), rating: real("rating").notNull(),
  openHours: text("open_hours").notNull(), isOpen: boolean("is_open").notNull(),
  priceBand: integer("price_band").notNull(),
}, t => [index().on(t.city, t.cuisine)]);

export const dishes = pgTable("dishes", {
  id: text("id").primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  name: text("name").notNull(), vegType: vegType("veg_type").notNull(),
  jainFriendly: boolean("jain_friendly").notNull(), spiceLevel: integer("spice_level").notNull(),
  allergens: text("allergens").array().notNull(), price: integer("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(), rating: real("rating").notNull(),
}, t => [index().on(t.restaurantId), check("price_positive", sql`${t.price} > 0`)]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").unique(), passwordHash: text("password_hash"), // null for eval users
  diet: diet("diet").notNull(), allergens: text("allergens").array().notNull().default(sql`'{}'`),
  city: text("city").notNull(), address: text("address"), lat: real("lat"), lng: real("lng"),
  budget: integer("budget"), createdAt: at("created_at").notNull().defaultNow(),
});
const owner = () => uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" });

export const tokens = pgTable("tokens", {
  hash: text("hash").primaryKey(), userId: owner(), expiresAt: at("expires_at").notNull(),
});
export const carts = pgTable("carts", {
  userId: owner().primaryKey(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  extraAllergens: text("extra_allergens").array().notNull().default(sql`'{}'`), // request limits, only ever added to
  maxTotal: integer("max_total"),
});
export const cartItems = pgTable("cart_items", {
  userId: uuid("user_id").notNull().references(() => carts.userId, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id), qty: integer("qty").notNull(),
}, t => [primaryKey({ columns: [t.userId, t.dishId] }), check("qty_range", sql`${t.qty} between 1 and 50`)]);

export const confirmations = pgTable("confirmations", {
  id: uuid("id").primaryKey().defaultRandom(), userId: owner(),
  cartHash: text("cart_hash").notNull(), total: integer("total").notNull(),
  expiresAt: at("expires_at").notNull(), usedAt: at("used_at"),
});
export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(), userId: owner(),
  restaurantId: text("restaurant_id").notNull().references(() => restaurants.id),
  confirmationId: uuid("confirmation_id").notNull().unique().references(() => confirmations.id),
  total: integer("total").notNull(), etaMinutes: integer("eta_minutes").notNull(),
  placedAt: at("placed_at").notNull().defaultNow(), cancelledAt: at("cancelled_at"),
}, t => [index().on(t.userId)]);
export const orderItems = pgTable("order_items", {
  orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  dishId: text("dish_id").notNull().references(() => dishes.id),
  name: text("name").notNull(), price: integer("price").notNull(), qty: integer("qty").notNull(),
}, t => [primaryKey({ columns: [t.orderId, t.dishId] })]);
