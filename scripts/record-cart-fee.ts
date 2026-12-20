/**
 * Records one real Swiggy cart bill: adds ONE item, saves the bill for review, clears the cart.
 * The app keeps showing the earlier fee until --approve is run, which does not contact Swiggy.
 * It can never order or check out, stops if the cart is already in use, and does not retry.
 */
import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { FEE_EXAMPLE_KEY, getCartFee } from "../src/lib/domain/cart-fee";
import { parseCartBill } from "../src/lib/domain/density-pricing";
import { extractItems } from "../src/lib/domain/item-catalog";
import { findCampusAddressId } from "../src/lib/mcp/campus-address";
import { FixtureStore } from "../src/lib/mcp/fixture-store";
import { readToolData } from "../src/lib/mcp/read-tool-data";
import { collectPrivateValues, redact } from "../src/lib/security/redactor";
import { connect, FIXTURES, getSession, loadEnv, ROOT, writeAtomic } from "./lib/swiggy";

const ALLOWED = new Set(["get_addresses", "get_food_cart", "update_food_cart", "flush_food_cart"]);
const PACE_MS = 1_500;
const PENDING = resolve(ROOT, "data/pending-cart-fee.json");
/** Not tagged FREE DELIVERY, unlike most restaurants near campus. */
const MERCHANT = { restaurantId: "1223010", restaurantName: "London Waffle co.", menuKey: "ride/london_waffle/menu" };
/** Out of stock on Swiggy; never use it in a live call. */
const BLOCKED_SKU = "81433895";
const CAMPUS = { latitude: 12.9915, longitude: 80.2337 };

type Json = Record<string, unknown>;
interface FixtureFile { fixtures: { key: string }[]; [key: string]: unknown }

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const isEmpty = (cart: unknown): boolean => {
  const root = cart as Json | null;
  const body = (root && "data" in root ? root.data : root) as Json | null;
  return body === null || (Array.isArray(body.items) && body.items.length === 0);
};

/** Puts a reviewed fee on screen. */
function approve(): void {
  if (!existsSync(PENDING)) throw new Error("There is no fee waiting for approval.");
  const file = JSON.parse(readFileSync(FIXTURES, "utf8")) as FixtureFile;
  file.fixtures = [...file.fixtures.filter((f) => f.key !== FEE_EXAMPLE_KEY), JSON.parse(readFileSync(PENDING, "utf8")) as { key: string }];
  writeAtomic(FIXTURES, `${JSON.stringify(file, null, 2)}\n`);
  rmSync(PENDING);
  console.log(`APPROVED: the app now uses Rs ${getCartFee(new FixtureStore()).feePaise / 100}`);
}

async function main(): Promise<void> {
  if (process.argv.includes("--approve")) return approve();
  loadEnv();
  const menu = new FixtureStore().byKey(MERCHANT.menuKey);
  const item = extractItems("food", "search_menu", menu === undefined ? null : readToolData(menu).data)
    .filter((i) => i.merchantId === MERCHANT.restaurantId && i.inStock && !i.configurable && i.skuId !== BLOCKED_SKU)
    .sort((a, b) => a.pricePaise - b.pricePaise)[0];
  if (!item) throw new Error("No simple item in the recorded menu. Swiggy was not contacted.");
  console.log(`Item: ${item.name} from ${MERCHANT.restaurantName}, Rs ${item.pricePaise / 100}`);
  const client = await connect("food", await getSession(), fetch); // Plain fetch: no automatic retries.
  let known: string[] = [];
  const call = async (tool: string, args: Json = {}) => {
    if (!ALLOWED.has(tool)) throw new Error(`Refusing ${tool}`);
    await sleep(PACE_MS);
    const started = performance.now();
    const raw = (await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 30_000 })) as Json;
    const latencyMs = Math.round(performance.now() - started);
    const parsed = readToolData(raw);
    console.log(`${parsed.ok ? "OK  " : "FAIL"} ${tool} (${latencyMs}ms)`);
    if (!parsed.ok) throw new Error(`${tool} failed: ${tool === "get_addresses" ? "details withheld" : String(redact(parsed.error ?? "unknown", known)).slice(0, 300)}`);
    return { tool, args, raw, data: parsed.data, latencyMs };
  };

  let changed = false;
  let anyAddressId: string | undefined;
  try {
    const { data } = await call("get_addresses");
    known = collectPrivateValues(data);
    const list = (Array.isArray(data) ? data : ((data as Json | null)?.addresses ?? [])) as Json[];
    const campusId = findCampusAddressId(data);
    anyAddressId = campusId ?? list.map((a) => a.id).find((id): id is string => typeof id === "string");
    if (!anyAddressId) throw new Error("No saved address, so the cart cannot be checked first.");
    console.log(`IIT Madras address saved: ${campusId ? "yes" : "no, using campus coordinates"}`);

    const before = (await call("get_food_cart", { addressId: anyAddressId })).data as Json | null;
    if (isEmpty(before)) console.log("Cart is empty before starting");
    else {
      // Only this script's own single item, left by an interrupted run, may be cleared.
      const left = (((before?.data ?? before) as Json).items ?? []) as Json[];
      const ours = left.length === 1 && String(left[0]!.menu_item_id) === item.skuId && Number(left[0]!.quantity) === 1;
      if (!ours) throw new Error("The Swiggy cart is already in use, so it was left alone.");
      console.log("Found this script's own item from an interrupted run; it will be cleared at the end");
    }

    changed = true; // Set first: a timeout may still have changed the cart.
    const place = campusId ? { addressId: campusId } : CAMPUS;
    let cart = await call("update_food_cart", {
      restaurantId: MERCHANT.restaurantId, restaurantName: MERCHANT.restaurantName, cartItems: [{ menu_item_id: item.skuId, quantity: 1 }], ...place,
    });
    if (campusId) cart = await call("get_food_cart", { addressId: campusId, restaurantName: MERCHANT.restaurantName });

    const root = cart.data as Json | null;
    const pricing = ((root?.data ?? root) as Json | null)?.pricing as Json | undefined;
    console.log(`Pricing: ${JSON.stringify(redact(pricing ?? null, known))}`);
    const bill = parseCartBill(cart.data);
    if (!bill) throw new Error(`No readable bill. Response fields: ${Object.keys(((root?.data ?? root) as Json | null) ?? {}).join(", ") || "none"}`);
    if (!(Number(pricing?.delivery_charge) > 0)) {
      console.log("NOT SAVED: delivery was waived here too, so the earlier recording stays.");
      return;
    }

    const { structuredContent, content } = cart.raw;
    const fixture = {
      key: FEE_EXAMPLE_KEY, server: "food", tool: cart.tool, args: redact(cart.args, known), recordedAt: new Date().toISOString(),
      latencyMs: cart.latencyMs, ok: true, result: redact(structuredContent ? { structuredContent } : { content }, known),
    };
    writeAtomic(PENDING, `${JSON.stringify(fixture, null, 2)}\n`);
    console.log(`On screen now: Rs ${getCartFee().feePaise / 100}. Nothing changes until --approve.`);
    console.log(`WAITING FOR APPROVAL: items Rs ${bill.itemTotalPaise / 100}, fees Rs ${bill.feePaise / 100}, to pay Rs ${bill.toPayPaise / 100}`);
  } finally {
    try {
      if (changed && anyAddressId) {
        await call("flush_food_cart");
        const empty = isEmpty((await call("get_food_cart", { addressId: anyAddressId })).data);
        console.log(empty ? "CART CLEARED" : "WARNING: THE CART IS NOT EMPTY");
        if (!empty) process.exitCode = 1;
      }
    } catch (error) {
      console.log(`WARNING: could not confirm the cart was cleared: ${error instanceof Error ? error.message : "unknown error"}`);
      process.exitCode = 1;
    } finally {
      await client.close().catch(() => {});
    }
  }
}

main().catch((error: unknown) => {
  console.error(`Fee not recorded: ${error instanceof Error ? error.message : "unknown error"}`);
  process.exitCode = 1;
});
