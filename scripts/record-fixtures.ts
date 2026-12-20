/**
 * Phase 0: log in, list live tools and record redacted READ-ONLY responses.
 * This script cannot change a cart, book a table or place an order.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { readToolData, type ToolData } from "../src/lib/mcp/read-tool-data";
import { findCampusAddressId } from "../src/lib/mcp/campus-address";
import { collectPrivateValues, redact } from "../src/lib/security/redactor";
import { connect, FIXTURES, getSession, listAllTools, loadEnv, ROOT, SERVERS, writeAtomic, type ServerName } from "./lib/swiggy";

const READ_ONLY: Record<ServerName, ReadonlySet<string>> = {
  food: new Set(["get_addresses", "search_restaurants", "search_menu", "get_food_cart"]),
  im: new Set(["search_products", "get_cart"]),
  dineout: new Set(["search_restaurants_dineout", "get_restaurant_details", "get_available_slots"]),
};
const MENU_QUERY: Record<string, string> = {
  ccd_iitm: "coffee", zaitoon: "biryani", london_waffle: "waffle", dominos_iitm: "pizza",
};

/** Swiggy does not publish its rate limits; about 2 calls per second triggered HTTP 429. */
const PACE_MS = 1_500;
/** Optional: --only=ride/pizza_dough,im/search re-records just those groups. */
const ONLY = process.argv.find((arg) => arg.startsWith("--only="))?.slice(7).split(",").filter(Boolean);

type Json = Record<string, unknown>;
interface Venue { venueId: string; kind: "FOOD" | "DINEOUT"; name: string; merchantId?: string; lat: number; lng: number }
interface Fixture {
  key: string; server: ServerName; tool: string; args: unknown; recordedAt: string; latencyMs: number; ok: boolean; error?: string; result: unknown;
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const message = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code;
  return `${error instanceof Error ? error.message : String(error)}${code === undefined ? "" : ` [code ${String(code)}]`}`;
};
/** "ride/pizza_dough/slots" -> "ride/pizza_dough" */
const groupOf = (key: string) => key.split("/").slice(0, 2).join("/");
const normalize = (name: string) => name.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]/g, "");

function rows(data: unknown, field: string): Json[] {
  const value = (data as Json | null)?.[field];
  return Array.isArray(value) ? (value as Json[]) : [];
}

function findVenue(candidates: Json[], venue: Venue): Json | undefined {
  // Chains have many branches, so a pinned ID must match exactly.
  if (venue.merchantId) return candidates.find((c) => String(c.id) === venue.merchantId);
  const want = normalize(venue.name);
  return candidates.find((c) => {
    const got = normalize(String(c.name ?? ""));
    return got.length > 3 && (got.includes(want) || want.includes(got));
  });
}

async function main(): Promise<void> {
  loadEnv();
  const session = await getSession();
  const clients = new Map<ServerName, Client>();
  const catalog: Partial<Record<ServerName, Awaited<ReturnType<typeof listAllTools>>>> = {};
  const fixtures: Fixture[] = [];
  const problems: string[] = [];
  let known: string[] = [];

  try {
    // One session for every server also tests whether a single token is enough.
    // Swiggy asks clients to initialize servers one at a time.
    for (const server of SERVERS) {
      try {
        const client = await connect(server, session);
        clients.set(server, client);
        catalog[server] = await listAllTools(client);
      } catch (error) {
        problems.push(`${server}: could not connect or list tools: ${message(error)}`);
      }
      await sleep(PACE_MS);
    }
    for (const server of SERVERS) {
      const tools = catalog[server];
      console.log(tools ? `${server}: ${tools.length} tools: ${tools.map((t) => t.name).join(", ")}` : `${server}: UNAVAILABLE`);
    }

    const call = async (key: string, server: ServerName, tool: string, args: Json, save = true): Promise<ToolData> => {
      if (!READ_ONLY[server].has(tool)) throw new Error(`Refusing ${server}/${tool}: not on the read-only list.`);
      const client = clients.get(server);
      if (!client || !catalog[server]?.some((t) => t.name === tool)) {
        problems.push(`${key}: ${server}/${tool} is not available`);
        return { ok: false, data: null, error: "unavailable" };
      }
      for (let attempt = 0; ; attempt++) {
        const started = performance.now();
        let raw: unknown;
        let parsed: ToolData;
        try {
          raw = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 30_000 });
          parsed = readToolData(raw);
        } catch (error) {
          parsed = { ok: false, data: null, error: message(error) };
        }
        const latencyMs = Math.round(performance.now() - started);
        if (!parsed.ok && attempt < 2 && /429|too many requests|rate limit/i.test(parsed.error ?? "")) {
          await sleep(5_000 * (attempt + 1));
          continue;
        }
        const error = parsed.error === undefined ? undefined : String(redact(parsed.error, known));
        if (!parsed.ok) problems.push(`${key}: ${save ? error : "call failed (details withheld: may contain address data)"}`);
        if (save) {
          const { structuredContent, content } = (raw ?? {}) as Json;
          fixtures.push({
            key, server, tool, args: redact(args, known), recordedAt: new Date().toISOString(), latencyMs, ok: parsed.ok,
            ...(error === undefined ? {} : { error }),
            // Swiggy mirrors structuredContent as text, so keep one copy.
            result: redact(structuredContent ? { structuredContent } : { content }, known),
          });
        }
        console.log(`${parsed.ok ? "OK  " : "FAIL"} ${key} (${latencyMs}ms)`);
        await sleep(PACE_MS);
        return parsed;
      }
    };

    // Addresses stay in memory only, for redaction and the cart's required addressId.
    const addresses = await call("addresses", "food", "get_addresses", {}, false);
    if (!addresses.ok) throw new Error("Address lookup failed, so responses could not be redacted safely. Nothing was saved.");
    known = collectPrivateValues(addresses.data);

    const world = JSON.parse(readFileSync(resolve(ROOT, "data/seed/ride-world.json"), "utf8")) as {
      world: { center_lat: number; center_lng: number }; venues: Venue[];
    };
    const campus = { latitude: world.world.center_lat, longitude: world.world.center_lng };

    const unknownVenues = (ONLY ?? []).filter((group) => group !== "im/search" && !world.venues.some((v) => `ride/${v.venueId}` === group));
    if (unknownVenues.length) throw new Error(`Unknown --only value: ${unknownVenues.join(", ")}`);

    if (!ONLY) {
    for (const query of ["biryani", "shawarma", "dosa"]) {
      const found = await call(`food/search/${query}`, "food", "search_restaurants", { query, ...campus });
      const open = rows(found.data, "restaurants").filter((r) => r.id && (r.availabilityStatus ?? "OPEN") === "OPEN").slice(0, 3);
      for (const r of open) {
        await call(`food/menu/${query}/${String(r.id)}`, "food", "search_menu", { query, restaurantIdOfAddedItem: String(r.id), ...campus });
      }
    }
    const list = rows(addresses.data, "addresses");
    const addressId = (list[0] ?? (Array.isArray(addresses.data) ? (addresses.data[0] as Json | undefined) : undefined))?.id;
    if (typeof addressId === "string") await call("food/cart", "food", "get_food_cart", { addressId });
    else problems.push("food/cart: skipped because no saved address ID was found");

    await call("im/cart", "im", "get_cart", {});

    await call("dineout/search/Adyar", "dineout", "search_restaurants_dineout", { query: "Adyar", ...campus });
    }

    if (!ONLY || ONLY.includes("im/search")) {
      // Signed-in Instamart searches reject coordinates, so use the campus address, or
      // if there is none, the first saved address that has products.
      const campusId = findCampusAddressId(addresses.data);
      if (ONLY && !campusId) throw new Error("No IIT Madras address is saved in Swiggy. Nothing was changed.");
      const candidates = campusId ? [campusId] : rows(addresses.data, "addresses").map((a) => a.id).filter((id): id is string => typeof id === "string");
      console.log(`Instamart address: ${campusId ? "IIT Madras" : "first serviceable saved address"}`);
      let imAddressId: string | undefined;
      for (const [index, id] of candidates.entries()) {
        const probe = await call(`im/address-probe/${index + 1}`, "im", "search_products", { query: "maggi", addressId: id }, false);
        if (rows(probe.data, "products").length > 0) {
          imAddressId = id;
          break;
        }
      }
      if (!imAddressId && ONLY) throw new Error("Instamart returned no products for that address. Nothing was changed.");
      if (!imAddressId) problems.push("im/search: no address returned Instamart products");
      else {
        for (const query of ["energy drink", "cold coffee", "maggi", "chips"]) {
          const found = await call(`im/search/${query}`, "im", "search_products", { query, addressId: imAddressId });
          if (found.ok && rows(found.data, "products").length === 0) {
            problems.push(`im/search/${query}: returned no products`);
            fixtures[fixtures.length - 1]!.ok = false; // Keeps the earlier recording.
          }
        }
      }
    }
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

    for (const venue of world.venues) {
      const at = { latitude: venue.lat, longitude: venue.lng };
      const prefix = `ride/${venue.venueId}`;
      if (ONLY && !ONLY.includes(prefix)) continue;
      const dineout = venue.kind === "DINEOUT";
      const found = dineout
        ? await call(`${prefix}/search`, "dineout", "search_restaurants_dineout", { query: venue.name, ...at })
        : await call(`${prefix}/search`, "food", "search_restaurants", { query: venue.name.replace(/\s*\(.*?\)/, ""), ...at });
      if (!found.ok) continue;
      const match = findVenue(rows(found.data, "restaurants"), venue);
      if (!match?.id) {
        problems.push(`${prefix}: no Swiggy result matches "${venue.name}" (not substituted)`);
        continue;
      }
      const restaurantId = String(match.id);
      if (dineout) {
        await call(`${prefix}/details`, "dineout", "get_restaurant_details", { restaurantId, ...at });
        await call(`${prefix}/slots`, "dineout", "get_available_slots", { restaurantId, date, ...at });
      } else {
        await call(`${prefix}/menu`, "food", "search_menu", { query: MENU_QUERY[venue.venueId] ?? venue.name, restaurantIdOfAddedItem: restaurantId, ...at });
      }
    }

    const good = fixtures.filter((f) => f.ok);
    // A failed call must not erase an earlier good recording. Each entry keeps its own recordedAt.
    if (existsSync(FIXTURES)) {
      const failedGroups = new Set(fixtures.filter((f) => !f.ok).map((f) => groupOf(f.key)));
      const recorded = new Set(good.map((f) => f.key));
      const previous = JSON.parse(readFileSync(FIXTURES, "utf8")) as { catalog: typeof catalog; fixtures: Fixture[] };
      const skipped = (group: string) => ONLY !== undefined && !ONLY.includes(group);
      const retired = (group: string) => group.startsWith("ride/") && !world.venues.some((v) => `ride/${v.venueId}` === group);
      const kept = previous.fixtures.filter(
        (f) => !retired(groupOf(f.key)) && (failedGroups.has(groupOf(f.key)) || skipped(groupOf(f.key))) && !recorded.has(f.key),
      );
      good.push(...kept);
      for (const server of SERVERS) catalog[server] ??= previous.catalog[server];
      if (kept.length) console.log(`Kept ${kept.length} earlier recording(s)`);
    }
    const covered = SERVERS.filter((s) => good.some((f) => f.server === s));
    if (covered.length === SERVERS.length) {
      writeAtomic(FIXTURES, `${JSON.stringify({ version: 1, recordedAt: new Date().toISOString(), catalog, fixtures: good }, null, 2)}\n`);
      console.log(`\nSaved ${good.length} redacted responses to ${FIXTURES}`);
    } else {
      problems.push(`fixtures NOT saved: only ${covered.join(", ") || "no servers"} returned data`);
    }
  } finally {
    await Promise.allSettled([...clients.values()].map((client) => client.close()));
  }

  console.log(`One login works on: ${[...clients.keys()].join(", ") || "none"}`);
  if (problems.length) {
    console.log(`\n${problems.length} problem(s):\n- ${problems.join("\n- ")}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(`Recorder failed: ${message(error)}`);
  process.exitCode = 1;
});
