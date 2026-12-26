import { createHash } from "node:crypto";
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { carts, cartItems, dishes, restaurants, confirmations, orders, orderItems } from "../db/schema";
import { AppError, cleanAllergens, unsafeReason } from "./safety";
import { type Db, getUser, travelMinutes } from "./catalog";

export const HIGH_VALUE = 2000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadCart(db: Db, userId: string, lock = false) {
  const query = db.select().from(carts).where(eq(carts.userId, userId));
  const [cart] = await (lock ? query.for("update") : query);
  if (!cart) return null;
  const [restaurant] = await db.select().from(restaurants).where(eq(restaurants.id, cart.restaurantId));
  const items = await db.select({ dish: dishes, qty: cartItems.qty }).from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id)).where(eq(cartItems.userId, userId)).orderBy(asc(dishes.id));
  const total = items.reduce((s, i) => s + i.dish.price * i.qty, 0); // server prices only
  return { cart, restaurant, items, total };
}

export async function viewCart(db: Db, userId: string) {
  const c = await loadCart(db, userId);
  if (!c) return { restaurant: null, items: [], total: 0 };
  return { restaurant: { id: c.restaurant.id, name: c.restaurant.name }, total: c.total,
    items: c.items.map(i => ({ dishId: i.dish.id, name: i.dish.name, price: i.dish.price, qty: i.qty })) };
}

export async function addToCart(db: Db, userId: string, input: { dishId: string; qty: number;
  mode?: "add" | "set"; replaceCart?: boolean; excludeAllergens?: string[]; maxTotal?: number }) {
  const { dishId, qty, mode = "add", replaceCart = false } = input;
  if (!Number.isInteger(qty) || qty < (mode === "set" ? 0 : 1) || qty > 50)
    throw new AppError("BAD_QTY", "Use a whole number up to 50");
  return db.transaction(async tx => {
    const u = await getUser(tx, userId);
    const [row] = await tx.select().from(dishes).innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
      .where(eq(dishes.id, dishId));
    if (!row) throw new AppError("NOT_FOUND", "Use get_menu to get a valid dish id");
    const { dishes: d, restaurants: r } = row;
    let c = await loadCart(tx, userId, true);
    const extra = [...new Set([...(c?.cart.extraAllergens ?? []), ...cleanAllergens(input.excludeAllergens)])];
    const limits = [c?.cart.maxTotal, input.maxTotal].filter((n): n is number => n != null);
    const maxTotal = limits.length ? Math.min(...limits) : null;
    if (qty > 0) {
      if (!r.isOpen) throw new AppError("CLOSED", "Choose an open restaurant");
      if (r.city !== u.city) throw new AppError("NOT_DELIVERABLE", `Choose a restaurant in ${u.city}`);
      const why = unsafeReason(d, u.diet, [...u.allergens, ...extra]);
      if (why) throw new AppError("UNSAFE_DISH", `${d.name} ${why}. Offer a safe alternative`);
    }
    if (c && c.restaurant.id !== r.id) {
      if (!replaceCart) throw new AppError("OTHER_RESTAURANT", "Ask the user, then retry with replaceCart");
      await tx.delete(carts).where(eq(carts.userId, userId));
      c = null;
    }
    await tx.insert(carts).values({ userId, restaurantId: r.id, extraAllergens: extra, maxTotal })
      .onConflictDoUpdate({ target: carts.userId, set: { extraAllergens: extra, maxTotal } });
    const next = mode === "set" ? qty : qty + (c?.items.find(i => i.dish.id === dishId)?.qty ?? 0);
    if (next > 50) throw new AppError("BAD_QTY", "The limit is 50 per dish");
    const mine = and(eq(cartItems.userId, userId), eq(cartItems.dishId, dishId));
    if (next === 0) await tx.delete(cartItems).where(mine);
    else await tx.insert(cartItems).values({ userId, dishId, qty: next })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { qty: next } });
    return viewCart(tx, userId);
  });
}

/** Every rule is re-checked here, at both preview and place. */
async function validCart(db: Db, userId: string, lock = false) {
  const u = await getUser(db, userId);
  const c = await loadCart(db, userId, lock);
  if (!c || !c.items.length) throw new AppError("EMPTY_CART", "Add a dish first");
  if (!c.restaurant.isOpen) throw new AppError("CLOSED", "Choose an open restaurant");
  if (c.restaurant.city !== u.city) throw new AppError("NOT_DELIVERABLE", `Choose a restaurant in ${u.city}`);
  for (const { dish } of c.items) {
    const why = unsafeReason(dish, u.diet, [...u.allergens, ...c.cart.extraAllergens]);
    if (why) throw new AppError("UNSAFE_DISH", `Remove ${dish.name}: ${why}`);
  }
  if (c.cart.maxTotal != null && c.total > c.cart.maxTotal)
    throw new AppError("OVER_LIMIT", `Total ₹${c.total} exceeds the requested ₹${c.cart.maxTotal}`);
  const eta = Math.max(...c.items.map(i => i.dish.prepMinutes)) + await travelMinutes(db, u, c.restaurant);
  const hash = createHash("sha256").update(JSON.stringify([c.restaurant.id, u.city, u.address,
    c.items.map(i => [i.dish.id, i.qty, i.dish.price])])).digest("hex");
  return { ...c, user: u, eta, hash };
}

export async function previewOrder(db: Db, userId: string, opts: { confirmHighValue?: boolean; now?: Date } = {}) {
  const c = await validCart(db, userId);
  const summary = { ...(await viewCart(db, userId)), etaMinutes: c.eta,
    overBudget: c.user.budget != null && c.total > c.user.budget };
  if (c.total > HIGH_VALUE && !opts.confirmHighValue)
    return { ...summary, needsHighValueConfirmation: true, confirmationId: null };
  const expiresAt = new Date((opts.now ?? new Date()).getTime() + 10 * 60_000);
  const [row] = await db.insert(confirmations).values({ userId, cartHash: c.hash, total: c.total, expiresAt }).returning();
  return { ...summary, needsHighValueConfirmation: false, confirmationId: row.id, expiresAt: expiresAt.toISOString() };
}

export async function placeOrder(db: Db, userId: string, confirmationId: string, now = new Date()) {
  const invalid = new AppError("BAD_CONFIRMATION", "Call preview_order again and ask the user to confirm");
  if (!UUID.test(confirmationId)) throw invalid;
  return db.transaction(async tx => {
    // One atomic update: a second or concurrent use matches no row.
    const [conf] = await tx.update(confirmations).set({ usedAt: now }).where(and(
      eq(confirmations.id, confirmationId), eq(confirmations.userId, userId),
      isNull(confirmations.usedAt), gt(confirmations.expiresAt, now))).returning();
    if (!conf) throw invalid;
    const c = await validCart(tx, userId, true);
    if (c.hash !== conf.cartHash) throw invalid;
    const [order] = await tx.insert(orders).values({ userId, restaurantId: c.restaurant.id,
      confirmationId, total: c.total, etaMinutes: c.eta, placedAt: now }).returning();
    await tx.insert(orderItems).values(c.items.map(i => ({ orderId: order.id, dishId: i.dish.id,
      name: i.dish.name, price: i.dish.price, qty: i.qty })));
    await tx.delete(carts).where(eq(carts.userId, userId));
    return { orderId: order.id, total: order.total, etaMinutes: order.etaMinutes, status: "PLACED" };
  });
}

export function statusAt(o: { placedAt: Date; cancelledAt: Date | null; etaMinutes: number }, now: Date,
  speed = Number(process.env.SIM_SPEED) || 1) {
  if (o.cancelledAt) return "CANCELLED";
  const min = ((now.getTime() - o.placedAt.getTime()) / 60_000) * speed;
  return min >= o.etaMinutes ? "DELIVERED" : min >= o.etaMinutes * 0.6 ? "OUT_FOR_DELIVERY"
    : min >= 3 ? "PREPARING" : min >= 1 ? "ACCEPTED" : "PLACED";
}

async function ownOrder(db: Db, userId: string, orderId: string) {
  const [o] = UUID.test(orderId) ? await db.select().from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.userId, userId))) : [];
  if (!o) throw new AppError("NOT_FOUND", "No such order for this user");
  return o;
}
export async function trackOrder(db: Db, userId: string, orderId: string, now = new Date()) {
  const o = await ownOrder(db, userId, orderId);
  return { orderId, status: statusAt(o, now), total: o.total, etaMinutes: o.etaMinutes };
}
export async function cancelOrder(db: Db, userId: string, orderId: string, now = new Date()) {
  const status = statusAt(await ownOrder(db, userId, orderId), now);
  if (status !== "PLACED" && status !== "ACCEPTED")
    throw new AppError("CANNOT_CANCEL", `Order is ${status}`);
  await db.update(orders).set({ cancelledAt: now }).where(and(eq(orders.id, orderId), eq(orders.userId, userId)));
  return { orderId, status: "CANCELLED" };
}
