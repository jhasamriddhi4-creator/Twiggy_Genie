import { ALLERGENS } from "../db/schema";

export class AppError extends Error {
  constructor(public code: string, public hint: string) { super(`${code}: ${hint}`); }
}
export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
type Dish = { vegType: string; jainFriendly: boolean; allergens: string[] };
const known = (a: string) => (ALLERGENS as readonly string[]).includes(a);

export function cleanAllergens(list: string[] = []) {
  const out = list.map(a => a.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/s$/, ""));
  const bad = out.find(a => !known(a));
  // Fail closed: an allergy we cannot check must not be silently ignored.
  if (bad) throw new AppError("UNKNOWN_ALLERGEN", `Supported: ${ALLERGENS.join(", ")}`);
  return out;
}
/** Returns why a dish is unsafe, or null if it is safe. */
export function unsafeReason(d: Dish, diet: Diet, avoid: string[]): string | null {
  const dietOk = {
    veg: d.vegType === "veg",
    jain: d.vegType === "veg" && d.jainFriendly === true,
    eggetarian: d.vegType === "veg" || d.vegType === "egg",
    nonveg: ["veg", "egg", "nonveg"].includes(d.vegType),
  }[diet];
  if (!dietOk) return `not allowed for a ${diet} diet`;
  if (!Array.isArray(d.allergens) || !d.allergens.every(known)) return "allergen data is unreliable";
  const hit = d.allergens.filter(a => avoid.includes(a));
  return hit.length ? `contains ${hit.join(", ")}` : null;
}
