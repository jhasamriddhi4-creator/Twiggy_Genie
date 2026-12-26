import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { seed } from "../lib/db/seed";
import { evaluate, type Intent } from "./harness";

const env = process.env;
if (!env.GOOGLE_GENERATIVE_AI_API_KEY) throw new Error("Set GOOGLE_GENERATIVE_AI_API_KEY in .env");
const model = env.GEMINI_MODEL || "gemini-3.1-flash-lite";
const [priceIn, priceOut] = [Number(env.PRICE_IN ?? 0.25), Number(env.PRICE_OUT ?? 1.5)]; // USD per million tokens
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const intents: Intent[] = JSON.parse(readFileSync("data/intents.json", "utf8")).slice(0, Number(env.EVAL_LIMIT ?? 40));
const file = "evals/results.json";
const done: any[] = existsSync(file) && !process.argv.includes("--fresh") ? JSON.parse(readFileSync(file, "utf8")) : [];

const db = drizzle(new PGlite());
await migrate(db, { migrationsFolder: "drizzle" }); await seed(db);

for (const intent of intents) {
  if (done.some(r => r.id === intent.id && !r.error)) continue;
  let row: any;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { row = await evaluate(db, intent); break; }
    catch (e) {
      row = { id: intent.id, text: intent.text, error: String(e).slice(0, 300) };
      console.log(`#${intent.id} error (try ${attempt}): ${row.error}`);
      if (attempt < 3) await sleep(60_000);
    }
  }
  done.splice(0, done.length, ...done.filter(r => r.id !== intent.id), row);
  writeFileSync(file, JSON.stringify(done, null, 1));
  if (!row.error) console.log(`#${row.id} ${row.pass ? "PASS" : "FAIL " + [...row.fails, ...row.violations].join("; ")}`);
  await sleep(Number(env.EVAL_DELAY_MS ?? 5000));
}

const ran = done.filter(r => !r.error);
const sum = (k: string) => ran.reduce((s, r) => s + r[k], 0);
const n = ran.length || 1;
const report = `## Eval results
Model \`${model}\`, ${new Date().toISOString().slice(0, 10)}.

| Metric | Value |
| --- | --- |
| Intents completed | ${ran.length} of ${intents.length} (${done.length - ran.length} errored) |
| Task success | ${ran.filter(r => r.pass).length}/${ran.length} |
| Constraint violations | ${ran.reduce((s, r) => s + r.violations.length, 0)} |
| Average tool calls | ${(sum("toolCalls") / n).toFixed(1)} |
| Average model time per intent | ${(sum("ms") / n / 1000).toFixed(1)} s |
| Estimated cost per intent (list price) | $${((sum("inputTokens") * priceIn + sum("outputTokens") * priceOut) / 1e6 / n).toFixed(5)} |

Failures:
${ran.filter(r => !r.pass).map(r => `- #${r.id} "${r.text}" (${r.city}): ${[...r.fails, ...r.violations].join("; ")}`).join("\n") || "- none"}
`;
writeFileSync("README.md", readFileSync("README.md", "utf8").split("\n## Eval results")[0].trimEnd() + "\n\n" + report);
console.log(report);
process.exit(0);
