import { test, expect, beforeAll } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { MockLanguageModelV4, simulateReadableStream } from "ai/test";
import { seed } from "../lib/db/seed";
import { evaluate } from "../evals/harness";

const db = drizzle(new PGlite());
beforeAll(async () => { await migrate(db, { migrationsFolder: "drizzle" }); await seed(db); }, 60000);

test("harness scores a clarifying question (scripted model)", async () => {
  const model = new MockLanguageModelV4({ doStream: async () => ({ stream: simulateReadableStream({ chunks: [
    { type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: "Veg snack or a meal?" }, { type: "text-end", id: "1" },
    { type: "finish", finishReason: { unified: "stop", raw: "stop" }, usage: {
      inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 5, text: 5, reasoning: 0 } } },
  ] as any[] }) }) });
  const r = await evaluate(db, { id: 4, text: "something nice",
    profile: { diet: "veg", allergens: [], city: "Delhi" }, expect: { asks_clarifying_question: true } }, model);
  expect(r.pass).toBe(true);
  expect(r.inputTokens).toBe(10);
});
