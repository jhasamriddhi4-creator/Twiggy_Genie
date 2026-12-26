import { test, expect } from "vitest";
import { blocked, limits, isYes } from "../lib/genie";

const user = (text: string) => ({ id: text, role: "user" as const, parts: [{ type: "text" as const, text }] });
const preview = (output: object) => ({ id: "a", role: "assistant" as const,
  parts: [{ type: "dynamic-tool" as const, toolName: "preview_order", toolCallId: "1", state: "output-available" as const, input: {}, output }] });

test("order needs a yes after the preview", () => {
  const args = { confirmation_id: "c1" }, shown = preview({ confirmationId: "c1" });
  expect(blocked("place_order", args, [user("order dosa")])).toContain("BLOCKED");
  expect(blocked("place_order", args, [user("x"), shown, user("make it two")])).toContain("BLOCKED");
  expect(blocked("place_order", args, [user("x"), shown, user("yes")])).toBeNull();
  expect(isYes("yes but change it")).toBe(false);
});
test("reads limits from the user's words", () => {
  expect(limits([user("spicy under ₹300 in 30 minutes, no peanuts")])).toEqual({ allergens: ["peanut"], maxTotal: 300 });
  expect(limits([user("dinner under 30 minutes, gluten free")])).toEqual({ allergens: ["gluten"], maxTotal: undefined });
});
