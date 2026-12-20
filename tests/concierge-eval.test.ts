import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askConcierge, type Ranker, type RankingRequest } from "../src/lib/agent/concierge";
import { routeMessage } from "../src/lib/agent/router";
import { openDatabase } from "../src/lib/db";
import { chatMessages, type Scenario } from "../src/lib/db/schema";
import { extractItems } from "../src/lib/domain/item-catalog";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";

let opened: ReturnType<typeof openDatabase>;
let mcp: McpManager;
let requests: RankingRequest[];

/** Stands in for Gemini: reverses the list and adds one invented item. */
const fakeRanker: Ranker = {
  rank: async (request) => {
    requests.push(request);
    const ids = request.groups.flatMap((g) => [...g.items].reverse().map((i) => i.skuId)).slice(0, 11);
    return { picks: [{ skuId: "invented-999", reason: "Not real" }, ...ids.map((skuId) => ({ skuId, reason: "Good choice" }))] };
  },
};
const ask = (message: string, studentId = "stu_arjun", ranker: Ranker | null = fakeRanker, scenarioOverride?: Scenario) =>
  askConcierge({ db: opened.db, mcp, ranker }, { studentId, message, scenarioOverride });

beforeEach(() => {
  vi.stubGlobal("fetch", async () => { throw new Error("These tests must not use the network"); });
  opened = openDatabase(":memory:");
  const bus = new EventBus();
  mcp = new McpManager({ db: opened.db, bus, tokens: new TokenStore(opened.db, bus), replayOnly: true });
  requests = [];
});
afterEach(() => {
  opened.sqlite.close();
  vi.unstubAllGlobals();
});

interface Case {
  prompt: string;
  student?: string;
  scenario?: Scenario;
  verticals: string[];
  maxTotal?: number;
  veg?: boolean;
  noPicks?: boolean;
  names?: RegExp;
  notNames?: RegExp;
}

/** Arjun: ₹120, non-veg, kettle. Devansh: ₹150, veg. Rahul: ₹100, non-veg, no kettle. */
const CASES: Case[] = [
  { prompt: "Chicken biryani under ₹300", verticals: ["FOOD"], maxTotal: 30000, names: /biri?yani|rice|pulao|kushka/i },
  { prompt: "shawarma under 200", verticals: ["FOOD"], maxTotal: 20000, names: /shawarma/i },
  { prompt: "Energy drink for my quiz, max 200", verticals: ["INSTAMART"], maxTotal: 20000 },
  { prompt: "cold coffee please", verticals: ["INSTAMART"], maxTotal: 12000, names: /coffee|latte|frapp/i },
  { prompt: "energy drink and lunch", verticals: ["FOOD", "INSTAMART"], maxTotal: 12000 },
  { prompt: "Lunch under ₹115", verticals: ["FOOD"], maxTotal: 11500 },
  { prompt: "dosa for dinner", student: "stu_devansh", verticals: ["FOOD"], maxTotal: 15000, veg: true, names: /dosai?/i },
  { prompt: "chicken shawarma under ₹250", student: "stu_devansh", verticals: ["FOOD"], maxTotal: 25000, veg: true, notNames: /chicken/i },
  { prompt: "maggi tonight", student: "stu_rahul", verticals: ["INSTAMART"], maxTotal: 10000, notNames: /noodle|maggi|ramen|pasta/i },
  { prompt: "biryani under ₹50", verticals: ["FOOD"], noPicks: true },
];

describe("10 fixed prompts on recorded Swiggy data", () => {
  it.each(CASES)("$prompt ($student)", async (c) => {
    const first = await ask(c.prompt, c.student, fakeRanker, c.scenario);
    const second = await ask(c.prompt, c.student, fakeRanker, c.scenario);
    expect(second).toEqual(first); // Deterministic.
    expect(first.suggestions.map((s) => s.vertical).sort()).toEqual(c.verticals);
    const picks = first.suggestions.flatMap((s) => s.picks);
    expect(picks.map((p) => p.skuId)).not.toContain("invented-999");
    if (c.noPicks) {
      expect(picks).toEqual([]);
      expect(first.suggestions[0]).toMatchObject({ pool: null, note: expect.stringContaining("cheapest match") });
      expect(requests).toHaveLength(0); // Nothing to rank, so the AI is not called.
      return;
    }
    expect(requests).toHaveLength(2); // One AI call per question.
    for (const s of first.suggestions) {
      expect(s.picks.length).toBeGreaterThan(0);
      expect(s.replayed).toBe(true);
      expect(s.pool!.merchantId).toBe(s.picks[0]!.merchantId);
    }
    for (const p of picks) {
      expect(p.totalPaise).toBe(p.pricePaise + p.projectedFeePaise);
      expect(p.totalPaise).toBeLessThanOrEqual(c.maxTotal!);
      if (c.veg) expect(p.isVeg).toBe(true);
      if (c.names) expect(p.name).toMatch(c.names);
      if (c.notNames) expect(p.name).not.toMatch(c.notNames);
    }
  });
});

describe("mixed requests", () => {
  it("returns two separate pools, never one mixed pool", async () => {
    const r = await ask("energy drink and lunch under ₹200");
    expect(r.suggestions).toHaveLength(2);
    const pools = Object.fromEntries(r.suggestions.map((s) => [s.vertical, s]));
    expect(pools.INSTAMART!.pool).toMatchObject({ merchantName: "Instamart" });
    expect(pools.FOOD!.pool!.merchantId).not.toBe(pools.INSTAMART!.pool!.merchantId);
    expect(pools.INSTAMART!.picks.every((p) => p.merchantId === "instamart")).toBe(true);
    expect(pools.FOOD!.picks.some((p) => p.merchantId === "instamart")).toBe(false);
    expect(r.reply).toContain("two separate pools");
  });
});

describe("AI safety", () => {
  it("sends only stripped items and the message", async () => {
    await ask("shawarma under 200, call me on 9876543210");
    const sent = JSON.stringify(requests[0]);
    expect(sent).not.toMatch(/98765|address|latitude|12\.99|80\.23|Arjun|jamuna|imageUrl|merchant/i);
    const allowed = new Set(["skuId", "name", "pricePaise", "isVeg", "rating", "etaMins"]);
    for (const item of requests[0]!.groups[0]!.items) expect(Object.keys(item).every((k) => allowed.has(k))).toBe(true);
  });

  it("drops invented items and counts them", async () => {
    expect(await ask("shawarma under 200")).toMatchObject({ rankedBy: "GEMINI", droppedPicks: 1 });
  });

  it.each([
    ["invalid output", async () => ({ picks: "all of them" })],
    ["only invented items", async () => ({ picks: [{ skuId: "x", reason: "y" }] })],
    ["an outage", async () => { throw new Error("503"); }],
  ])("still answers after %s", async (_name, rank) => {
    const r = await ask("shawarma under 200", "stu_arjun", { rank });
    expect(r.rankedBy).toBe("CODE");
    expect(r.suggestions[0]!.picks.length).toBeGreaterThan(0);
    expect(r).toMatchObject({ suggestions: [{ picks: (await ask("shawarma under 200", "stu_arjun", null)).suggestions[0]!.picks }] });
  });

  it("uses prices from Swiggy, whatever the AI says", async () => {
    let retrieved = 0;
    const r = await ask("shawarma under 200", "stu_arjun", { rank: async (q) => ((retrieved = q.groups[0]!.items[0]!.pricePaise), { picks: [{ skuId: q.groups[0]!.items[0]!.skuId, reason: "Only ₹1", pricePaise: 100 }] }) });
    expect(r.suggestions[0]!.picks[0]!.pricePaise).toBe(retrieved);
    expect(r.suggestions[0]!.picks[0]!.pricePaise).toBeGreaterThan(5000);
  });
});

describe("rules", () => {
  it("offers the hostel's open pool first", async () => {
    const r = await ask("shawarma under 200", "stu_arjun", null);
    expect(r.suggestions[0]!.pool).toMatchObject({ merchantId: "39754", merchantName: "Zaitoon", openPoolId: expect.any(String) });
  });

  it("never treats Swiggy's unknown veg label as vegetarian", async () => {
    const product = (vegClassifier: string) => ({ products: [{ displayName: "X", variations: [{ skuId: "1", spinId: "2", price: { offerPrice: 10 }, isInStockAndAvailable: true, vegClassifier }] }] });
    const veg = (label: string) => extractItems("im", "search_products", product(label))[0]!.isVeg;
    expect(["VEG_CLASSIFIER_INVALID", "NON_VEG", "VEG_CLASSIFIER_NONVEG", ""].map(veg)).toEqual([false, false, false, false]);
    expect(["VEG", "VEG_CLASSIFIER_VEG"].map(veg)).toEqual([true, true]);
    const r = await ask("energy drink under ₹300", "stu_devansh");
    expect(r.suggestions[0]).toMatchObject({ picks: [], note: expect.stringContaining("does not confirm") });
  });

  it("lets a message tighten the diet but not loosen it", async () => {
    expect((await ask("veg shawarma under 250")).suggestions[0]!.picks.every((p) => p.isVeg)).toBe(true);
    expect((await ask("non-veg shawarma under 250", "stu_devansh")).suggestions[0]!.picks.every((p) => p.isVeg)).toBe(true);
  });

  it("offers noodles only to people with a kettle", async () => {
    expect((await ask("maggi", "stu_arjun", null)).suggestions[0]!.picks.some((p) => /noodle/i.test(p.name))).toBe(true);
    expect((await ask("maggi but I have no kettle", "stu_arjun", null)).suggestions[0]!.picks.some((p) => /noodle/i.test(p.name))).toBe(false);
  });

  it("routes by keyword first, then by scenario", () => {
    const where = (m: string, s: Scenario) => Object.keys(routeMessage(m, s, 12000).searches);
    expect(where("what should I get?", "QUIZ_NIGHT")).toEqual(["INSTAMART"]);
    expect(where("what should I get?", "POST_LAB_LUNCH")).toEqual(["FOOD"]);
    expect(where("biryani before my quiz", "QUIZ_NIGHT")).toEqual(["FOOD"]);
  });

  it.each([["under ₹150", 15000], ["Rs. 200 max", 20000], ["below 180", 18000], ["150 rupees", 15000], ["in 20 mins", 12000]])("reads the budget in '%s'", (m, paise) => {
    expect(routeMessage(m, "QUIZ_NIGHT", 12000).budgetPaise).toBe(paise);
  });

  it("saves both sides of the chat", async () => {
    await ask("cold coffee please");
    expect(opened.db.select().from(chatMessages).all().map((m) => m.role)).toEqual(["user", "assistant"]);
  });
});
