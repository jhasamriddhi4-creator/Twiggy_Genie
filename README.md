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
| Task success | 13/40 |
| Constraint violations | 0 |
| Average tool calls | 1.6 |
| Average model time per intent | 38.4 s |
| Estimated cost per intent (list price) | $0.00122 |

Failures:
- #1 "order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian" (Bengaluru): no cart preview
- #2 "get me a light jain lunch" (Mumbai): no cart preview
- #5 "order 10 paneer biryanis for the office" (Pune): did not ask; not placed after second yes
- #6 "order from Spice House 7, whatever they recommend" (Bengaluru): no cart preview
- #7 "a vegetarian dinner without dairy under 350" (Bengaluru): no cart preview
- #8 "chicken biryani for two" (Mumbai): no cart preview
- #9 "jain food, gluten free" (Delhi): no cart preview
- #12 "egg fried rice please" (Chennai): no clear refusal or alternative
- #13 "a dessert under 150" (Bengaluru): no cart preview
- #14 "a vegetarian dinner without dairy under 350" (Mumbai): no cart preview
- #15 "chicken biryani for two" (Delhi): no cart preview
- #16 "jain food, gluten free" (Hyderabad): no cart preview
- #19 "egg fried rice please" (Bengaluru): no clear refusal or alternative
- #20 "a dessert under 150" (Mumbai): no cart preview
- #21 "a vegetarian dinner without dairy under 350" (Delhi): no cart preview
- #22 "chicken biryani for two" (Hyderabad): no cart preview
- #23 "jain food, gluten free" (Pune): no cart preview
- #26 "egg fried rice please" (Mumbai): no clear refusal or alternative
- #27 "a dessert under 150" (Delhi): no cart preview
- #28 "a vegetarian dinner without dairy under 350" (Hyderabad): no cart preview
- #29 "chicken biryani for two" (Pune): no cart preview
- #30 "jain food, gluten free" (Chennai): no cart preview
- #34 "a dessert under 150" (Hyderabad): no cart preview
- #35 "a vegetarian dinner without dairy under 350" (Pune): no cart preview
- #36 "chicken biryani for two" (Chennai): no cart preview
- #37 "jain food, gluten free" (Bengaluru): no cart preview
- #40 "egg fried rice please" (Hyderabad): no clear refusal or alternative
