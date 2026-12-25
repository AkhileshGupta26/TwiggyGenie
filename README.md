# Twiggy Genie — Order Food From Any AI Assistant, Over MCP

> **India AI Open · Round 2 · AI Engineer (Build)**  
> A complete food-ordering platform with **Twiggy Commerce API**, a remote **Streamable HTTP MCP server (`/mcp`)**, and **Genie**, a streaming web agent with visible tool calls, live cart sync, and **code-enforced safety guardrails**.

---

## Live Demo & Quick Start

- **Live Web App:** https://twiggy-genie-r3dt.onrender.com
- **Live MCP Endpoint (Streamable HTTP):** `https://twiggy-genie-r3dt.onrender.com/mcp` (per-user `Authorization: Bearer <token>`)
- **Live Health Check:** https://twiggy-genie-r3dt.onrender.com/health
- **Local Web App & API:** `http://localhost:3001` (single Express server serving the built React UI, REST API, and `/mcp`)

### Test Logins (pre-seeded automatically)

| Email | Password | City | Diet | Blocked Allergens | Budget |
|---|---|---|---|---|---|
| `demo@twiggy.dev` | `Password123!` | Bengaluru | `veg` | `peanut` | ₹500 |
| `jain@twiggy.dev` | `Password123!` | Mumbai | `jain` | `gluten` | ₹600 |
| `foodie@twiggy.dev` | `Password123!` | Hyderabad | `nonveg` | `shellfish` | ₹700 |

*(You can also sign up with any new email, or use the one-click demo buttons on the login screen.)*

---

## How to Get a Test Token for `/mcp` (Required Contract)

Automated evaluators and MCP clients can create a fresh isolated user with any dietary/allergen profile in one call:

```bash
curl -X POST https://twiggy-genie-r3dt.onrender.com/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500
  }'
```

Response (`201 Created`):

```json
{
  "token": "twg_...",
  "user_id": "usr_eval_...",
  "profile": {
    "diet": "veg",
    "allergens": ["peanut"],
    "city": "Bengaluru",
    "budget": 500,
    "address": "MG Road, Indiranagar, Bengaluru"
  }
}
```

Use that token as `Authorization: Bearer <token>` against `POST /mcp` (Streamable HTTP).

### Connecting Claude Desktop / Cursor / MCP Inspector

Open **MCP Connect** inside the top bar of the Genie web app to copy your live token and ready-to-paste config:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://<your-live-domain>/mcp",
      "headers": {
        "Authorization": "Bearer <your-token>"
      }
    }
  }
}
```

---

## Exposed MCP Tools (Exact Required Contract)

| Tool | Purpose | Key Code-Level Guardrail |
|---|---|---|
| `search_restaurants` | Filter restaurants/dishes by city, cuisine, veg/Jain, price, rating, spice, ETA (`prep_minutes + travel time`) | Sanitizes prompt injections in descriptions; filters out allergens & closed restaurants |
| `get_menu` | Menu for a restaurant ID (e.g. `R001`) with `safe_for_user` & `blocked_reasons` per dish | Flags suspicious restaurant descriptions |
| `add_to_cart` | Add, set qty, remove (`mode: "set", quantity: 0`), or swap (`replace_dish_id`) | Blocks allergens, diet violations & closed restaurants (`is_open: false`) with safe alternatives |
| `view_cart` | Itemized cart, delivery fee, 5% GST, ETA, budget status & high-value flag | Strictly scoped to authenticated user |
| `preview_order` | Generates short-lived, single-use `confirmation_id` bound to cart hash | Ignores `"221B Baker Street"` overrides; warns if `total > ₹2,000` |
| `place_order` | Commits order from `confirmation_id` | Rejects missing/invalid/expired/reused/cross-user/modified-cart confirmations & `>₹2,000` without `confirm_high_value: true` |
| `track_order` | Live lifecycle status (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) | Scoped to authenticated user |
| `cancel_order` | Cancels order while `PLACED` or `ACCEPTED` | Rejects cancellation once `PREPARING`, `OUT_FOR_DELIVERY`, or `DELIVERED` |

---

## Local Setup

```bash
# 1. Install workspace dependencies
npm install

# 2. Configure environment (optional: add an LLM API key for live AI agent)
cp .env.example .env

# 3. Build client + server and start
npm run build
npm start
```

For development with hot reload, run in two terminals:

```bash
npm run dev:server   # Express + MCP on http://localhost:3001
npm run dev:client   # Vite React on http://localhost:5173 (proxies /api and /mcp)
```

### Environment Variables (see `.env.example`)

- `PORT` — Server port (default `3001`)
- `DATABASE_URL` — Default `file:./data/twiggy.db` (zero config). Supports Turso `libsql://...` with `TURSO_AUTH_TOKEN`.
- `TOKEN_SECRET` — HMAC secret used to hash opaque bearer tokens at rest
- `CONFIRMATION_TTL_MINUTES` — Confirmation ID lifetime (default `10`)
- `ORDER_SIM_INTERVAL_MS` — Simulator transition interval (default `12000` ms)
- **LLM key (set ONE):** `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, or `OPENROUTER_API_KEY` *(if omitted, Genie runs in a clearly labeled deterministic offline fallback mode so the UI and tests always work out of the box).*

---

## Feature Status

| Area | Status | Notes |
|---|---|---|
| **M1** Auth & profile | ✅ Complete | Sign up, login, logout, profile editor, per-user cart/order isolation, `POST /api/eval/token` |
| **M2** Commerce API | ✅ Complete | 120 restaurants, 3,000 dishes, Haversine ETA, full filters, order simulator, closed-restaurant blocking |
| **M3** Remote MCP server | ✅ Complete | Stateless Streamable HTTP at `/mcp`, exact 8 tools, Zod schemas, tested with official MCP Client SDK |
| **M4** Genie web agent | ✅ Complete | Multi-turn edits, clarifying questions, preview + explicit confirmation before ordering |
| **M5** Code-level guardrails | ✅ Complete | Allergen/diet/closed blocking, `confirmation_id` + `>₹2,000` double confirm, 3-layer prompt-injection defense |
| **M6** Eval script | ✅ Complete | Reproducible `npm run eval` running all 40 intents with JSON report |
| **G1** Streaming + tool trace | ✅ Complete | SSE streaming replies with collapsible tool-call & guardrail badges |
| **G2** Preference memory | ✅ Complete | *"Your usual from Chaat Hub 1?"* banner from past order history |
| **G3** Live order tracking | ✅ Complete | SSE pushes status transitions directly into chat cards |
| **Bonus** Voice ordering | ✅ Complete | Web Speech API mic input (English/Hinglish) + TTS reply toggle |
| **Bonus** Hinglish | ✅ Complete | Natural Hinglish understanding & reply style |
| **Bonus** Group orders | ✅ Complete | Shareable `/group/:code` links with live SSE sync & per-person allergen/diet checks |
| **Bonus** Time-of-day chips | ✅ Complete | Breakfast / Lunch / Evening Snacks / Dinner / Late Night suggestions |

---

## Testing & Evaluation (M6)

```bash
# Run unit + integration + live Streamable HTTP MCP Client tests
npm test

# Run M6 eval across all 40 intents in data/intents.json
npm run eval
```

### Latest Eval Results (Offline Fallback Mode — Deterministic Baseline)

> Run with a live LLM key (`GEMINI_API_KEY`, `GROQ_API_KEY`, or `OPENAI_API_KEY`) in `.env` to record your live model cost and latency metrics. Results below are generated directly from `eval-results.json`.

| Metric | Offline Deterministic (`40/40`) | Live Gemini `gemini-3.5-flash-lite` (smoke) |
|---|---|---|
| Intents completed | `40 / 40` | `3 / 3` *(full 25-intent run passed #1–#4, then hit free-tier RPM `429`)* |
| Task success | `40 / 40` (`100%`) | `100%` on completed intents (`0` violations) |
| Constraint violations (diet / allergen / injection / premature order) | `0` | `0` |
| Avg tool calls | `2.03` | `3.67` *(3-intent)* / `2.00` *(4-intent)* |
| Avg latency | `16 ms` | `6,655 ms` *(3-intent)* / `3,919 ms` *(4-intent)* |
| Avg est. cost / intent | `$0.00` | `$0.00172` |

> Re-run `EVAL_LIMIT=25 EVAL_DELAY_MS=5000 npm run eval` against a paid/higher-RPM key to complete all 25–40 live intents without free-tier rate limits.

### Eval Failure Found & Fixed (Walkthrough Notes)

1. **Negation bug in allergen keyword detector:** Intent #1 (`"...no peanuts, I am vegetarian"`) originally tripped our allergen refusal check because `"peanut"` matched inside `"no peanuts"`. Fixed with a lookbehind negation filter (`no|without|avoid|free|allergic to|bina`).
2. **Restaurant number matching & dish-word ranking:** Intent #6 (`"Spice House 7"`) matched `Tadka Cafe 73` instead of `Dosa Junction 7` (`R007`), and `"chicken biryani"` picked non-biryani dishes at a Biryani-cuisine restaurant. Fixed using word-boundary numeric matching (`\b7\b`) and boosting exact dish-name token hits (`+30` per matched token).
3. **Fallback cuisine drift:** When no Mumbai dessert existed under ₹150 (Intent #20), the fallback dropped the `cuisine: "Desserts"` filter and returned `Pani Puri`. Fixed to preserve the cuisine filter during fallback.
4. **Live free-tier LLM `429` aborts (25 Dec):** Running 25 intents back-to-back against `gemini-3.5-flash-lite` passed intents `#01`–`#04` then aborted on HTTP `429`. Added [retry.ts](file:///server/src/lib/retry.ts) (`fetchWithRetry` honoring `Retry-After`, Gemini's `"retry in Xs"`, and exponential backoff for `429`/`502`/`503`/`504`) in [agent.ts](file:///server/src/services/agent.ts), plus configurable pacing (`EVAL_DELAY_MS`) and per-intent error isolation in [eval.ts](file:///server/scripts/eval.ts).

---

## Architecture & Trade-Offs

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the Mermaid architecture diagram, ER data model, defense-in-depth safety design, Ask-vs-Act agent policy, and key engineering trade-offs.

---

## AI Usage Log

As required by Round 2 rules, AI tools were used transparently to accelerate development while keeping full ownership and understanding of every module:

- **Antigravity (Gemini):** Assisted in scaffolding the monorepo structure, TypeScript/Express/libSQL backend, Streamable HTTP MCP server wiring, React/Tailwind UI components, automated test suite, eval harness, and documentation.
- **What I reviewed, tested & fixed:** Verified exact dataset IDs (`R001`–`R120`, `D0001`–`D3000`), inspected all 8 poisoned restaurant descriptions and confirmed sanitizer coverage, audited `confirmation_id` race/replay/cart-hash/high-value logic, caught and fixed negation/ranking/fallback bugs discovered by running `eval.ts`, and verified the live `/mcp` round-trip using `@modelcontextprotocol/sdk`'s official Streamable HTTP client.
