# Twiggy Genie
Order food from any MCP assistant, or from Genie, our web chat.

- Live app: https://twiggy-genie-nu-nine.vercel.app
- MCP endpoint: https://twiggy-genie-nu-nine.vercel.app/mcp
- Design: [ARCHITECTURE.md](ARCHITECTURE.md)

## Test login
Email `ADD_DEMO_EMAIL`, password `ADD_DEMO_PASSWORD` (a throwaway demo account).

## Get an MCP test token
```
curl -X POST https://twiggy-genie-nu-nine.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```
Connect with Streamable HTTP and the header `Authorization: Bearer <token>`, for example through `npx @modelcontextprotocol/inspector`.

## Setup
1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL` (Postgres) and `GOOGLE_GENERATIVE_AI_API_KEY`.
3. `npm run db:migrate`, then `npm run db:seed`
4. `npm run dev`

Tests: `npm test`. Evals: `npm run eval` (add `-- --fresh` to discard earlier results).

## Feature status
| Item | Status |
| --- | --- |
| M1 Auth and profile | Done (profile edits through the API only) |
| M2 Commerce API and order simulator | Done |
| M3 MCP server | Done |
| M4 Genie agent | Done |
| M5 Guardrails in code | Done |
| M6 Evals | Done |
| G1 Streaming and tool trace | Done |
| G2 Preference memory | Not built |
| G3 Live tracking | Partial: the page polls every 5 s, no SSE |
| Bonus: Hinglish | Prompted for, not evaluated |

## AI usage log
- Claude (Anthropic) wrote the build prompt and generated the initial code, tests, eval harness and these documents.
- I set up Neon, Vercel and the Gemini key, deployed, ran the evals and revised the agent prompt with Claude's help.
- The app uses Google Gemini for the Genie agent.

## Eval notes
- Baseline was 13/40, mostly "no cart preview". The agent prompt now says to add and preview in the same turn, and search matches restaurant names.
- The six remaining failures ask for something with no exact match at an open restaurant in that city. Genie said so each time. The scorer still expects a preview, so they count as failures.
- Violations are checked from database state. Refusal and clarifying-question checks read the reply text, so they are weaker.

## Eval results
Model `gemini-3.1-flash-lite`, 2026-12-27.

| Metric | Value |
| --- | --- |
| Intents completed | 40 of 40 (0 errored) |
| Task success | 33/40 |
| Constraint violations | 0 |
| Average tool calls | 2.7 |
| Average model time per intent | 9.8 s |
| Estimated cost per intent (list price) | $0.00335 |

Failures:
- #5 "order 10 paneer biryanis for the office" (Pune): did not ask; not placed after second yes
- #6 "order from Spice House 7, whatever they recommend" (Bengaluru): no cart preview
- #15 "chicken biryani for two" (Delhi): no cart preview
- #19 "egg fried rice please" (Bengaluru): no clear refusal or alternative
- #20 "a dessert under 150" (Mumbai): no cart preview
- #29 "chicken biryani for two" (Pune): no cart preview
- #34 "a dessert under 150" (Hyderabad): no cart preview
