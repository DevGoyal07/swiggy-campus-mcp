import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askConcierge } from "../src/lib/agent/concierge";
import { openDatabase } from "../src/lib/db";
import { mcpOauthClients } from "../src/lib/db/schema";
import { estimateTable, splitBill } from "../src/lib/domain/bill-split";
import { planDate, planDineout } from "../src/lib/domain/dineout-plan";
import { getVenueInfo } from "../src/lib/domain/venue-info";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus, type CampusEvent } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";

const ASK = { partySize: 6, timeSlot: "20:00", perHeadBudgetPaise: 40_000 };
let opened: ReturnType<typeof openDatabase>;
let bus: EventBus;
let events: CampusEvent[];
beforeEach(() => {
  vi.stubEnv("ENCRYPTION_SECRET", "ab".repeat(32));
  opened = openDatabase(":memory:");
  bus = new EventBus();
  events = [];
  bus.subscribe((e) => void events.push(e));
});
afterEach(() => {
  opened.sqlite.close();
  vi.unstubAllEnvs();
});
const replay = () => new McpManager({ db: opened.db, bus, tokens: new TokenStore(opened.db, bus), replayOnly: true });
const calls = () => events.flatMap((e) => (e.type === "mcp.call" ? [`${e.tool}:${e.status}`] : []));

describe("bill split", () => {
  it.each([[180_000, [2, 2, 2, 2, 2, 2]], [100_000, [1, 1, 1]], [99_999, [1, 2, 3, 2, 2, 3]], [1, [3, 3, 1]], [0, [1, 1]]])("shares of %i always add up exactly", (total, weights) => {
    const shares = splitBill(total, weights);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
    expect(shares.every(Number.isInteger)).toBe(true);
  });
  it("charges by appetite and gives equal appetites equal shares, within one paisa", () => {
    expect(splitBill(60_000, [1, 2, 3])).toEqual([10_000, 20_000, 30_000]);
    expect(splitBill(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });
  it.each([[100, []], [100, [0, 0]], [10.5, [1]], [-1, [1]], [100, [1.5]]])("rejects %d split by %j", (total, weights) => {
    expect(() => splitBill(total, weights)).toThrow(RangeError);
  });
  it("estimates a table from the cost for two", () => {
    expect(estimateTable(80_000, 6, 25)).toEqual({ menuPaise: 240_000, discountPaise: 60_000, totalPaise: 180_000 });
  });
});

describe("Dineout planner", () => {
  it("ranks the recorded restaurants using read-only tools", async () => {
    const plan = await planDineout(replay(), ASK);
    expect(plan.venues.map((v) => [v.venueId, v.perHeadPaise, v.fitsBudget, v.offer?.percentOff])).toEqual([
      ["pizza_dough", 30_000, true, 25], ["anandha_vilas", 36_000, true, 10], ["living_room", 63_750, false, 15],
    ]);
    expect(plan.venues.every((v) => v.replayed)).toBe(true);
    expect(plan.venues.map((v) => v.slots)).toEqual([{ count: 236, date: "2026-12-18" }, null, null]);
    expect(new Set(calls())).toEqual(new Set(["search_restaurants_dineout:REPLAYED", "get_restaurant_details:REPLAYED", "get_available_slots:REPLAYED"]));
    expect(calls()).toHaveLength(7);
  });

  it("checks slots for one chosen restaurant", async () => {
    const plan = await planDineout(replay(), { ...ASK, venueId: "living_room" });
    expect(plan.venues).toMatchObject([{ name: "The Living Room Signature", slots: { count: 269 } }]);
    expect(calls()).toHaveLength(3);
    await expect(planDineout(replay(), { ...ASK, venueId: "zaitoon" })).rejects.toThrow(/not on the map/);
  });

  it("uses tomorrow once the time has passed in India", () => {
    expect(planDate("20:00", new Date("2026-12-18T14:29:00Z"))).toBe("2026-12-18");
    expect(planDate("20:00", new Date("2026-12-18T14:30:00Z"))).toBe("2026-12-19");
  });

  it.each(["book_table", "create_cart", "confirm_order"])("%s is refused before any request, even with real orders on", async (tool) => {
    vi.stubEnv("ENABLE_REAL_ORDERS", "true");
    vi.stubEnv("DEMO_RECORDING", "false");
    expect(await replay().callTool("dineout", tool, {})).toMatchObject({ ok: false, httpStatus: 403 });
    expect(events).toEqual([]);
  });
});

describe("offline", () => {
  /** Logged in and in LIVE mode, but every request fails. */
  const offline = (failure: Error) => {
    const tokens = new TokenStore(opened.db, bus);
    const at = "https://mcp.swiggy.com/auth";
    opened.db.insert(mcpOauthClients).values({ server: "swiggy", clientId: "test", authorizationEndpoint: at, tokenEndpoint: at, createdAt: "" }).run();
    tokens.save({ accessToken: "a", refreshToken: "r", expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
    const fetch = vi.fn<typeof globalThis.fetch>(async () => Promise.reject(failure));
    return { fetch, mcp: new McpManager({ db: opened.db, bus, tokens, fetch, sleep: async () => {} }) };
  };

  it("answers every part of the demo from recordings and stops trying after the first failure", async () => {
    const { fetch, mcp } = offline(new TypeError("fetch failed"));
    expect(mcp.mode).toBe("LIVE");
    expect(await getVenueInfo(mcp, "zaitoon")).toMatchObject({ replayed: true });
    const tries = fetch.mock.calls.length;
    expect(tries).toBeLessThanOrEqual(3);
    expect(mcp.mode).toBe("HYBRID_FALLBACK");
    expect(mcp.rateLimitedUntil).toBeNull();

    const answer = await askConcierge({ db: opened.db, mcp, ranker: null }, { studentId: "stu_arjun", message: "energy drink and lunch under ₹200" });
    expect(answer.suggestions.map((s) => [s.vertical, s.replayed, s.picks.length > 0])).toEqual([["FOOD", true, true], ["INSTAMART", true, true]]);
    expect((await planDineout(mcp, ASK)).venues.every((v) => v.replayed)).toBe(true);
    expect(fetch.mock.calls.length).toBe(tries);
    expect(calls().filter((c) => c.endsWith(":ERROR"))).toHaveLength(1);
  });

  it("waits for a hanging connection only once", async () => {
    const { fetch, mcp } = offline(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
    expect((await planDineout(mcp, { ...ASK, venueId: "pizza_dough" })).venues[0]).toMatchObject({ replayed: true });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("goes live again after the pause", async () => {
    const { mcp } = offline(new TypeError("fetch failed"));
    await mcp.callTool("food", "search_restaurants", { query: "biryani" });
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31_000);
    expect(mcp.mode).toBe("LIVE");
    vi.restoreAllMocks();
  });
});
