# Architecture

One Next.js app on Vercel with Postgres on Neon.

```mermaid
flowchart TD
  X[MCP client] -->|bearer token| M["/mcp"]
  W[Genie web UI] --> C["/api/chat: agent and confirmation gate"]
  C -->|MCP, in memory| T[MCP tools]
  M --> T
  R[REST /api] --> D[Domain layer: search, cart, safety, orders]
  T --> D
  D --> P[(Postgres)]
  C --> G[Gemini]
```

## Data model
- `restaurants`, `dishes`: seeded from the dataset.
- `users` (diet, allergens, city, address, budget), `tokens` (hash and expiry).
- `carts` (one per user, one restaurant, request limits), `cart_items`.
- `confirmations` (user, cart hash, total, expiry, used time).
- `orders` (unique confirmation id), `order_items` (name and price snapshot).

## Safety
- Diet and allergens are checked at add, preview and place. Unknown allergens are rejected.
- A confirmation id is single use, per user, expires in 10 minutes and is tied to a cart hash. It is consumed in one atomic update.
- Totals above ₹2,000 get no id until a second call confirms.
- In Genie, placing needs a "yes" that answers a preview in the previous reply.
- Restaurant descriptions are never sent to the model.

## Trade-offs and limits
- An outside MCP client can't prove a human said yes. The server only proves a preview happened.
- Order status is computed from timestamps: no worker, but nothing is pushed.
- Only `is_open` closes a restaurant; `open_hours` is not enforced.
- ETA assumes 20 km/h; the city centre stands in for a missing location. No delivery fee.
- The MCP server is stateless, which suits serverless.
- The eval token endpoint is open and not rate limited, as the test contract needs it.
- The web token is kept in `localStorage`, which a script injection could read.
- A spending limit stated in a request stays on the cart until it is ordered or replaced.
