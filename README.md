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
