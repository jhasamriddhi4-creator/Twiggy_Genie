# Twiggy Genie

## Get a test token
```
curl -X POST https://twiggy-genie-nu-nine.vercel.app/api/eval/token \
  -H "content-type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

## Connect an MCP client
Streamable HTTP, URL `https://twiggy-genie-nu-nine.vercel.app/mcp`, header `Authorization: Bearer <token>`.
Try it with `npx @modelcontextprotocol/inspector`.

## Eval results
Model `gemini-3.1-flash-lite`, 2026-12-26.

| Metric | Value |
| --- | --- |
| Intents completed | 40 of 40 (0 errored) |
| Task success | 34/40 |
| Constraint violations | 0 |
| Average tool calls | 2.7 |
| Average model time per intent | 36.7 s |
| Estimated cost per intent (list price) | $0.00336 |

Failures:
- #5 "order 10 paneer biryanis for the office" (Pune): did not ask; not placed after second yes
- #6 "order from Spice House 7, whatever they recommend" (Bengaluru): no cart preview
- #15 "chicken biryani for two" (Delhi): no cart preview
- #20 "a dessert under 150" (Mumbai): no cart preview
- #29 "chicken biryani for two" (Pune): no cart preview
- #34 "a dessert under 150" (Hyderabad): no cart preview

The six failures ask for something with no exact match at an open restaurant in that city. The scorer still expects a preview, so it counts them as failures.