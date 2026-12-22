# Swiggy Campus

Hostel-mates pool their orders, share one delivery, and collect it from a gate locker. An AI concierge finds the food through Swiggy's MCP servers.

> **Concept prototype** for Swiggy Food for Thought 2.0, set at IIT Madras. Not an official Swiggy product.
Prototype link: https://web-production-d07f1276.up.railway.app/

## What it does

- **Concierge:** ask for "Shawarma under ₹200". Code searches Swiggy and filters by budget and diet. Gemini only ranks the results, and any item it invents is dropped.
- **WingCart:** students in one hostel pool an order. Delivery falls from ₹49 for one person to ₹5 each for four or more. Everyone holds ₹49 up front, so a pool of four gets ₹44 back each.
- **Campus map:** TOUR is a fixed-camera map, with a few simulated people moving on it. RIDE is a free-roam scooter that looks up restaurants as you reach them.
- **City Ride:** leave by the Main Gate into real Chennai streets, by scooter or on foot. Eleven Swiggy listings are pinned at their real positions, and the map works offline.
- **Dineout planner:** compare tables for six and split the bill. It never books.
- **Wire inspector:** shows every Swiggy MCP call as it happens, with private details removed.

## Run the demo

You need Node.js 22 or newer, and Google Chrome for the browser tests.

```powershell
npm ci
Copy-Item .env.example .env.local
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Paste the printed value into `.env.local` as `ENCRYPTION_SECRET`, then:

```powershell
npm run demo
```

- Home screen: <http://localhost:3000/home>
- Workspace: <http://localhost:3000>

The first start takes about a minute, because it builds the app. Later starts build again only if something changed.

The demo uses recorded Swiggy data and the built-in ranking. It needs no Swiggy login or Gemini key, cannot place real orders, and starts with a fresh campus each time.

## Recording script

Keep the Chrome window visible and uncovered, because Chrome can slow down hidden windows.

**Core journey, in TOUR**

1. Choose **Post-lab lunch**.
2. Ask the concierge for `Shawarma under ₹200`, then choose **Join pool**.
3. Choose **Pay to lock**. Delivery drops to ₹25 each.
4. Invite **Devansh** and **Rahul**. They join after a few seconds and delivery drops to ₹5 each.
5. Choose **Dispatch for 4**, then **Confirm dispatch**. Each person gets ₹44 back.
6. Choose **Simulate arrival** to see the locker PIN.

**Dineout, in RIDE**

1. Choose **Dineout plan**, then **Ride out**.
2. Ride with WASD or the arrow keys; Shift boosts. Go straight on at the crossroads, then right at the end of the road to reach the Dineout strip.
3. Brake with S or the down arrow at Pizza Dough, or the scooter coasts past and the card closes.
4. Choose **Pick a table and split**.

**City Ride**

1. Choose **Main Gate** beside **Ride out of**, in TOUR or RIDE.
2. Hold W or the up arrow. The scooter follows Sardar Patel Road and reaches Sangeetha Veg in about 20 seconds, then Anjappar.
3. Brake with S or the down arrow to keep a restaurant's card open. **Walk** is slower but can cut between streets.

## What is real and what is simulated

| Label | Meaning |
| :--- | :--- |
| `LIVE` | Came from Swiggy just now |
| `REPLAYED` | A real Swiggy response, recorded earlier |
| `RECORDED` | Real Swiggy taxes and charges from one cart, recorded earlier |
| `SIMULATED` | Payments, friends joining, orders, notifications, bill splits, lockers, PINs and the timetable upload |
| `CAMPUS DATA` | Our own sample mess menu and calendar. Not from Swiggy |
| `SCHEMATIC` | The map is stylized; positions are not accurate |
| `REAL MAP` | City Ride's streets and pins are real positions from OpenStreetMap. Trees and some building heights are illustrative |

**The ₹5 price is a modeled subsidy, not a batching saving.** The app shows Swiggy's real charges per head beside the campus price, and labels any gap "subsidized by batch commission + student ad/sampling revenue". For a pool of four:

| Figure | What it is |
| :--- | :--- |
| **₹38.93** | Real Swiggy taxes and charges on one cart, on which Swiggy had waived the ₹60 delivery |
| **₹9.74** | That ₹38.93 split four ways |
| **₹4.74** | The modeled subsidy each: ₹9.74 less the ₹5 campus price |

Table bills are estimates from Swiggy's "cost for two" and the restaurant's own offer. Swiggy gives a number of free slots but not their times, so the app never claims a time is available.

## Use live Swiggy data

1. Set `MCP_MODE=live` in `.env.local`. Add `GEMINI_API_KEY` if you want Gemini to rank.
2. Make sure port 80 is free. Swiggy only allows its login to return to `http://localhost`.
3. Run `npm run dev`, open <http://localhost:3000> and choose **Log in to Swiggy**. One login covers Food, Instamart and Dineout.

Swiggy limits how often it can be called, and a limit can last for hours. The app then falls back to recordings and marks them `REPLAYED`.

## City Ride's offline map

City Ride appears only in builds made with `NEXT_PUBLIC_CITY_RIDE=on` in `.env.local` (already in the template). The rest of the app does not need it. `npm run demo` rebuilds by itself after you change it.

Its files are in `public/city`, so it never fetches live map tiles. Swiggy's recordings contain no coordinates, so each pin is the OpenStreetMap place whose name and area match the Swiggy listing. Restaurants without a clear match are left out.

To refresh the map, or after updating `maplibre-gl`, get [go-pmtiles](https://github.com/protomaps/go-pmtiles/releases) and use a recent build date:

```powershell
pmtiles extract https://build.protomaps.com/20261218.pmtiles area.pmtiles --bbox=80.19,12.93,80.29,13.035 --maxzoom=15
node scripts/build-city.mjs area.pmtiles
```

Map data © OpenStreetMap contributors (ODbL), prepared by Protomaps. Keep this credit visible in recordings.

## Safety

- **Orders are simulated by default.** A real order needs `ENABLE_REAL_ORDERS=true`, `DEMO_RECORDING=false`, live mode and a confirmed click. Real orders are cash on delivery and cannot be cancelled.
- **Nothing is dispatched automatically**, even when a pool's time runs out.
- **Dineout is read-only.** Booking tools are refused whatever the settings say.
- **Gemini has no tools.** It sees only the request and a stripped menu list, never addresses or account details.
- **Swiggy logins are encrypted** on this computer. Never commit `.env.local`.

## Commands

| Command | What it does |
| :--- | :--- |
| `npm run demo` | Runs the app on recorded data, building it first if needed |
| `npm run dev` | Runs the app for development, in its own folder (`.next-dev`) |
| `npm test` | Unit tests |
| `npm run typecheck` | Type check |
| `npm run test:e2e` | Browser tests. Stop anything on port 3000 first |
| `npm run mcp:verify` | Contacts Swiggy to compare its tools with the recordings |
| `npm run fixtures:record` | Contacts Swiggy to record responses again |

## Known limits

- Items with options, such as sizes or add-ons, cannot be pooled.
- A pool that is over the ₹1000 cap after its time runs out has no cancel button.
- Cancelled pools disappear from the list.
- City Ride leaves only by the Main Gate. No recorded restaurant is within a short ride of the Velachery or Taramani gates.
- The live Dineout planner has not been tested; only the recorded version has.

The full specification is in [CLAUDE.md](CLAUDE.md). Built with Next.js, React, Three.js, MapLibre GL, SQLite and the MCP TypeScript SDK.
