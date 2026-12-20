# Swiggy Campus (MCP Prototype) — Rectified Architecture & Claude Code Build Kit (v2.0)

**Competition Context:** Swiggy Food for Thought 2.0 (Part A: Prototype — 30% of Total Score)  
**Product Name:** **Swiggy Campus** — Density-Based Pooled Delivery (**WingCart**) + **AI Campus Concierge** on Swiggy Builders Club MCP + **Campus Access** (Gate Smart Lockers / Bolt) + **Schematic 3D Campus Map**  
**Pilot Campus:** IIT Madras (`12.9915° N, 80.2337° E`)

---

## v2.2 Approved Corrections (SUPERSEDES any conflicting text below)

1. **Demo mode:** `LIVE` is primary (login verified on Food, Instamart and Dineout). Recorded fixtures are the `HYBRID_FALLBACK`, used on failure or HTTP 429, and always show `REPLAYED`. Swiggy rate-limits bursts and may omit `Retry-After`: connect to servers one at a time, keep concurrency low and cache reads.
2. **Real orders are off:** dispatch is `SIMULATED` unless `ENABLE_REAL_ORDERS=true` is set manually. `DEMO_RECORDING=true` always blocks real orders, even if that flag is on. Missing values mean "no real orders". The human click and one-time token are still required.
3. **OAuth redirect:** use only Swiggy's permitted `http://localhost` or `http://localhost/callback` (port 80), never `/api/auth/callback/[server]`. The app itself stays on `http://localhost:3000`.
4. **Whole-hostel pools:** `floor` is the default label only. Any student with the pool's `hostel_id` may join; students from other hostels may not.
5. **Pool states:** `OPEN | AWAITING_DISPATCH | LOCKED | DISPATCHED | AT_LOCKER | DISPATCH_FAILED | REFUNDED | CANCELLED_REFUNDED`.
   - Cutoff with fewer than 2 paid members: `OPEN -> CANCELLED_REFUNDED`, refund in full.
   - Cutoff with 2 or more paid members: `OPEN -> AWAITING_DISPATCH`. Joins are rejected and the pool waits for a human click. Never auto-dispatch.
   - Success: `OPEN | AWAITING_DISPATCH -> LOCKED -> DISPATCHED`. An explicit `SIMULATED` arrival action moves it to `AT_LOCKER`.
   - Failure: `LOCKED -> DISPATCH_FAILED -> REFUNDED`.
6. **Balanced ledger:** per member, `HOLD = items + 4900`. At `LOCKED`, append `SETTLE = items + finalFee` and `REFUND = 4900 - finalFee`, so `HOLD = SETTLE + REFUND`. After a failed dispatch, refund only what is still retained: `HOLD - sum(existing REFUND)`. Total refunds must equal, and never exceed, the hold.
7. **Rs 1000 cap:** applies to the final payable amount including fees and taxes (`to_pay` in the live cart), not the item subtotal. Check an estimate on join and the actual cart **before** locking or settling. If over the cap, reject with `POOL_CAP_REACHED` and leave the pool unsettled.
8. **Redaction:** match whole words within keys (`addressId`, `delivery_lat`), never substrings. `platformFee` and `latencyMs` must survive. Also scrub phone numbers, emails and known address values from free text.
9. **LLM tools:** explicit allowlist, deny by default. `get_addresses` is blocked; server code calls it and never passes its output to the LLM.
10. **Fixtures:** record Food, Instamart, Dineout and every ride venue. Never save the real `get_addresses` response.
11. **Seed data:** commit `data/seed/`; ignore only runtime database files. Calendar entries use `day_offset` and `time_ist`, resolved in `Asia/Kolkata`. If the active event's time has passed, roll it to the next day.
12. **Visuals:** Dineout offer pills are solid green (`#1BA672`) with white text. Keep the "What's on your mind?" cuisine row.
13. **Campus subsidy:** keep Rs 49 -> Rs 5 -> Rs 44. Always show two numbers side by side from `feeComparison`: Swiggy's real charges per head (`real_fee / paidCount`, with its LIVE/RECORDED label) and the Swiggy Campus price. Label the gap "subsidized by batch commission + student ad/sampling revenue". It is a modeled subsidy; never present it as batching savings. The recorded ₹38.93 is real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery. Never call it a delivery fee. Never use SKU `81433895` (shawarma roll, out of stock) in a live call.
14. **Gemini only ranks:** routing is keyword-based with no AI tiebreak. Code does all search, prefetch and filtering. Unknown veg labels never count as vegetarian. Returned SKUs outside the retrieved set are dropped, and the built-in order is used if Gemini fails.
15. **Dineout is read-only:** `client-manager.ts` refuses every Dineout tool that is not a read (`book_table`, `create_cart`, `confirm_order`), whatever the flags say. Swiggy's slot response gives only a count, not times, so never show a time as available. Table bills are estimates from "cost for two" minus the restaurant's own pre-booking offer; bank and new-user coupons are excluded.
16. **Demo command:** `npm run build`, then `npm run demo` (recorded data, built-in ranking, no real orders, fresh campus each start). The Playwright tests run this same command.
17. **Two entry points:** `/` is the workspace in TOUR mode, the stable default that the core e2e tests. `/home` is the Swiggy home shell; its tiles and cuisine row open the workspace. RIDE is a full-screen mode inside the workspace, never required for ordering.
18. **Home shell claims:** no Swiggy logo or photos. Pills state only what the app can back up: the modeled Rs 5 pool price (with its subsidy footnote) and the best recorded Dineout pre-booking offer.
19. **Node version:** use Node.js 22 or newer. The installed `better-sqlite3` requires it, so ignore "Node.js 20" in Section 0.
20. **Ride venues:** seven venues are enough. Domino's at IIT Madras replaces Cream Stone; Nescafe Kiosk is dropped. Every venue, hostel and locker must be within its approach radius of a road centreline.
21. **City Ride positions:** Swiggy's recordings carry no coordinates, despite 8C.1. Pins in `data/seed/city-ride.json` are OpenStreetMap places matched by name and area; unmatched restaurants are left out. City cards use Swiggy search tools only.
22. **City Ride map:** everything is served from `public/city` (PMTiles, streets, MapLibre worker) and prepared by `scripts/build-city.mjs`; rerun it after updating `maplibre-gl`. Never use live tiles. `NEXT_PUBLIC_CITY_RIDE` is read at build time. Keep the OpenStreetMap credit and the note on illustrative trees and heights on screen.
23. **City Ride gates:** riders leave only by the Main Gate, despite 8C. No recorded restaurant is a short ride from the Velachery or Taramani gates. Add a gate to `OPEN_GATES` only when one is.
24. **Build folders:** `next dev` uses `.next-dev`; builds and the demo use `.next`. `npm run demo` rebuilds when its sources changed.
25. **Campus data:** the mess menu and calendar are our own seed data. Badge them `CAMPUS DATA` or `SIMULATED`, never `LIVE` or `REPLAYED`. `messRadar()` judges the mess from its dishes. `calendarFor()` picks the quiz from the student's uploaded timetable (`students.ingested_calendar_json`), else the campus calendar; `campus_context.active_calendar_event` is no longer used. The upload is simulated and reads no file.
26. **Dishes and split:** `GET /api/menu` lists dishes already looked up and calls no Swiggy tool. `POST /api/pools/[poolId]/items` adds dishes after paying: one extra `HOLD` for the dishes, never a second fee, and the ₹1000 cap still applies. Its `mateId` plays a simulated friend, enforces their diet and is refused when real orders are on. The split comes from `splitPool()`, which uses the ledger's own `settleMember()`; never calculate it anywhere else.
27. **People on the TOUR map:** `FIGURES` in `src/lib/scene/figures.ts` are decoration. Keep the `SIMULATED PEOPLE` badge, never give them names or Swiggy orange, and keep them still under `prefers-reduced-motion`. They make TOUR redraw every frame, so measure the frame rate after adding more. From 1700px wide the map takes most of the height, and the wire inspector grows while a row is open.

---

## 0. How to Use This Document (Claude Code CLI Only)

> **Important:** Do **not** use Claude Pro Web chat to build this—web chat has no local repo, cannot run `npm run build`, cannot complete `http://localhost:3000` OAuth callbacks, and cannot execute `vitest`/`playwright` gates. Use **Claude Code CLI** in a local terminal.

1. Create an empty directory `swiggy-campus-mcp` and save this file inside as `CLAUDE.md`.
2. Ensure **Node.js 20 LTS** is active (required for prebuilt `better-sqlite3` binaries; run `npm rebuild better-sqlite3` if needed).
3. Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY`, `ENCRYPTION_SECRET` (32-byte hex), and `NEXT_PUBLIC_BASE_URL=http://localhost:3000`.
4. Run `claude` in the directory and execute **Phase 0 through Phase 6** sequentially from **Section 10**. **Never advance to the next phase until the current phase's automated Verification Gate passes.** (The 3D ride map and Swiggy visual system are **Phase 7**, in Sections 11–14 of this document.)

---

## 1. Non-Negotiable Architectural Invariants

1. **Strict Vertical Isolation:** One `WingCart` pool maps to **one** Swiggy MCP server (`food` or `im`) and **one** restaurant/store. Never mix Food and Instamart items in one pool or cart.
2. **Dynamic Tool Discovery (Zero Hardcoding):** Read all tool names, JSON Schemas, and tool counts dynamically from `tools/list` into `mcp_tool_catalog`. Never hardcode tool counts (e.g., `20/16/11`) or invent tool names.
3. **Unified Response Unwrapping:** Parse every MCP tool result through a single `readToolData()` helper: try `result.structuredContent` $\rightarrow$ parse JSON in `result.content[0].text` $\rightarrow$ unwrap `{ success, data }`.
4. **Strict LLM Tool Allowlist:** The AI Concierge may **only** call read/discovery and cart-draft tools. It may **never** call `place_food_order`, `checkout`, `book_table`, `flush_food_cart`, `clear_cart`, or `delete_address`. Order execution is callable **only** from `pool-engine.ts` after an explicit human click + one-time dispatch token.
5. **Safe, Idempotent Dispatch & ₹1000 Cap:** Every pool enforces `max_members` and `max_basket_paise` (`100000` paise = ₹1000 Builders Club Food cap). Dispatch is idempotent, requires a human confirm click (never auto-dispatches on a timer), and handles `DISPATCH_FAILED` $\rightarrow$ `REFUNDED` cleanly.
6. **Redacted Telemetry & Honest Simulation Labels:** Every MCP call is redacted (no PII/addresses/phone/tokens), persisted, and streamed over `/api/events`. Replayed fixture calls MUST show a visible `REPLAYED` badge; simulated escrow, joins, and locker PINs MUST show a subtle `SIMULATED` badge.
7. **Integer Paise & Append-Only Ledger:** Store all monetary values as integer paise (`100 paise = ₹1`) in an append-only `ledger_entries` table (`HOLD`, `SETTLE`, `REFUND`). Authorize the worst-case `4900` paise (₹49) hold on every lock and settle once at `LOCKED`.

---

## 2. Technology Stack & Exact Repository Structure

Single unified **Next.js 15 (App Router) + TypeScript** repository pinned to `http://localhost:3000` (exact OAuth redirect URI match; fail fast at startup if `NEXT_PUBLIC_BASE_URL !== "http://localhost:3000"`).

| Layer                | Technology / Library                                      | Notes & Version Pinning                                                |
| :------------------- | :-------------------------------------------------------- | :--------------------------------------------------------------------- |
| **Framework**        | Next.js 15 (App Router), React 19, TypeScript 5.x         | `next.config.ts` MUST set `serverExternalPackages: ['better-sqlite3']` |
| **MCP Client**       | `@modelcontextprotocol/sdk`                               | `Client` + `StreamableHTTPClientTransport` only (no `stdio`)           |
| **LLM Provider**     | `@google/genai` (single provider for demo)                | Keep thin adapter interface; validate all outputs with `zod`           |
| **Persistence**      | `better-sqlite3` + `drizzle-orm`                          | Local SQLite at `./data/swiggy-campus.db` (gitignored)                 |
| **3D Visualization** | `three`, `@react-three/fiber@^9`, `@react-three/drei@^10` | Pinned for React 19; loaded via `next/dynamic(..., { ssr: false })`    |
| **UI & State**       | Tailwind CSS, `lucide-react`, `zustand`                   | Single `/api/events` SSE subscription in Zustand                       |
| **Testing**          | `vitest`, `@playwright/test`                              | Automated unit, eval, and end-to-end smoke gates                       |

### Exact Directory Layout

```text
swiggy-campus-mcp/
├── CLAUDE.md                           # This specification
├── README.md                           # Setup, OAuth instructions, demo runbook
├── .env.example                        # Template for GEMINI_API_KEY, ENCRYPTION_SECRET, etc.
├── .env.local                          # Local secrets (gitignored)
├── package.json
├── next.config.ts                      # serverExternalPackages: ['better-sqlite3']
├── drizzle.config.ts
├── scripts/
│   ├── record-fixtures.ts              # Phase 0: Runs live DCR/login/tools/list/search & saves fixtures
│   └── verify-mcp.ts                   # Diffs live mcp_tool_catalog against expected capabilities
├── tests/
│   ├── density-pricing.test.ts         # Vitest: paise math, ₹49 hold, refund settlement, ₹1000 cap
│   ├── pool-engine.test.ts             # Vitest: state machine, eviction, DISPATCH_FAILED, idempotency
│   ├── tool-adapter.test.ts            # Vitest: Gemini schema sanitizer + readToolData() + allowlist
│   ├── concierge-eval.test.ts          # Vitest: 10 deterministic prompts (vertical, budget, veg, pool)
│   └── e2e-smoke.spec.ts               # Playwright: full 90-second user journey smoke test
├── data/                               # seed/ is committed
│   ├── swiggy-campus.db                # SQLite runtime database (gitignored)
│   └── seed/
│       ├── campus-context.json         # IITM hostels, lockers, mess menu, academic calendar
│       ├── students-graph.json         # Seeded students + past order-mates graph
│       ├── ride-world.json             # v2.1: schematic sample-area layout for RIDE mode (Section 12)
│       └── mcp-fixtures.json           # Recorded from REAL Swiggy MCP calls via record-fixtures.ts
└── src/
    ├── instrumentation.ts              # Startup URL check + periodic lazy cutoff evaluator
    ├── app/
    │   ├── layout.tsx
    │   ├── page.tsx                    # Main 3-pane workspace
    │   └── api/
    │       ├── auth/
    │       │   ├── connect/[server]/route.ts   # OAuth 2.1 + PKCE + DCR + signed state cookie
    │       │   ├── callback/[server]/route.ts  # Validates cookie/state, exchanges & encrypts tokens
    │       │   └── status/route.ts             # Connection health, live tool counts, mode
    │       ├── concierge/
    │       │   └── chat/route.ts               # Deterministic prefetch + single LLM rank + zod validation
    │       ├── pools/
    │       │   ├── route.ts                    # GET active pools (lazy cutoff eval), POST create pool
    │       │   └── [poolId]/
    │       │       ├── pay-lock/route.ts       # Transactional ₹4900 paise hold + projected fee broadcast
    │       │       ├── invite/route.ts         # Pings past order-mates + schedules simulated join
    │       │       ├── dispatch-token/route.ts # Issues 1-time CSRF/confirm token for human click
    │       │       └── dispatch/route.ts       # Validates token, checks ₹1000 cap, idempotent MCP order
    │       ├── campus/
    │       │   └── context/route.ts            # GET/PATCH active scenario (Mess Radar, Quiz Night, Dineout)
    │       ├── dineout/
    │       │   └── plan/route.ts               # Bonus flow: read-only Dineout MCP discovery + split
    │       └── events/
    │           └── route.ts                    # Unified SSE (runtime='nodejs', force-dynamic)
    ├── lib/
    │   ├── runtime/
    │   │   └── singletons.ts           # globalThis registry for db, mcpManager, eventBus, refreshMutex
    │   ├── security/
    │   │   ├── crypto.ts               # AES-256-GCM encrypt/decrypt for OAuth tokens
    │   │   ├── redactor.ts             # Strips PII (addresses, phone, addressId, lat/lng, payment IDs)
    │   │   └── session.ts              # Signed HttpOnly student session & OAuth state cookies + Origin check
    │   ├── db/
    │   │   ├── schema.ts               # Drizzle SQLite schema (12 tables)
    │   │   ├── index.ts                # globalThis singleton DB + auto-seed
    │   │   └── seed.ts                 # Idempotent IITM seeder
    │   ├── mcp/
    │   │   ├── oauth-pkce.ts           # RFC 7591 DCR, PKCE S256, single-flight token refresh mutex
    │   │   ├── client-manager.ts       # StreamableHTTP client, readToolData(), 404 re-init, HYBRID fallback
    │   │   ├── event-bus.ts            # Typed EventEmitter (mcp.call, pool.updated, scenario.changed, auth.required)
    │   │   └── tool-adapter.ts         # Allowlist enforcement + Gemini OpenAPI schema sanitizer
    │   ├── domain/
    │   │   ├── density-pricing.ts      # Integer paise tier math, live fee split, ledger settlement
    │   │   ├── pool-engine.ts          # Transactional state machine + ₹1000 cap + DISPATCH_FAILED
    │   │   └── context-resolver.ts     # Mess Radar, Academic Calendar, Schedule, Open Pools
    │   └── agent/
    │       └── concierge.ts            # Deterministic router, parallel prefetch, code-side filter, 1 LLM call
    └── components/
        ├── map/
        │   ├── CampusScene3D.tsx       # Schematic 3D IITM map (1 camera, 3 presets, dynamic ssr:false). v2.1: reused as TOUR mode.
        │   ├── HostelNode.tsx          # Low-poly hostel + density ring + <Html> badge (max 4)
        │   ├── RestaurantPin.tsx       # Schematic Bolt pin + hover card hydrated from Food MCP
        │   └── LockerPin.tsx           # Gate Smart Locker marker
        ├── concierge/
        │   ├── ConciergeChat.tsx       # NL prompt bar, scenario chips, hydrated pick cards
        │   └── ContextBanner.tsx       # Mess Radar, Schedule, Exam Fuel badges
        ├── pool/
        │   ├── WingCartDrawer.tsx      # Density meter, ₹1000 cap bar, Pay-to-Lock (SIMULATED), Dispatch confirm
        │   ├── PastOrderMates.tsx      # 1-tap co-orderer invite list
        │   └── LockerDeliveryCard.tsx  # Swiggy Order ID, Locker PIN (SIMULATED), settled refund ledger
        ├── telemetry/
        │   └── McpWireInspector.tsx    # Compact 1-line rows + REPLAYED badge + expandable hero JSON
        └── dineout/
            └── DineoutBonusModal.tsx   # Read-only Dineout discovery + 6-seat floor plan + bill split
```

_(v2.1 adds `src/components/ride/`, `src/lib/ride/`, and `src/app/api/ride/venues/route.ts` — see Section 12.)_

---

## 3. Swiggy MCP Integration, OAuth 2.1 & Error Contract

### Upstream MCP Endpoints

- `food`: `https://mcp.swiggy.com/food` (Food discovery, `search_menu`, `update_food_cart`, `get_food_cart`, `place_food_order`, `get_food_orders`, `get_addresses`)
- `im`: `https://mcp.swiggy.com/im` (Instamart discovery, cart, `checkout`)
- `dineout`: `https://mcp.swiggy.com/dineout` (Read-only discovery & slots; `book_table` strictly blocked)

_(Note: Never hardcode these names in business logic—populate `mcp_tool_catalog` from `tools/list` on connect and resolve tools dynamically.)_

### OAuth 2.1 + PKCE + Single-Flight Refresh (`src/lib/mcp/oauth-pkce.ts`)

1. **Single-Token Check (Phase 0):** Test during Phase 0 whether one OAuth token works across `/food`, `/im`, and `/dineout`. If yes, collapse to a single login flow and share the encrypted session row; otherwise maintain per-server rows.
2. **Dynamic Client Registration (RFC 7591):** Register public client (`token_endpoint_auth_method: "none"`) with exact `http://localhost:3000/api/auth/callback/[server]` redirect URIs.
3. **PKCE + CSRF Protection:** Generate 64-byte `code_verifier` (`S256`), store `(state, code_verifier, server, expires_at = now + 10m)` in `oauth_states`, and set a signed `HttpOnly; SameSite=Lax` cookie holding `state`. Validate both cookie and DB TTL on callback.
4. **Token Encryption:** Encrypt `access_token` and `refresh_token` with **AES-256-GCM** (`src/lib/security/crypto.ts`) using `ENCRYPTION_SECRET` before writing to `mcp_sessions`.
5. **Single-Flight Refresh Mutex:** Swiggy rotates refresh tokens on every refresh. Guard token refresh with a per-server Promise mutex on `globalThis` so concurrent requests never race. Persist the new `(access_token, refresh_token, expires_at)` in a single SQLite transaction before retrying.

### Unified Response Unwrapper (`readToolData()`)

```typescript
export function readToolData(rawResult: unknown): {
  ok: boolean;
  data: unknown;
  error?: string;
} {
  // 1. Check result.structuredContent
  // 2. Fallback: JSON.parse(result.content?.[0]?.text)
  // 3. Unwrap Swiggy's { success, data, error } envelope if present
}
```

### Swiggy MCP Error Classification Contract

| HTTP / Protocol Code           | Meaning                              | Required System Action                                                                                                                                                                |
| :----------------------------- | :----------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `401 Unauthorized`             | Access token expired                 | Acquire single-flight refresh mutex $\rightarrow$ refresh token $\rightarrow$ retry once. If refresh fails, emit `auth.required`.                                                     |
| `419 Session Revoked`          | Swiggy session revoked               | Clear session, emit `auth.required` with `reason: "SESSION_REVOKED"`, show UI banner: _"Swiggy session revoked — log in again via phone + OTP."_                                      |
| `403 Forbidden`                | Scope too narrow / invite restricted | Do not retry; log error and surface fallback option (`HYBRID_FALLBACK`).                                                                                                              |
| `400 invalid_grant`            | Refresh token invalid/consumed       | Do not retry; clear session and require fresh OAuth login.                                                                                                                            |
| `404` (stale `Mcp-Session-Id`) | Streamable HTTP session expired      | Re-run MCP `initialize` once and retry **safe read-only tools only** (never retry order/mutation tools).                                                                              |
| `429 Too Many Requests`        | Rate limited                         | Respect `Retry-After` header; exponential backoff (max 2 retries: `500ms`, `1500ms`).                                                                                                 |
| `500 / 5xx`                    | Upstream server error                | For reads: retry with backoff (max 2). For `place_food_order`: **DO NOT blind retry**; call `get_food_orders` to check if order succeeded, else transition pool to `DISPATCH_FAILED`. |

---

## 4. Security Boundaries & PII Redaction

1. **LLM Tool Allowlist (`src/lib/mcp/tool-adapter.ts`):**
   - **Allowed for LLM:** Read-only discovery tools (e.g., `search_restaurants`, `search_menu`, Instamart product search, Dineout read-only search/slots). `get_addresses` is server-only (v2.2).
   - **Explicitly Blocked from LLM:** `place_food_order`, `checkout`, `book_table`, `flush_food_cart`, `clear_cart`, `delete_address`, and any tool matching `/(place|order|checkout|book|delete|flush|clear|pay)/i`.
2. **Telemetry PII Redaction (`src/lib/security/redactor.ts`):**
   - Before writing to `mcp_telemetry_logs` or emitting to `/api/events`, recursively redact keys containing one of these as a **whole word** (after splitting camelCase/snake_case): address, phone, mobile, email, lat, lng, latitude, longitude, payment, token, authorization, cookie (replacing with `"[REDACTED]"`). `platformFee` and `latencyMs` must not match.
   - Always use a dedicated test Swiggy account for all development and screen recordings.
3. **Local API Hardening:**
   - Bind Next.js dev server to `localhost` (`-H localhost -p 3000`).
   - Verify `Origin` header on all `POST`/`PATCH` routes matches `http://localhost:3000`.
   - Derive `studentId` from a signed `HttpOnly` session cookie (seeded to `stu_arjun` on first visit), never blindly trusting body `studentId` for privileged actions.
   - `POST /api/pools/[poolId]/dispatch` requires a single-use `dispatchToken` issued by `POST /api/pools/[poolId]/dispatch-token` when the user clicks the confirmation button.
4. **Prompt Injection Defense:**
   - Strip Swiggy restaurant/menu tool outputs to whitelisted fields (`skuId`, `name`, `pricePaise`, `isVeg`, `rating`, `etaMins`) and wrap in `<tool_data>...</tool_data>` delimiters before passing to Gemini.
   - Validate Gemini's JSON response with `zod` and drop any recommended `skuId` not present in the retrieved tool set.

---

## 5. Complete SQLite Database Schema (`src/lib/db/schema.ts`)

All timestamps are stored as **UTC ISO-8601 strings** (rendered in IST on the frontend). All money columns are **integer paise** (`100 paise = ₹1`).

1. **`students`**: `id` (PK), `name`, `hostel_id`, `floor`, `budget_default_paise` (`12000`), `dietary_pref` (`"VEG" | "NON_VEG" | "EGGETARIAN"`), `equipment` (`"NONE" | "ELECTRIC_KETTLE"`), `schedule_json`.
2. **`order_mates_graph`**: `id` (PK), `student_id`, `mate_id`, `shared_orders_count`, `last_ordered_together`, `usual_craving_tag`.
3. **`wing_pools`**: `id` (PK), `vertical` (`"FOOD" | "INSTAMART"`), `hostel_id`, `floor`, `drop_point_id`, `merchant_id`, `merchant_name`, `window_label`, `cutoff_at` (UTC ISO), `min_members` (`2`), `max_members` (`8`), `max_basket_paise` (`100000` = ₹1000 cap), `status` (`"OPEN" | "LOCKED" | "DISPATCHED" | "DISPATCH_FAILED" | "AT_LOCKER" | "CANCELLED_REFUNDED"`), `idempotency_key`, `swiggy_order_id`, `live_swiggy_fee_paise` (nullable; populated from `get_food_cart`), `locker_pin`.
4. **`pool_members`**: `id` (PK), `pool_id` (FK), `student_id` (FK), `items_json` (`[{ skuId, name, qty, unitPricePaise, subtotalPaise }]`), `items_subtotal_paise`, `payment_status` (`"UNPAID" | "PAID_LOCKED" | "EVICTED" | "REFUNDED"`), `joined_at`.
5. **`ledger_entries`** _(Append-Only Financial Ledger)_: `id` (PK), `pool_id` (FK), `student_id` (FK), `entry_type` (`"HOLD" | "SETTLE" | "REFUND"`), `amount_paise` (integer), `reason`, `created_at`. _(Never overwrite money columns—derive balances and refunds from `ledger_entries`.)_
6. **`campus_context`**: `id` (PK `"default_iitm"`), `campus_name`, `lat`, `lng`, `active_day`, `mess_menu_json`, `active_calendar_event`.
7. **`chat_messages`**: `id` (PK), `student_id`, `role` (`"user" | "assistant"`), `content_json`, `created_at`.
8. **`mcp_tool_catalog`**: `id` (PK `${server}:${name}`), `server`, `name`, `description`, `input_schema_json`, `is_llm_allowed` (boolean), `updated_at`.
9. **`mcp_oauth_clients`**: `server` (PK), `client_id`, `authorization_endpoint`, `token_endpoint`, `created_at`.
10. **`oauth_states`**: `state` (PK), `server`, `code_verifier`, `expires_at`.
11. **`mcp_sessions`**: `server` (PK), `access_token_enc` (AES-256-GCM), `refresh_token_enc` (AES-256-GCM), `expires_at`.
12. **`mcp_telemetry_logs`**: `id` (PK), `timestamp`, `server`, `tool_name`, `args_redacted_json`, `response_redacted_json`, `latency_ms`, `status` (`"OK" | "ERROR" | "REPLAYED"`).

---

## 6. Core Business Engines (Deterministic Logic)

### A. Density Pricing, Live Fee Split & Append-Only Ledger (`src/lib/domain/density-pricing.ts`)

- **Policy Tier Curve (Paise):** `1 member = 4900` (₹49), `2 members = 2500` (₹25), `3 members = 1500` (₹15), `4+ members = 500` (₹5).
- **LIVE Mode Truthfulness:** When `get_food_cart` returns real Swiggy delivery + platform fees (`live_swiggy_fee_paise`), display **`Math.ceil(live_swiggy_fee_paise / paidCount)`** as the _Real Batched Fee per Head_, alongside the _Swiggy Campus Policy Tier_ (subsidized by basket commission + student ad/sampling revenue, as modeled on Slide 4).
- **Consistent Escrow & Refund Math:**
  1. On `PAY_AND_LOCK`, append a `HOLD` entry of `4900` paise (₹49 worst-case fee) + `items_subtotal_paise` to `ledger_entries`.
  2. While `status === "OPEN"`, UI displays **"Projected Fee"** (`getPerHeadFeePaise(paidCount)`) and **"Projected Refund"** (`4900 - projectedFee`).
  3. On transition to `LOCKED`, settle **once**: append `SETTLE` (`finalFeePaise`) and `REFUND` (`4900 - finalFeePaise`) to `ledger_entries` for every `PAID_LOCKED` member. (At 4 members, every paid member—including member #1—receives an exact `4400` paise / ₹44 refund.)

### B. Transactional Pool State Machine & ₹1000 Cap (`src/lib/domain/pool-engine.ts`)

- Wrap `PAY_AND_LOCK` in `db.transaction()` to prevent races between user clicks and simulated joins.
- **₹1000 Cap Guard:** Before adding items or dispatching, verify `sum(paidMembers.items_subtotal_paise) + newItemsPaise <= pool.max_basket_paise` (`100000`). If exceeded, reject join with `POOL_CAP_REACHED` and offer to open a second split pool.
- **Cutoff Evaluation:** Run lazily on `GET /api/pools` and periodically via `src/instrumentation.ts` (never `setTimeout` inside a route handler).
- **Human-Confirmed Dispatch (`POST /api/pools/[poolId]/dispatch`):**
  1. Validate one-time `dispatchToken`.
  2. Evict `UNPAID` members (`payment_status = "EVICTED"`).
  3. If `paidMembers.length < pool.min_members`: transition to `CANCELLED_REFUNDED`, append full `REFUND` ledger entries, and abort.
  4. Otherwise: transition to `LOCKED`, settle density refunds once in `ledger_entries`, aggregate items by `skuId`, push to upstream Swiggy MCP cart (`update_food_cart` / Instamart cart), verify `get_food_cart` total $\le ₹1000$, and execute `place_food_order` (COD) with `idempotency_key`.
  5. **Failure Handling:** On upstream 5xx, check `get_food_orders` first. If order was not created, transition to `DISPATCH_FAILED` $\rightarrow$ `REFUNDED` and append full `REFUND` entries.
  6. Emit `pool.updated` on `/api/events`.

---

## 7. AI Campus Concierge Orchestration (`src/lib/agent/concierge.ts`)

1. **Deterministic Vertical Router:** Inspect `campus_context.active_calendar_event` and keywords first (`"quiz"`, `"energy drink"`, `"coffee"`, `"kettle"`, `"maggi"` $\rightarrow$ `INSTAMART`; meals/lunch/dinner $\rightarrow$ `FOOD`; Gemini tiebreak only if ambiguous). If a prompt spans both verticals (e.g., _"energy drink and lunch"_), return **two** separate pool suggestions (`FOOD` + `INSTAMART`).
2. **Parallel Prefetch (Beats 20-Second Demo Window):**
   - Do **not** run a slow sequential LLM tool loop.
   - Code runs `search_restaurants` (or Instamart search) $\rightarrow$ parallel `search_menu` for top 3 matches $\rightarrow$ emits progress over `/api/events`.
3. **Code-Side Filtering (Zero LLM Arithmetic):**
   - Filter items strictly in TypeScript:
     - `item.isVeg === true` if `student.dietary_pref === "VEG"`.
     - `item.pricePaise + projectedPoolFeePaise <= student.budget_default_paise`.
     - Equipment compatibility (`ELECTRIC_KETTLE`).
4. **Single LLM Ranking Call:**
   - Pass the filtered, stripped candidate list inside `<tool_data>` delimiters to Gemini (`@google/genai`) with a `zod`-enforced JSON schema.
   - Hydrate final UI cards (`skuId`, `name`, `pricePaise`) strictly from the retrieved tool map by `skuId`—drop any hallucinated ID.

---

## 8. Frontend, Schematic 3D Map & Unified `/api/events`

1. **Unified SSE Channel (`GET /api/events`):**
   - Export `export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`.
   - Subscribes to `globalThis.__eventBus` and streams typed events: `mcp.call`, `pool.updated`, `scenario.changed`, `auth.required`.
   - Zustand store subscribes once on mount so simulated joins, fee drops, 3D hostel rings, and Wire Inspector rows update instantaneously.
2. **Schematic 3D Campus Map (`CampusScene3D.tsx`):**
   - Loaded via `dynamic(() => import('./CampusScene3D'), { ssr: false })`.
   - Label clearly in corner: **`SCHEMATIC MAP • LIVE MCP DATA`**.
   - **1 Camera with 3 Saved Presets** (_Campus Overview_, _Jamuna Hostel_, _Main Gate Locker_)—no Walk or free Fly modes. _(v2.1 adds a separate free-roam RIDE mode; see Section 11.2.)_
   - Max 4 `<Html>` hostel badges to maintain 60 fps during screen capture.
   - Hovering a restaurant pin shows real MCP data (name, rating, top dish); positions are schematic.
3. **Readable Wire Inspector (`McpWireInspector.tsx`):**
   - Compact 1-line rows (`[server]` `tool_name` `latencyMs` `OK | REPLAYED | ERROR`) so text is readable at 1080p video scale. Click to expand sanitized JSON for the 2 hero calls.
4. **Honest Simulation Badges:**
   - Label Pay-to-Lock as `SIMULATED ESCROW`, simulated co-orderer joins as `SIMULATED JOIN`, Smart Locker PIN as `SIMULATED LOCKER`, and fixture replays as `REPLAYED`.

---

## 9. Complete API Contract

| Method & Path                             | Request                                                                             | Response & Side Effects                                                                                                                                         |
| :---------------------------------------- | :---------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/auth/connect/[server]`          | `server ∈ {food, im, dineout}`                                                      | DCR + PKCE + signed `HttpOnly` state cookie (10m TTL) $\rightarrow$ `302` to Swiggy OAuth                                                                       |
| `GET /api/auth/callback/[server]`         | `?code=...&state=...`                                                               | Validates cookie + DB state, exchanges & AES-256-GCM encrypts tokens, populates `mcp_tool_catalog`                                                              |
| `GET /api/auth/status`                    | None                                                                                | `{ servers: { food: { connected, toolCount }, im: ..., dineout: ... }, mode }`                                                                                  |
| `POST /api/concierge/chat`                | `{ message, scenarioOverride? }`                                                    | Deterministic router $\rightarrow$ parallel MCP prefetch $\rightarrow$ code-side filter $\rightarrow$ 1 Gemini rank call $\rightarrow$ persists `chat_messages` |
| `GET /api/pools`                          | `?hostelId=...`                                                                     | Runs lazy cutoff eval, returns pools with hydrated members, `projectedFeePaise`, `basketTotalPaise`, `maxBasketPaise`                                           |
| `POST /api/pools`                         | `{ vertical, hostelId, floor, dropPointId, merchantId, merchantName, windowLabel }` | Creates `OPEN` pool (`max_basket_paise: 100000`)                                                                                                                |
| `POST /api/pools/[poolId]/pay-lock`       | `{ items[] }`                                                                       | Transactional: checks ₹1000 cap, appends `4900` paise `HOLD` ledger entry, emits `pool.updated`                                                                 |
| `POST /api/pools/[poolId]/invite`         | `{ targetMateId }`                                                                  | Schedules 2.5s simulated co-orderer `PAY_AND_LOCK` + emits `pool.updated` via `/api/events`                                                                     |
| `POST /api/pools/[poolId]/dispatch-token` | None                                                                                | Issues single-use confirm token bound to `poolId` and session cookie                                                                                            |
| `POST /api/pools/[poolId]/dispatch`       | `{ dispatchToken }`                                                                 | Validates token, settles `ledger_entries`, checks ₹1000 cap, idempotent MCP cart/order (`DISPATCHED` or `DISPATCH_FAILED`), emits `pool.updated`                |
| `GET /api/campus/context`                 | None                                                                                | Active `campus_context`, session student profile, ranked `order_mates_graph`                                                                                    |
| `PATCH /api/campus/context`               | `{ preset: "POST_LAB_LUNCH" \| "QUIZ_NIGHT" \| "DINEOUT_PLAN" }`                    | Updates scenario and emits `scenario.changed`                                                                                                                   |
| `POST /api/dineout/plan`                  | `{ partySize: 6, timeSlot, perHeadBudgetPaise }`                                    | Read-only Dineout MCP discovery + split preview (`book_table` blocked)                                                                                          |
| `GET /api/events`                         | `Accept: text/event-stream`                                                         | Unified SSE stream (`mcp.call`, `pool.updated`, `scenario.changed`, `auth.required`)                                                                            |

_(v2.1 adds `GET /api/ride/venues` — see Section 12.)_

---

## 10. Copy-Paste Build Prompts for Claude Code (Phases 0–6)

### Phase 0 Prompt: Live-Access Spike & Fixture Recorder (DO FIRST)

> Read `CLAUDE.md`. Execute **Phase 0**:
>
> 1. Initialize a minimal TypeScript + `@modelcontextprotocol/sdk` workspace with `.env.example`, `scripts/record-fixtures.ts`, and `scripts/verify-mcp.ts`.
> 2. Implement OAuth 2.1 DCR + PKCE (`S256`) on `http://localhost:3000/api/auth/callback/food` to connect to `https://mcp.swiggy.com/food` (and test whether the same token works on `/im` and `/dineout`).
> 3. Run `tools/list`, one `search_restaurants`, one `search_menu`, and one `get_food_cart` call. Save the raw (redacted) responses to `data/seed/mcp-fixtures.json`.
>    **Verification Gate:** `npx tsx scripts/record-fixtures.ts` prints the exact live tool counts and names from Swiggy MCP and writes `data/seed/mcp-fixtures.json`. Confirm whether `LIVE` or `HYBRID_FALLBACK` will be the primary demo mode.

### Phase 1 Prompt: Scaffold, 12-Table Schema, Singletons & Seed

> Execute **Phase 1** from `CLAUDE.md`:
>
> 1. Scaffold Next.js 15 (App Router, TypeScript, Tailwind) with `serverExternalPackages: ['better-sqlite3']` in `next.config.ts`. Install `@modelcontextprotocol/sdk`, `@google/genai`, `zod`, `better-sqlite3`, `drizzle-orm`, `three`, `@react-three/fiber@^9`, `@react-three/drei@^10`, `lucide-react`, `zustand`, `vitest`, `@playwright/test`.
> 2. Implement `src/lib/runtime/singletons.ts` (`globalThis` registry), `src/instrumentation.ts` (startup `localhost:3000` check), `src/lib/db/schema.ts` (all 12 tables with integer paise & `ledger_entries`), and `src/lib/db/seed.ts`.
> 3. Implement `GET/POST /api/pools` and `GET/PATCH /api/campus/context`.
>    **Verification Gate:** `npx tsc --noEmit && npm run build` passes; starting the server creates `./data/swiggy-campus.db` and `GET /api/pools` returns seeded Jamuna Floor 2 pool.

### Phase 2 Prompt: MCP Client, Encrypted OAuth, Redacted Telemetry & `/api/events`

> Execute **Phase 2** from `CLAUDE.md`:
>
> 1. Implement `src/lib/security/crypto.ts` (AES-256-GCM), `redactor.ts` (PII stripper), and `session.ts` (signed `HttpOnly` cookies + `Origin` check).
> 2. Implement `src/lib/mcp/oauth-pkce.ts` (DCR, PKCE, 10m state TTL, single-flight refresh mutex), `client-manager.ts` (`readToolData()`, Swiggy `401/419/403/400/404/429/500` handling, `mcp_tool_catalog` sync, `HYBRID_FALLBACK` with `REPLAYED` status), and `tool-adapter.ts` (strict LLM allowlist + Gemini schema sanitizer).
> 3. Implement `src/lib/mcp/event-bus.ts` and `GET /api/events` (`runtime = 'nodejs'`, `force-dynamic`).
>    **Verification Gate:** `npx tsc --noEmit && npx vitest run tests/tool-adapter.test.ts` passes (proving `place_food_order`/`checkout`/`book_table` are blocked from LLM, `readToolData()` unwraps all 3 formats, and PII is redacted).

### Phase 3 Prompt: Density Pricing, Ledger, ₹1000 Cap & Safe Dispatch

> Execute **Phase 3** from `CLAUDE.md`:
>
> 1. Implement `src/lib/domain/density-pricing.ts` (integer paise, `4900` paise hold, live fee split from `get_food_cart`, single settlement at `LOCKED` in `ledger_entries`).
> 2. Implement `src/lib/domain/pool-engine.ts` (`db.transaction()` for `pay-lock`, `100000` paise cap guard, lazy cutoff + `instrumentation.ts` check, `DISPATCH_FAILED` $\rightarrow$ `REFUNDED`, `get_food_orders` check on 5xx, idempotency key).
> 3. Wire `POST /api/pools/[poolId]/pay-lock`, `/invite`, `/dispatch-token`, and `/dispatch`.
>    **Verification Gate:** `npx tsc --noEmit && npx vitest run tests/density-pricing.test.ts tests/pool-engine.test.ts` passes (proving ₹49 hold $\rightarrow$ ₹44 refund at 4 members, ₹1000 cap rejection, unpaid eviction, and `DISPATCH_FAILED` refund).

### Phase 4 Prompt: AI Campus Concierge (Prefetch + Code-Side Filter)

> Execute **Phase 4** from `CLAUDE.md`:
>
> 1. Implement `src/lib/domain/context-resolver.ts` and `src/lib/agent/concierge.ts` (deterministic vertical router, parallel MCP prefetch, code-side budget/veg/kettle filtering, single Gemini ranking call with `<tool_data>` delimiters and `zod` output validation).
> 2. Wire `POST /api/concierge/chat` persisting to `chat_messages`.
> 3. Write `tests/concierge-eval.test.ts` with 10 fixed prompts covering Food, Instamart, mixed-vertical, tight budget, and VEG enforcement.
>    **Verification Gate:** `npx tsc --noEmit && npx vitest run tests/concierge-eval.test.ts` passes 10/10 deterministically.

### Phase 5 Prompt: Three-Pane UI, Schematic 3D Map & Playwright Smoke Test

> Execute **Phase 5** from `CLAUDE.md`:
>
> 1. Build `src/app/page.tsx` with Zustand subscribed once to `/api/events`, live tool-count header pills (from `tools/list`), `419` re-login banner, and 3 scenario toggles.
> 2. Build `CampusScene3D.tsx` (`ssr: false`, 1 camera with 3 presets, `SCHEMATIC MAP` label, max 4 hostel `<Html>` badges, MCP-hydrated restaurant hover cards).
> 3. Build `ConciergeChat.tsx`, `WingCartDrawer.tsx` (`SIMULATED ESCROW` badge, ₹1000 cap bar, 1-click dispatch confirm), `PastOrderMates.tsx`, `LockerDeliveryCard.tsx`, and 1-line `McpWireInspector.tsx` (`REPLAYED` badge).
> 4. Write `tests/e2e-smoke.spec.ts` covering the full journey.
>    **Verification Gate:** `npx tsc --noEmit && npm run build && npx playwright test tests/e2e-smoke.spec.ts` passes with zero console errors.

### Phase 6 Prompt: Read-Only Dineout Bonus & Demo Hardening

> Execute **Phase 6** from `CLAUDE.md`:
>
> 1. Build `POST /api/dineout/plan` (read-only Dineout MCP tools only; `book_table` blocked) and `DineoutBonusModal.tsx` (6-seat floor plan + split calculator).
> 2. Verify all `SIMULATED` and `REPLAYED` badges are crisp at 1080p, confirm `HYBRID_FALLBACK` works offline, and run the full test suite.
>    **Verification Gate:** `npx tsc --noEmit && npx vitest run && npx playwright test` all pass; full dry run completes in under 90 seconds.

---

# v2.1 Addendum: "Campus Ride" 3D Free-Roam Map + Swiggy Visual System

> **How to use this addendum:** Sections 1–10 above remain the authoritative architecture and are NOT changed except where this addendum explicitly says "SUPERSEDES". This addendum adds Sections 11–14 and is built as **Phase 7**, after Phases 0–6 pass, because it depends on the MCP client, the event bus, and the Dineout read-only flow already existing.

> **Positioning / honesty:** This is a **concept prototype for Swiggy's Food for Thought 2.0 competition**, not an official Swiggy product and not deployed to the public. Every screen carries a visible `CONCEPT PROTOTYPE` marker, and all existing `SIMULATED` / `REPLAYED` / `SCHEMATIC` badge rules from Invariant 6 still apply. The 3D world is **schematic** (stylized, not a survey-accurate map); only the venue data on it is live from Swiggy MCP.

---

## 11. Feature: "Campus Ride" — Free-Roam 3D Discovery

### 11.1 What it is

A stylized, low-poly, drivable 3D world covering a **sample area (~1.5 km x 1.5 km) around the IIT Madras campus and a slice of the surrounding city** (Taramani / Adyar / Velachery edge). The student controls a **Swiggy-branded bike/scooter avatar** and rides through streets, like a lightweight browser game, instead of searching a list. Riding near a restaurant or hostel reveals **live information hydrated from Swiggy MCP**. Inspiration reference: the IIT Madras Saarang campus map (`saarang.org/map`), which rebuilt the campus in 3D for navigation and play.

### 11.2 Two modes (both required)

This SUPERSEDES the constraint "no Walk or free Fly modes" for a dedicated Ride mode only.

| Mode                 | Camera / Control                                                                                                | Purpose                                     | Demo use                                                                 |
| :------------------- | :-------------------------------------------------------------------------------------------------------------- | :------------------------------------------ | :----------------------------------------------------------------------- |
| **RIDE** (free-roam) | 3rd-person follow cam behind the bike; WASD / arrow keys on desktop, on-screen joystick + lean buttons on touch | The GenZ "wow", Dineout discovery showpiece | Record the Dineout discovery segment here                                |
| **TOUR** (on-rails)  | 1 camera, saved presets (_Campus Overview_, _Jamuna Hostel_, _Main Gate Locker_, _Dineout Strip_)               | Deterministic, stable, 60fps-guaranteed     | Record the **core pooling journey** here; fallback if a laptop struggles |

A `ModeToggle` switches between them. **The core WingCart / pay-to-lock / dispatch journey must remain fully usable without ever entering RIDE mode**, so the scoreable journey never depends on free-roam physics.

### 11.3 Scope guardrails (do NOT over-build)

- **Do not** attempt a photoreal or survey-accurate map of all of Chennai. Build a **stylized sample area** with a handful of named blocks, a simple road grid, the campus green, and ~8–14 venue anchors.
- **Do not** use streamed map tiles (Google/Mapbox tiles) as the primary world: tile network calls can fail mid-recording. Build the world from a **local, baked low-poly scene** so it renders identically offline. (A Mapbox GL alternative is noted in 11.6 but is NOT the default.)
- Venue **positions are schematic** (laid out for playability), but each venue's **data is real MCP data**. Label the world `SCHEMATIC MAP • LIVE MCP DATA` in a corner, per §8.2.

### 11.4 The Dineout Ride flow (the headline demo moment)

1. From the Dineout tab, tap **"Ride out"** → enters RIDE mode, bike spawns at the IITM Main Gate.
2. Student rides down the "Dineout strip" (schematic). Restaurant buildings carry floating pins.
3. On riding within an **approach radius** of a venue, a `VenueProximityCard` slides up, hydrated **live from Dineout MCP read-only tools** (name, cuisine, rating, `₹ for two`, distance, current offers, available slots).
4. Student can **"Pick a table + pre-order + split"** → opens the existing `DineoutBonusModal.tsx` (6-seat floor plan + split calculator). Per Invariant 4, `book_table` stays **blocked**; this is a read-only + `SIMULATED` booking preview.
5. On the campus side of the same world, hostels show **density rings** (from `wing_pools`) and **Gate Smart Locker** markers, so a student can also "ride to the drop-point" — tying the ride world back to the WingCart hero.

### 11.5 MCP data binding (real-time on approach)

- **Restaurants (Food):** on approach, call Food MCP `search_restaurants` / `search_menu` for that venue's merchant (or read from the pre-hydrated map if already fetched). Show name, rating, top dish, ETA. Reuse `readToolData()` and the redactor.
- **Dineout venues:** on approach, call Dineout MCP **read-only** discovery/slots tools only.
- **HYBRID / offline:** if LIVE is unavailable, hydrate from `data/seed/mcp-fixtures.json` and show the `REPLAYED` badge, exactly as §3 specifies. The ride must work in HYBRID so the video never breaks.
- All approach fetches stream progress over the existing unified `/api/events` SSE (`mcp.call` events feed the Wire Inspector too), so judges see real tool calls firing as the student rides.

### 11.6 Technology (reuse the pinned stack)

- **Renderer:** `@react-three/fiber@^9` + `@react-three/drei@^10` + `three` (already pinned in §2). Load the whole ride canvas via `next/dynamic(() => import('./ride/RideWorld'), { ssr: false })`.
- **World:** a baked low-poly scene. Ground plane + instanced road segments + simple extruded building blocks + a campus green. Use **instanced meshes** for repeated props (trees, lamp posts) and keep the whole scene to a strict draw-call budget (see 11.7).
- **Bike avatar:** a low-poly scooter + rider. Prefer a single small GLTF (`/public/models/bike.glb`) loaded with `useGLTF`, with a fallback to primitive meshes if no asset. Movement is **kinematic** (no full physics engine): position/heading integrated from input each frame, clamped to the road grid / world bounds. Do **not** add `@react-three/rapier` or a physics lib unless a later phase proves it is needed.
- **Controls (`RideControls.tsx`):** desktop WASD + arrows; touch = on-screen joystick (left) + boost (right). Expose a `useRideInput()` hook returning `{ throttle, steer }`.
- **Camera:** third-person spring-follow (`drei` `<PerspectiveCamera>` + a damped follow in `useFrame`). No free orbit while riding.
- **Alternative (note only, not default):** Mapbox GL JS with 3D terrain + a custom avatar layer could give real streets, but needs an API key and live tiles (recording risk) and a new dependency. If the team wants real streets later, gate it behind an env flag `NEXT_PUBLIC_RIDE_PROVIDER=mapbox`; the default stays the baked r3f world.

### 11.7 Performance budget (must hold ~60fps at 1080p capture)

- Target **< 150 draw calls** and **< 150k triangles** in view; use instancing and frustum culling.
- No real-time shadows by default (baked/ambient + 1 directional with shadows off, or a cheap blob shadow under the bike). A `PERF_SHADOWS=false` default.
- Cap floating `<Html>` labels to the **nearest 4 venues** (reuse the §8.2 max-4 rule).
- Pause/throttle the render loop when the tab is hidden; cap device pixel ratio at 2.
- Preload the bike GLTF and venue data before allowing "Ride out", with a short branded loader.

---

## 12. New & Updated Files (extends §2 directory layout)

```text
src/
├── app/
│   └── api/
│       └── ride/
│           └── venues/route.ts        # GET: schematic world layout + merchantIds to hydrate (reads ride-world.json)
├── lib/
│   └── ride/
│       ├── world-layout.ts            # Maps real lat/lng anchors -> schematic world coords; road graph; bounds
│       └── ride-input.ts              # useRideInput() hook (keyboard + touch joystick), kinematic step
└── components/
    └── ride/
        ├── RideWorld.tsx              # r3f <Canvas> host; ground, roads, blocks, campus green, lighting (ssr:false)
        ├── BikeAvatar.tsx             # Low-poly scooter+rider, kinematic movement, spring-follow camera
        ├── RideControls.tsx           # Desktop keys + touch joystick overlay
        ├── VenueNode.tsx              # Schematic building/pin; emits "approached" within radius
        ├── VenueProximityCard.tsx     # Slides up on approach; hydrated from Food/Dineout MCP (REPLAYED if fixture)
        ├── HostelRideMarker.tsx       # Density ring + Gate Locker marker on the campus side of the world
        └── ModeToggle.tsx             # RIDE <-> TOUR; TOUR reuses the existing CampusScene3D presets
data/
└── seed/
    └── ride-world.json                # Sample-area layout: road graph, building blocks, venue anchors (lat/lng + schematic xy), spawn point
```

- `CampusScene3D.tsx` (§2) is **reused as TOUR mode**. `ModeToggle` mounts either `CampusScene3D` (TOUR) or `RideWorld` (RIDE). Do not duplicate camera logic.
- Add one row to the API contract (§9): `GET /api/ride/venues` → `{ worldLayout, venues: [{ venueId, kind: "FOOD"|"DINEOUT"|"HOSTEL", merchantId?, schematicXY, approachRadius }] }`.
- `ride-world.json` is seed **content** (no compile), so it can be authored up front; the Food/Dineout data is fetched live/fixture at approach time, never baked into the seed.

---

## 13. Swiggy Visual Design System (from the live site screenshots)

Match Swiggy's current web look. These are prototype tokens approximating the brand; use a close open web font, do not claim Swiggy's proprietary typeface.

### 13.1 Tokens (`tailwind.config` theme.extend + CSS vars)

```css
:root {
  --swiggy-orange: #fc8019; /* primary accent, buttons, active */
  --swiggy-orange-deep: #ff5200; /* hero background, bold CTAs */
  --swiggy-ink: #02060c; /* primary text */
  --swiggy-ink-2: #3d4152; /* secondary text */
  --swiggy-ink-3: #7e808c; /* tertiary / captions */
  --swiggy-bg: #ffffff;
  --swiggy-bg-soft: #f2f2f7; /* footer / page bg */
  --swiggy-card: #ffffff;
  --swiggy-rating-green: #1ba672; /* Dineout star badge */
  --swiggy-offer-green-bg: #1ba672; /* solid pill, per screenshots */
  --swiggy-offer-green-fg: #ffffff;
  --radius-card: 20px;
  --radius-pill: 999px;
  --shadow-card: 0 4px 16px rgba(40, 44, 63, 0.08);
}
```

- **Font:** a rounded grotesque stand-in such as **Plus Jakarta Sans** or **Mukta** (Google Fonts). Headings bold/extrabold, tight tracking, large (the hero "Order food & groceries…" is ~48–56px extrabold).
- **Corners:** cards `20px`, pills fully rounded. **Shadows:** soft, low-opacity.

### 13.2 Components to mirror (map each screenshot element)

1. **Top bar:** white Swiggy wordmark on orange (home) / orange wordmark on white (inner), location chip ("Taramani IIT Gate Rd"), search field, avatar. Keep a persistent **location pinned to IITM** (Taramani IIT Gate).
2. **Home three-tile row:** `FOOD DELIVERY`, `INSTAMART`, `DINEOUT` white rounded cards with the "UPTO X% OFF" pill and a round orange arrow button. These become the **three entry points** into your prototype's verticals.
3. **"What's on your mind?" cuisine circles:** horizontal scroller of round cuisine thumbnails (North Indian, Biryani, Chinese…). Reuse as quick-intent chips that seed a Concierge prompt.
4. **Dineout restaurant cards:** image header, name + green rating badge, cuisine · `₹ for two`, locality · distance, green `ONE BENEFITS` offer pill, bank-offer pill, `DINETREAT` line. Hydrate these from **Dineout MCP** data; the `VenueProximityCard` in RIDE mode is a compact version of this card.
5. **Bottom-sheet / drawer styling:** white, rounded top corners, grab handle — reuse for `WingCartDrawer` and `VenueProximityCard`.
6. **Concept markers:** a small persistent `CONCEPT PROTOTYPE` chip (top-right) and the honest `SIMULATED` / `REPLAYED` / `SCHEMATIC` badges from Invariant 6.

### 13.3 Layout

- Core app = the §2 3-pane workspace. Give the **Swiggy home shell** as the landing surface (three tiles), and open the 3-pane workspace from a vertical tile. RIDE mode is a full-bleed canvas with the location/search bar floating on top.

---

## 14. Updated Verification Gates & Build Order

### 14.1 Where it slots in

- Build **after Phase 5** (UI + TOUR map + core pooling journey proven) and **after/with Phase 6** (Dineout read-only). Treat it as **Phase 7**.
- Rationale: the scoreable 30% (MCP usage + core journey) is locked first in TOUR mode; the ride is additive wow, so a time crunch never costs you the core.

### 14.2 Phase 7 Prompt (paste into Claude Code after Phases 0–6 pass)

> Execute **Phase 7** from the CLAUDE.md addendum (Sections 11–14):
>
> 1. Author `data/seed/ride-world.json` (sample area around IITM: spawn at Main Gate, a road graph, 8–14 venue anchors with lat/lng + schematic xy, and hostel markers) and `src/lib/ride/world-layout.ts`.
> 2. Build `RideWorld.tsx` (r3f, ssr:false), `BikeAvatar.tsx` (kinematic movement + spring-follow cam), `RideControls.tsx` (keys + touch joystick), `VenueNode.tsx`, `VenueProximityCard.tsx` (hydrated via Food/Dineout MCP through the existing client-manager; REPLAYED in HYBRID), `HostelRideMarker.tsx`, and `ModeToggle.tsx` (TOUR reuses `CampusScene3D`).
> 3. Add `GET /api/ride/venues` and wire approach-fetches to stream `mcp.call` over `/api/events`.
> 4. Apply the Swiggy design tokens (Section 13) across the app shell and cards.
>    **Verification Gate:** `npx tsc --noEmit && npm run build` passes; a new Playwright spec `tests/ride-smoke.spec.ts` loads RIDE mode, moves the avatar, triggers one venue approach, asserts the proximity card hydrates (from fixture) with zero console errors; and the existing `tests/e2e-smoke.spec.ts` (core journey in TOUR mode) still passes unchanged. Confirm sampled frame time stays near 16ms during the ride segment.

### 14.3 Non-negotiables carried from v2.0

- Invariant 4 (LLM allowlist) and the `book_table` block still apply inside the ride flow.
- Invariant 6 (honest labels) applies to the whole 3D world and every simulated join/escrow/locker.
- Redaction (§4) applies to every MCP call the ride triggers.
- The core pooling journey must pass its gate **without** RIDE mode.

# Swiggy Campus — v2.2 Addendum: Phase 8 (Feature Check + Visual Overhaul + City Ride)

> Append to the end of CLAUDE.md. Build as **Phase 8**, after Phases 0–7 pass. Priorities, given the Dec 22 deadline: do **8A then 8B first** (reliable, high ROI). **8C (city ride) is the ambitious wow — build it the reliable way (8C.2), and never let it break the core journey.** **8D is optional.** The core 90-second pooling journey must keep passing in TOUR mode throughout.

> Honesty labels from Invariant 6 still apply everywhere: `SIMULATED`, `REPLAYED`, `SCHEMATIC` / `REAL MAP`, and a persistent `CONCEPT PROTOTYPE` chip. Not an official Swiggy product.

---

## 8A. Full feature regression check (do first)

Run the whole suite and the demo, and report a pass/fail checklist. Do NOT change features in this step, only verify and list gaps.

- `npx tsc --noEmit && npm run build && npx vitest run && npx playwright test` — all green.
- `npm run demo`, then walk the entire journey in replay mode and confirm each phase's feature works end to end:
  - OAuth status + live tool counts (20 / 17 / 11) shown.
  - Concierge returns picks; mixed-vertical returns two pools; VEG + tight-budget hold.
  - WingCart: pay-to-lock, density tiers, ₹49→₹5→₹44 at 4 members, ₹1000 cap, past-order-mates invite, simulated dispatch, locker PIN, balanced ledger.
  - Subsidy display (real vs ₹5, modeled gap).
  - Access/map (TOUR), wire inspector, Dineout planner (book_table blocked).
  - RIDE mode (campus).
  - All SIMULATED / REPLAYED / RECORDED badges crisp at 1080p; zero console errors.
- Output: a short checklist of PASS / FAIL / regression per feature, before starting 8B.

---

## 8B. Visual overhaul (the "bad rider / no GenZ wow" fix)

Goal: the prototype should read as polished and premium, at the visual bar of the attached `CampusRelay.html` reference (clean Swiggy cards, rounded corners, soft shadows, confident Swiggy orange). The current rider and 3D scene look flat and unrealistic; fix that.

- **Rider/vehicle:** replace the placeholder with a polished low-poly **Swiggy delivery scooter + rider** (a small GLTF under `/public/models/`, or a carefully built low-poly mesh), in Swiggy-orange livery with a delivery box. Add a gentle lean on turns and spinning wheels. Keep it low-poly for perf, but shaped and shaded well.
- **Lighting & grade:** soft ambient + one key directional + a subtle rim light; a warm golden-hour / dusk grade for mood; light fog for depth. This single change does the most for "wow".
- **Materials:** matte ground, subtle road sheen, rounded building blocks with soft AO-style shading (baked, not real-time shadows).
- **Camera:** damped spring-follow, a small FOV kick on boost, no jitter. Smooth transitions between TOUR presets and RIDE.
- **Motion wow (cheap, high impact):** speed streaks on boost, a light bloom on bright highlights, the existing confetti on delivery, and a short branded loader. Respect `prefers-reduced-motion`.
- **UI:** apply the Swiggy tokens (CLAUDE.md Section 13) across every surface — the home shell, cards, drawers, badges — so the whole app matches the home screen and the Campus Relay reference.
- **Perf budget stays:** instancing, frustum culling, cap labels to nearest 4, no real-time shadows; hold ~60fps at 1080p (you have 144fps headroom on the RTX 4060).
- **Verification:** `npm run build` passes; render `npm run demo`, screenshot the RIDE scene and the final journey screen, and confirm the rider and scene look polished with no clipping or console errors.

---

## 8C. City Ride — out of the gate, into Chennai (the big new feature)

From any gate (Main, Velachery, Taramani), the student can **ride or walk out into the real Chennai streets around campus**, looking for a restaurant to eat, with real Swiggy restaurants pinned at their real locations. Reference screenshots (attached) show the real areas to cover: Velachery, Taramani, Adyar, Thiruvanmiyur, the OMR/ECR strip, Perumbakkam.

### 8C.1 Data and scope

- **Bounded area only:** a tight bounding box around the three gates (roughly Velachery ↔ Taramani ↔ Adyar ↔ Thiruvanmiyur, plus a short OMR stretch). Lock the camera to these bounds so the rider can't wander into blank map.
- **Real restaurants at real coordinates:** place pins from Swiggy **Food and Dineout MCP** results near each gate, at their real lat/lng (the fixtures already carry venue coordinates; extend with a near-gate search per gate). Approach → `VenueProximityCard` hydrated from MCP (REPLAYED in replay mode).
- **Drive / walk toggle:** drive = faster, snapped to roads; walk = slower, can cut through. Third-person follow camera with pitch (~55–60°) for the 3D city feel.

### 8C.2 Recommended build (reliable, real streets) — DO THIS ONE

- Use **MapLibre GL JS** (open-source, no API token) for a real Chennai basemap with 3D building extrusions and tilt.
- **Make it offline for recording:** bundle a local **PMTiles** pack (Protomaps) for just the bounded area and serve it from the app, so the city ride needs **no network during the demo**. This is the key reliability move; live tiles can fail mid-recording.
- Render the rider avatar as a MapLibre custom layer (or a synced overlay) moving over the real roads; restaurant pins are MapLibre markers at real lat/lng; approach detection by distance.
- Gate it behind `NEXT_PUBLIC_CITY_RIDE=on` so the core demo never depends on it.

### 8C.3 Fallback (if time is short)

- A **stylized city** extension of the baked low-poly world beyond each gate (schematic Chennai roads, not real tiles). Less real, but zero network risk and faster to build. Pick this only if 8C.2 can't be finished reliably before the deadline.

### 8C.4 Flow and labels

- In campus RIDE/TOUR, each gate shows a **"Ride out of <gate>"** action → transitions to the city ride centered on that gate.
- Honest label: `REAL MAP • LIVE MCP DATA` (or `REPLAYED`), plus the `CONCEPT PROTOTYPE` chip.
- Keep the campus RIDE and TOUR modes intact; the city ride is a third, additive mode.

### 8C.5 Verification

- `npm run build` passes; a `tests/city-ride-smoke.spec.ts` loads the city ride offline (cached tiles), moves the avatar, approaches one restaurant, asserts the card hydrates (REPLAYED) with zero console errors; the existing core e2e (TOUR) still passes unchanged; frame time near 16ms.

---

## 8D. Swiggy live calls (optional, not blocking)

Not required — the demo already uses real recorded data (₹38.93 RECORDED taxes and charges, REPLAYED Instamart). Do this only to strengthen the live story, and only through Claude Code on the laptop.

1. **Re-authenticate first** — the earlier failure was most likely an expired login, not just rate limit. Log in again via phone + OTP on the test account.
2. Wait out the rate limit (space calls; the backoff job handles this).
3. Capture **one cart fee without the delivery waiver** (add one item → read the real delivery + platform fee → clear the cart; never checkout), and **re-record Instamart** with the IIT Madras / Taramani address.
4. Update fixtures, re-run the pricing tests, commit.

---

## Build order and guardrails

1. **8A** feature check (report the checklist).
2. **8B** visual overhaul (rider + lighting + grade + UI polish to the Campus Relay bar).
3. **8C** city ride, via **8C.2** (MapLibre + cached offline tiles + real MCP restaurants); fall back to **8C.3** only if time forces it.
4. **8D** Swiggy live calls, if time allows.

- Commit after each step passes its gate.
- The core 90-second pooling journey must keep passing in TOUR mode the whole time. Nothing in 8C may break it.
