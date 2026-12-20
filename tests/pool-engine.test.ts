import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "../src/lib/db";
import { ledgerEntries, poolMembers, wingPools, type PoolItem, type PoolStatus } from "../src/lib/db/schema";
import type { CartFee } from "../src/lib/domain/density-pricing";
import { DispatchTokens, dispatchPool } from "../src/lib/domain/dispatch";
import { inviteMate, JOIN_DELAY_MS } from "../src/lib/domain/invites";
import { getItemCatalog } from "../src/lib/domain/item-catalog";
import { SimulatedGateway, SwiggyGateway, type OrderGateway, type Placement } from "../src/lib/domain/order-gateway";
import { addDishes, arriveAtLocker, createPool, evaluateCutoffs, listPools, memberBalance, payAndLock } from "../src/lib/domain/pool-engine";
import { realOrdersEnabled } from "../src/lib/domain/real-orders";
import type { ToolCallResult } from "../src/lib/mcp/client-manager";
import { EventBus } from "../src/lib/mcp/event-bus";

let opened: ReturnType<typeof openDatabase>;
let poolId: string;
let seen: PoolStatus[];
const bus = new EventBus();
const FEE: CartFee = { feePaise: 6000, source: "PLACEHOLDER" };
const JAMUNA = ["stu_arjun", "stu_rahul", "stu_devansh", "stu_divyansh"];

const item = (paise: number): PoolItem => ({ skuId: `sku-${paise}`, name: "Test", qty: 1, unitPricePaise: paise, subtotalPaise: paise });
const pay = (studentId: string, paise = 10000) => payAndLock(opened.db, { poolId, studentId, items: [item(paise)], cartFee: FEE });
const status = () => opened.db.select().from(wingPools).where(eq(wingPools.id, poolId)).get()!.status;
const ledger = () => opened.db.select().from(ledgerEntries).where(eq(ledgerEntries.poolId, poolId)).all();
const balance = (id: string) => memberBalance(opened.db, poolId, id);
const run = (gateway: OrderGateway = new SimulatedGateway(() => FEE)) => dispatchPool({ db: opened.db, bus, gateway }, poolId);
const stub = (placement: Placement, toPayPaise = 50000) => {
  const place = vi.fn(async () => placement);
  return { simulated: false, quote: async () => ({ ...FEE, toPayPaise }), place } satisfies OrderGateway;
};

beforeEach(() => {
  opened = openDatabase(":memory:");
  poolId = createPool(opened.db, {
    vertical: "FOOD", hostelId: "jamuna", floor: 2, dropPointId: "dp_jamuna_gate", merchantId: "39754", merchantName: "Zaitoon", windowLabel: "Test",
  });
  seen = [];
});
const off = bus.subscribe((e) => { if (e.type === "pool.updated" && e.poolId === poolId) seen.push(status()); });
afterEach(() => {
  vi.useRealTimers();
  opened.sqlite.close();
});

describe("pay and lock", () => {
  it("holds the item money plus Rs 49", () => {
    pay("stu_arjun", 14500);
    expect(balance("stu_arjun")).toEqual({ heldPaise: 19400, settledPaise: 0, refundedPaise: 0 });
  });

  it("accepts any floor of the same hostel, but no other hostel", () => {
    pay("stu_rahul"); // floor 3
    expect(() => pay("stu_garvit")).toThrow(/residents of this hostel/);
  });

  it("rejects paying twice without a second hold", () => {
    pay("stu_arjun");
    expect(() => pay("stu_arjun")).toThrow(/already paid/);
    expect(ledger()).toHaveLength(1);
  });

  it("applies the Rs 1000 cap to the final bill, not the subtotal", () => {
    pay("stu_arjun", 50000);
    expect(() => pay("stu_rahul", 44001)).toThrow(/₹1000/); // Rs 940.01 of items is under Rs 1000, but the fee takes it over.
    expect(ledger()).toHaveLength(1);
    pay("stu_rahul", 44000); // Exactly Rs 1000 with the fee.
  });

  it("rejects joins when full or past the cutoff", () => {
    opened.db.update(wingPools).set({ maxMembers: 1 }).where(eq(wingPools.id, poolId)).run();
    pay("stu_arjun");
    expect(() => pay("stu_rahul")).toThrow(/full/);
    const late = new Date(Date.now() + 3_600_000);
    expect(() => payAndLock(opened.db, { poolId, studentId: "stu_devansh", items: [item(100)], now: late, cartFee: FEE })).toThrow(/no longer/);
  });
});

describe("several dishes each", () => {
  const add = (studentId: string, paise: number) => addDishes(opened.db, { poolId, studentId, items: [item(paise)], cartFee: FEE });

  it("holds the fee once, merges repeats and settles every paisa", async () => {
    pay("stu_arjun", 12500);
    add("stu_arjun", 14500);
    add("stu_arjun", 12500);
    pay("stu_rahul");
    const member = listPools(opened.db, "stu_arjun", { poolId })[0]!.members[0]!;
    expect(member.items.map((i) => [i.qty, i.subtotalPaise])).toEqual([[2, 25000], [1, 14500]]);
    expect(member.itemsSubtotalPaise).toBe(39500);
    expect(balance("stu_arjun").heldPaise).toBe(39500 + 4900);
    await run();
    expect(balance("stu_arjun")).toEqual({ heldPaise: 44400, settledPaise: 42000, refundedPaise: 2400 });
  });

  it("keeps the ₹1000 cap, and refuses strangers and closed pools", async () => {
    pay("stu_arjun", 50000);
    expect(() => add("stu_arjun", 44001)).toThrow(/₹1000/);
    expect(() => add("stu_rahul", 100)).toThrow(/Pay into this pool/);
    pay("stu_rahul");
    await run();
    expect(() => add("stu_arjun", 100)).toThrow(/closed/);
    expect(ledger().filter((e) => e.entryType === "HOLD")).toHaveLength(2);
  });

  it("offers only dishes that suit the diet", () => {
    const veg = getItemCatalog().menuFor("VEG", "FOOD", "39754");
    expect(veg.length).toBeGreaterThan(1);
    expect(veg.every((d) => d.isVeg && d.inStock && !d.configurable)).toBe(true);
  });
});

describe("itemized split", () => {
  it("matches what the ledger settles, to the paisa, at every pool size", async () => {
    for (const [i, id] of JAMUNA.entries()) {
      pay(id, 12345 + i * 1111);
      const { split, estimatedPayablePaise, projectedFeePaise } = listPools(opened.db, "stu_arjun", { poolId }, FEE)[0]!;
      expect(split.shares.every((s) => s.owesPaise === s.foodPaise + projectedFeePaise)).toBe(true);
      expect(split.owedPaise).toBe(split.foodPaise + split.feesPaise);
      if (split.subsidyPaise) expect(split.owedPaise + split.subsidyPaise).toBe(estimatedPayablePaise);
    }
    const { split } = listPools(opened.db, "stu_arjun", { poolId }, FEE)[0]!;
    await run();
    for (const s of split.shares) expect(balance(s.studentId)).toEqual({ heldPaise: s.foodPaise + 4900, settledPaise: s.owesPaise, refundedPaise: s.backPaise });
    expect(listPools(opened.db, "stu_arjun", { poolId }, FEE)[0]!.split).toEqual(split); // Unchanged by dispatch.
  });
});

describe("dispatch", () => {
  it("settles four members once, refunds Rs 44 each and balances the ledger", async () => {
    JAMUNA.forEach((id, i) => pay(id, 10000 + i * 100));
    expect(await run()).toEqual({ simulated: true });
    expect(status()).toBe("DISPATCHED");
    JAMUNA.forEach((id, i) => {
      const items = 10000 + i * 100;
      expect(balance(id)).toEqual({ heldPaise: items + 4900, settledPaise: items + 500, refundedPaise: 4400 });
    });
    expect(seen).toEqual(["AWAITING_DISPATCH", "LOCKED", "DISPATCHED"]);
  });

  it("does nothing the second time", async () => {
    pay("stu_arjun");
    pay("stu_rahul");
    await run();
    const before = [ledger().length, opened.db.select().from(wingPools).where(eq(wingPools.id, poolId)).get()!.swiggyOrderId];
    const again = stub({ outcome: "PLACED", orderId: "SECOND" });
    await run(again);
    expect(again.place).not.toHaveBeenCalled();
    expect([ledger().length, opened.db.select().from(wingPools).where(eq(wingPools.id, poolId)).get()!.swiggyOrderId]).toEqual(before);
  });

  it("places one order when two people confirm at the same moment", async () => {
    pay("stu_arjun");
    pay("stu_rahul");
    const gateway = stub({ outcome: "PLACED", orderId: "ONE" });
    const results = await Promise.allSettled([run(gateway), run(gateway)]);
    expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected"]);
    expect(gateway.place).toHaveBeenCalledTimes(1);
    expect(ledger().filter((e) => e.entryType === "SETTLE")).toHaveLength(2);
  });

  it("evicts unpaid members and never charges them", async () => {
    pay("stu_arjun");
    pay("stu_rahul");
    opened.db.insert(poolMembers).values({ id: "u", poolId, studentId: "stu_devansh", items: [], itemsSubtotalPaise: 0, joinedAt: "" }).run();
    await run();
    expect(opened.db.select().from(poolMembers).where(eq(poolMembers.id, "u")).get()!.paymentStatus).toBe("EVICTED");
    expect(balance("stu_devansh").heldPaise).toBe(0);
    expect(balance("stu_arjun").refundedPaise).toBe(2400); // Priced for two people, not three.
  });

  it("cancels and refunds in full with only one paid member", async () => {
    pay("stu_arjun", 14500);
    await expect(run()).rejects.toMatchObject({ code: "NOT_ENOUGH_MEMBERS" });
    expect(status()).toBe("CANCELLED_REFUNDED");
    expect(balance("stu_arjun")).toEqual({ heldPaise: 19400, settledPaise: 0, refundedPaise: 19400 });
  });

  it("checks the final bill before settling anything", async () => {
    pay("stu_arjun");
    pay("stu_rahul");
    const gateway = stub({ outcome: "PLACED", orderId: "X" }, 100001);
    await expect(run(gateway)).rejects.toMatchObject({ code: "POOL_CAP_REACHED" });
    expect(gateway.place).not.toHaveBeenCalled();
    expect(ledger().every((e) => e.entryType === "HOLD")).toBe(true);
    expect(status()).toBe("OPEN");
  });

  it("refunds exactly the hold, not more, when the order fails after settlement", async () => {
    JAMUNA.forEach((id) => pay(id, 14500));
    await expect(run(stub({ outcome: "NOT_PLACED", reason: "closed" }))).rejects.toMatchObject({ code: "DISPATCH_FAILED" });
    for (const id of JAMUNA) expect(balance(id)).toMatchObject({ heldPaise: 19400, refundedPaise: 19400 });
    expect(ledger().filter((e) => e.studentId === "stu_arjun" && e.entryType === "REFUND").map((e) => e.amountPaise)).toEqual([4400, 15000]);
    expect(seen.slice(-2)).toEqual(["DISPATCH_FAILED", "REFUNDED"]);
  });

  it("neither refunds nor retries when the outcome is unknown", async () => {
    pay("stu_arjun");
    pay("stu_rahul");
    const gateway = stub({ outcome: "UNKNOWN", reason: "timeout" });
    await expect(run(gateway)).rejects.toMatchObject({ code: "DISPATCH_UNCONFIRMED" });
    expect(status()).toBe("LOCKED");
    expect(ledger().some((e) => e.reason === "DISPATCH_FAILED")).toBe(false);
    await expect(run(gateway)).rejects.toMatchObject({ code: "POOL_NOT_DISPATCHABLE" });
    expect(gateway.place).toHaveBeenCalledTimes(1);
  });

  it("can dispatch after the cutoff, but only when a person asks", async () => {
    pay("stu_arjun");
    pay("stu_rahul");
    evaluateCutoffs(opened.db, new Date(Date.now() + 3_600_000));
    expect(status()).toBe("AWAITING_DISPATCH");
    await run();
    expect(status()).toBe("DISPATCHED");
    arriveAtLocker(opened.db, poolId);
    expect(listPools(opened.db, "stu_arjun", { poolId })[0]).toMatchObject({ status: "AT_LOCKER", lockerPin: expect.stringMatching(/^\d{4}$/) });
    expect(listPools(opened.db, "stu_kriti", { poolId })[0]).toMatchObject({ lockerPin: null, myLedger: null });
  });
});

describe("dispatch tokens", () => {
  it("work once, for one pool and one student, for two minutes", () => {
    const t = new DispatchTokens();
    const a = t.issue("p", "s", 0).dispatchToken;
    t.consume(a, "p", "s", 1);
    expect(() => t.consume(a, "p", "s", 1)).toThrow(/expired/);
    expect(() => t.consume(t.issue("p", "s", 0).dispatchToken, "other", "s", 1)).toThrow();
    expect(() => t.consume(t.issue("p", "s", 0).dispatchToken, "p", "other", 1)).toThrow();
    expect(() => t.consume(t.issue("p", "s", 0).dispatchToken, "p", "s", 120_000)).toThrow();
  });
});

describe("prices and invites", () => {
  it("prices items from recorded Swiggy data and rejects unknown ones", () => {
    const known = getItemCatalog().items("FOOD", "39754").find((i) => i.inStock && !i.configurable)!;
    expect(getItemCatalog().price("FOOD", "39754", [{ skuId: known.skuId, qty: 1 }, { skuId: known.skuId, qty: 1 }]))
      .toMatchObject([{ qty: 2, unitPricePaise: known.pricePaise, subtotalPaise: known.pricePaise * 2 }]);
    expect(() => getItemCatalog().price("FOOD", "39754", [{ skuId: "nope", qty: 1 }])).toThrow(/not on this merchant/);
    expect(getItemCatalog().items("INSTAMART", "").length).toBeGreaterThan(0);
  });

  it("brings invited mates in after a delay, with food that suits their diet", () => {
    vi.useFakeTimers();
    const invite = (mateId: string) => inviteMate({ db: opened.db, bus, catalog: getItemCatalog() }, { poolId, inviterId: "stu_arjun", mateId });
    expect(invite("stu_devansh")).toMatchObject({ mateName: "Devansh", simulated: true });
    expect(() => invite("stu_devansh")).toThrow(/already been invited/);
    expect(() => invite("stu_garvit")).toThrow(/residents/);
    expect(() => invite("stu_kriti")).toThrow(/ordered with before/);
    vi.advanceTimersByTime(JOIN_DELAY_MS);
    const member = listPools(opened.db, "stu_arjun", { poolId })[0]!.members[0]!;
    expect(member).toMatchObject({ studentId: "stu_devansh", paymentStatus: "PAID_LOCKED", simulated: true });
    expect(getItemCatalog().items("FOOD", "39754").find((i) => i.skuId === member.items[0]!.skuId)!.isVeg).toBe(true);
  });
});

describe("invites near the limit", () => {
  it("are refused before anyone is notified", () => {
    pay("stu_arjun", 90000);
    expect(() => inviteMate({ db: opened.db, bus, catalog: getItemCatalog() }, { poolId, inviterId: "stu_arjun", mateId: "stu_devansh" })).toThrow(/₹1000/);
  });
});

describe("real Swiggy gateway (fake client, no network)", () => {
  const ok = (data: unknown): ToolCallResult => ({ ok: true, data, status: "OK", latencyMs: 1 });
  const cart = { data: { pricing: { item_total: 200, delivery_charge: 30, taxes_and_charges: 20, to_pay: 250 } } };
  const setup = (over: Partial<Record<string, () => ToolCallResult>> = {}) => {
    const callTool = vi.fn(async (_s: string, tool: string): Promise<ToolCallResult> => {
      const reply = over[tool];
      if (reply) return reply();
      if (tool === "get_addresses") return ok({ addresses: [{ id: "home", city: "Pune" }, { id: "campus", addressLine: "IIT Madras" }] });
      if (tool === "get_food_cart") return ok(cart);
      if (tool === "place_food_order") return ok({ orderId: "REAL-1" });
      return ok({ orders: [{ orderId: "OLD" }] });
    });
    return { callTool, gateway: new SwiggyGateway({ callTool }, async () => {}), placed: () => callTool.mock.calls.filter((c) => c[1] === "place_food_order").length };
  };
  const failed = (httpStatus: number): ToolCallResult => ({ ok: false, data: null, status: "ERROR", latencyMs: 1, error: "x", httpStatus });
  beforeEach(() => {
    pay("stu_arjun");
    pay("stu_rahul");
  });

  it("delivers to the campus address and stores the live fee", async () => {
    const { gateway, callTool } = setup();
    await run(gateway);
    expect(callTool).toHaveBeenCalledWith("food", "place_food_order", { addressId: "campus", paymentMethod: "Cash" });
    expect(listPools(opened.db, "stu_arjun", { poolId })[0]).toMatchObject({ swiggyOrderId: "REAL-1", cartFee: { feePaise: 5000, source: "LIVE", perHeadPaise: 2500 } });
  });

  it("after a 500, finds the order that was created and does not send another", async () => {
    let checks = 0;
    const s = setup({ place_food_order: () => failed(503), get_food_orders: () => ok({ orders: checks++ ? [{ orderId: "NEW" }, { orderId: "OLD" }] : [{ orderId: "OLD" }] }) });
    await run(s.gateway);
    expect(opened.db.select().from(wingPools).where(eq(wingPools.id, poolId)).get()).toMatchObject({ status: "DISPATCHED", swiggyOrderId: "NEW" });
    expect(s.placed()).toBe(1);
  });

  it("after a 500 with no new order, refunds in full", async () => {
    const s = setup({ place_food_order: () => failed(500) });
    await expect(run(s.gateway)).rejects.toMatchObject({ code: "DISPATCH_FAILED" });
    expect(status()).toBe("REFUNDED");
    expect(s.placed()).toBe(1);
  });

  it.each([
    ["a replayed cart", { get_food_cart: () => ({ ...ok(cart), status: "REPLAYED" as const }) }, "SWIGGY_UNAVAILABLE"],
    ["changed prices", { get_food_cart: () => ok({ data: { pricing: { item_total: 210, to_pay: 260 } } }) }, "PRICE_CHANGED"],
    ["an unreadable cart", { get_food_cart: () => ok({ data: null }) }, "CART_UNREADABLE"],
    ["no campus address", { get_addresses: () => ok({ addresses: [{ id: "home", city: "Pune" }] }) }, "NO_CAMPUS_ADDRESS"],
  ])("orders nothing with %s", async (_name, over, code) => {
    const s = setup(over);
    await expect(run(s.gateway)).rejects.toMatchObject({ code });
    expect(s.placed()).toBe(0);
    expect(ledger().every((e) => e.entryType === "HOLD")).toBe(true);
    expect(status()).toBe("OPEN");
  });
});

describe("real order flags", () => {
  it("need both to be set by hand", () => {
    const on = { ENABLE_REAL_ORDERS: "true", DEMO_RECORDING: "false" };
    expect(realOrdersEnabled(on)).toBe(true);
    for (const env of [{}, { ENABLE_REAL_ORDERS: "true" }, { ...on, DEMO_RECORDING: "true" }, { ...on, MCP_MODE: "replay" }, { DEMO_RECORDING: "false" }]) {
      expect(realOrdersEnabled(env)).toBe(false);
    }
  });
});

describe("event bus", () => {
  it("stops notifying after unsubscribe", () => {
    off();
    const count = seen.length;
    bus.emit({ type: "pool.updated", poolId });
    expect(seen).toHaveLength(count);
  });
});
