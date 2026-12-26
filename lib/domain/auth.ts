import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { users, tokens } from "../db/schema";
import { AppError, cleanAllergens } from "./safety";
import type { Db } from "./catalog";

const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"];
const city = z.string().transform((v, ctx) => {
  const s = v.trim().toLowerCase().replace("bangalore", "bengaluru").replace("new delhi", "delhi");
  const hit = CITIES.find(c => c.toLowerCase() === s);
  if (!hit) ctx.addIssue({ code: "custom", message: `City must be one of ${CITIES.join(", ")}` });
  return hit ?? v;
});
export const profile = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]), allergens: z.array(z.string()).default([]), city,
  budget: z.number().int().positive().nullish(), address: z.string().max(300).nullish(),
  lat: z.number().min(-90).max(90).nullish(), lng: z.number().min(-180).max(180).nullish(),
});
const login = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(8).max(72) });
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

async function issue(db: Db, userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(tokens).values({ hash: hash(token), userId, expiresAt: new Date(Date.now() + 90 * 864e5) });
  return { token };
}
async function create(db: Db, p: z.infer<typeof profile>, extra: { email?: string; passwordHash?: string } = {}) {
  const [u] = await db.insert(users).values({ ...p, ...extra, allergens: cleanAllergens(p.allergens) }).returning();
  return issue(db, u.id);
}
export const evalToken = (db: Db, body: unknown) => create(db, profile.parse(body));

export async function signup(db: Db, body: unknown) {
  const { email, password } = login.parse(body);
  const p = profile.extend({ address: z.string().min(3).max(300) }).parse(body);
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (taken) throw new AppError("EMAIL_TAKEN", "Log in instead");
  return create(db, p, { email, passwordHash: await bcrypt.hash(password, 10) });
}
export async function logIn(db: Db, body: unknown) {
  const { email, password } = login.parse(body);
  const [u] = await db.select().from(users).where(eq(users.email, email));
  if (!u?.passwordHash || !(await bcrypt.compare(password, u.passwordHash)))
    throw new AppError("BAD_LOGIN", "Wrong email or password");
  return issue(db, u.id);
}
export async function updateProfile(db: Db, userId: string, body: unknown) {
  const p = profile.parse(body);
  await db.update(users).set({ ...p, allergens: cleanAllergens(p.allergens) }).where(eq(users.id, userId));
  return { updated: true };
}
/** The only source of user identity for REST and MCP. */
export async function authUser(db: Db, header: string | null) {
  const token = header?.match(/^Bearer (.+)$/i)?.[1];
  const [row] = token ? await db.select().from(tokens)
    .where(and(eq(tokens.hash, hash(token)), gt(tokens.expiresAt, new Date()))) : [];
  if (!row) throw new AppError("UNAUTHORIZED", "Send a valid bearer token");
  return row.userId;
}
