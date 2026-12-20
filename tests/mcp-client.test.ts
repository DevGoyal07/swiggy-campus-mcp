import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openDatabase } from "../src/lib/db";
import { mcpOauthClients, mcpSessions, mcpTelemetryLogs, mcpToolCatalog, oauthStates } from "../src/lib/db/schema";
import { McpManager } from "../src/lib/mcp/client-manager";
import { EventBus, type CampusEvent } from "../src/lib/mcp/event-bus";
import { TokenStore } from "../src/lib/mcp/token-store";
import { signValue, verifyValue } from "../src/lib/security/session";

type Rpc = { id?: number; method: string; params?: { name?: string; protocolVersion?: string } };
type Reply = { status?: number; headers?: Record<string, string>; result?: unknown };

const TOOLS = ["search_restaurants", "get_addresses", "get_food_cart", "place_food_order"].map((name) => ({ name, inputSchema: { type: "object" } }));
const FOUND = { structuredContent: { restaurants: [{ id: "live-1", name: "Live Cafe" }] }, content: [] };

let opened: ReturnType<typeof openDatabase>;
let tokens: TokenStore;
let events: CampusEvent[];
let bus: EventBus;
let calls: { tool: string; auth: string | null }[];
let initializes: number;
let onTool: (tool: string, auth: string | null, n: number) => Reply;
let tokenRequests: number;
let tokenReply: () => Response;

/** A stand-in Swiggy server, so these tests never use the network. */
const fakeSwiggy: typeof fetch = async (_input, init) => {
  if (init?.method !== "POST") return new Response(null, { status: 405 });
  const rpc = JSON.parse(String(init.body)) as Rpc;
  const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id: rpc.id, result });
  if (rpc.method === "initialize") {
    initializes++;
    return reply({ protocolVersion: rpc.params?.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake", version: "1" } });
  }
  if (rpc.method === "tools/list") return reply({ tools: TOOLS });
  if (rpc.method !== "tools/call") return new Response(null, { status: 202 });
  const auth = new Headers(init.headers).get("authorization");
  const tool = rpc.params?.name ?? "";
  calls.push({ tool, auth });
  const r = onTool(tool, auth, calls.length);
  return r.status && r.status >= 400 ? new Response("", { status: r.status, headers: r.headers }) : reply(r.result);
};

const manager = (extra: { replayOnly?: boolean } = {}) =>
  new McpManager({ db: opened.db, bus, tokens, fetch: fakeSwiggy, sleep: async () => {}, ...extra });
const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();
const statuses = () => opened.db.select().from(mcpTelemetryLogs).all().map((r) => r.status);

beforeEach(() => {
  vi.stubEnv("ENCRYPTION_SECRET", "ab".repeat(32));
  // The fake server receives these calls; they prove orders are sent at most once.
  vi.stubEnv("ENABLE_REAL_ORDERS", "true");
  vi.stubEnv("DEMO_RECORDING", "false");
  opened = openDatabase(":memory:");
  events = [];
  bus = new EventBus();
  bus.subscribe((e) => void events.push(e));
  tokens = new TokenStore(opened.db, bus);
  calls = [];
  initializes = 0;
  tokenRequests = 0;
  onTool = () => ({ result: FOUND });
  tokenReply = () => Response.json({ access_token: "new-token", refresh_token: "new-refresh", expires_in: 3600 });
  vi.stubGlobal("fetch", async (input: string | URL) => {
    if (String(input) !== "https://mcp.swiggy.com/auth/token") throw new Error(`Unexpected network call: ${String(input)}`);
    tokenRequests++;
    return tokenReply();
  });
  opened.db.insert(mcpOauthClients).values({
    server: "swiggy", clientId: "test", authorizationEndpoint: "https://mcp.swiggy.com/auth/authorize",
    tokenEndpoint: "https://mcp.swiggy.com/auth/token", createdAt: "",
  }).run();
  tokens.save({ accessToken: "old-token", refreshToken: "old-refresh", expiresAt: inAnHour() });
});
afterEach(() => {
  opened.sqlite.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("live calls", () => {
  it("returns live data, syncs the catalog, caches reads and logs the call", async () => {
    const m = manager();
    expect(m.mode).toBe("LIVE");
    const first = await m.callTool("food", "search_restaurants", { query: "biryani", latitude: 12.9 });
    expect(first).toMatchObject({ ok: true, status: "OK", data: FOUND.structuredContent });
    expect(await m.callTool("food", "search_restaurants", { latitude: 12.9, query: "biryani" })).toMatchObject({ cached: true });
    expect(calls).toEqual([{ tool: "search_restaurants", auth: "Bearer old-token" }]);
    const food = opened.db.select().from(mcpToolCatalog).all().filter((t) => t.server === "food");
    expect(food.filter((t) => t.isLlmAllowed).map((t) => t.name)).toEqual(["search_restaurants"]);
    expect(food).toHaveLength(TOOLS.length);
    expect(opened.db.select().from(mcpTelemetryLogs).all()[0]!.argsRedacted).toEqual({ query: "biryani", latitude: "[REDACTED]" });
    expect(events.filter((e) => e.type === "mcp.call")).toHaveLength(1);
  });

  it("keeps addresses out of logs and events, including later prose", async () => {
    const street = "Room 99, Test Block";
    onTool = (tool) => ({
      result: tool === "get_addresses"
        ? { structuredContent: { addresses: [{ id: "a1", addressLine: street }] }, content: [] }
        : { structuredContent: { note: `Delivering to ${street}`, platformFee: 5 }, content: [] },
    });
    const m = manager();
    expect(await m.callTool("food", "get_addresses")).toMatchObject({ ok: true, data: { addresses: [{ addressLine: street }] } });
    await m.callTool("food", "get_food_cart", { addressId: "a1" });
    const stored = JSON.stringify([opened.db.select().from(mcpTelemetryLogs).all(), events]);
    expect(stored).not.toContain("Room 99");
    expect(stored).toContain('"platformFee":5');
  });

  it("refuses tools missing from the live catalog", async () => {
    expect(await manager().callTool("food", "search_unicorns")).toMatchObject({ ok: false, status: "ERROR", httpStatus: 400 });
    expect(calls).toHaveLength(0);
  });
});

describe("failures", () => {
  it("429: retries twice, replays, then pauses live calls", async () => {
    onTool = () => ({ status: 429 });
    const m = manager();
    expect(await m.callTool("food", "search_restaurants", { query: "biryani" })).toMatchObject({ ok: true, status: "REPLAYED" });
    expect(calls).toHaveLength(3);
    expect(m.mode).toBe("HYBRID_FALLBACK");
    expect(m.rateLimitedUntil).not.toBeNull();
    expect(await m.callTool("food", "search_restaurants", { query: "shawarma" })).toMatchObject({ status: "REPLAYED" });
    expect(calls).toHaveLength(3);
    expect(statuses()).toEqual(["ERROR", "REPLAYED", "REPLAYED"]);
  });

  it("429 with a long Retry-After: does not retry early", async () => {
    onTool = () => ({ status: 429, headers: { "retry-after": "1200" } });
    const m = manager();
    await m.callTool("food", "search_restaurants", { query: "biryani" });
    expect(calls).toHaveLength(1);
    expect(Date.parse(m.rateLimitedUntil!)).toBeGreaterThan(Date.now() + 19 * 60_000);
  });

  it("401: two simultaneous calls share one token refresh", async () => {
    onTool = (_tool, auth) => (auth === "Bearer new-token" ? { result: FOUND } : { status: 401 });
    const m = manager();
    const results = await Promise.all(["biryani", "dosa"].map((query) => m.callTool("food", "search_restaurants", { query })));
    expect(results.map((r) => r.status)).toEqual(["OK", "OK"]);
    expect(tokenRequests).toBe(1);
  });

  it("invalid_grant: clears the login, asks once, and replays", async () => {
    onTool = () => ({ status: 401 });
    tokenReply = () => Response.json({ error: "invalid_grant" }, { status: 400 });
    const m = manager();
    expect((await m.callTool("food", "search_restaurants", { query: "biryani" })).status).toBe("REPLAYED");
    await m.callTool("food", "search_restaurants", { query: "dosa" });
    expect(opened.db.select().from(mcpSessions).all()).toHaveLength(0);
    expect(events.filter((e) => e.type === "auth.required")).toEqual([{ type: "auth.required", reason: "LOGIN_EXPIRED" }]);
  });

  it("keeps the login when a refresh fails temporarily", async () => {
    onTool = () => ({ status: 401 });
    tokenReply = () => new Response("", { status: 503 });
    expect((await manager().callTool("food", "search_restaurants", { query: "biryani" })).status).toBe("REPLAYED");
    expect(opened.db.select().from(mcpSessions).all()).toHaveLength(1);
  });

  it("419: clears the session and reports it as revoked", async () => {
    onTool = () => ({ status: 419 });
    expect((await manager().callTool("food", "search_restaurants", { query: "biryani" })).status).toBe("REPLAYED");
    expect(tokens.isConnected()).toBe(false);
    expect(events).toContainEqual({ type: "auth.required", reason: "SESSION_REVOKED" });
  });

  it("403: falls back without retrying", async () => {
    onTool = () => ({ status: 403 });
    expect((await manager().callTool("food", "search_restaurants", { query: "biryani" })).status).toBe("REPLAYED");
    expect(calls).toHaveLength(1);
  });

  it("404: reconnects once for reads", async () => {
    onTool = (_t, _a, n) => (n === 1 ? { status: 404 } : { result: FOUND });
    expect((await manager().callTool("food", "search_restaurants", { query: "biryani" })).status).toBe("OK");
    expect(initializes).toBe(2);
  });

  it.each([404, 429, 500])("never retries or replays an order after HTTP %i", async (status) => {
    onTool = () => ({ status });
    expect(await manager().callTool("food", "place_food_order", {})).toMatchObject({ ok: false, status: "ERROR", httpStatus: status });
    expect(calls).toHaveLength(1);
  });
});

describe("real order guard", () => {
  it.each([["", ""], ["true", ""], ["true", "true"], ["false", "false"]])("sends no order when flags are [%s] and [%s]", async (enable, recording) => {
    vi.stubEnv("ENABLE_REAL_ORDERS", enable);
    vi.stubEnv("DEMO_RECORDING", recording);
    expect(await manager().callTool("food", "place_food_order", {})).toMatchObject({ ok: false, httpStatus: 403 });
    expect([calls.length, initializes]).toEqual([0, 0]);
  });
  it("never books tables, even with real orders on", async () => {
    expect(await manager().callTool("dineout", "book_table", {})).toMatchObject({ ok: false, httpStatus: 403 });
    expect(initializes).toBe(0);
  });
});

describe("replay", () => {
  it("never contacts Swiggy, and has recordings for all three services", async () => {
    const m = manager({ replayOnly: true });
    expect(m.mode).toBe("HYBRID_FALLBACK");
    const results = await Promise.all([
      m.callTool("food", "search_restaurants", { query: "biryani" }),
      m.callTool("im", "search_products", { query: "maggi", addressId: "anything" }),
      m.callTool("dineout", "search_restaurants_dineout", { query: "Pizza Dough" }),
    ]);
    expect(results.map((r) => [r.ok, r.status])).toEqual(Array(3).fill([true, "REPLAYED"]));
    expect(initializes).toBe(0);
    expect([m.toolCount("food"), m.toolCount("im"), m.toolCount("dineout")].every((n) => n > 0)).toBe(true);
  });

  it("reports a miss instead of showing unrelated results", async () => {
    const r = await manager({ replayOnly: true }).callTool("food", "search_restaurants", { query: "sushi" });
    expect(r).toMatchObject({ ok: false, status: "ERROR" });
    expect(r.error).toContain("no matching recording");
  });
});

describe("login", () => {
  it("stores tokens encrypted and allows each state once", async () => {
    tokens.invalidate("LOGIN_EXPIRED");
    const { url, state } = await tokens.beginLogin("im");
    expect(new URL(url).searchParams.get("redirect_uri")).toBe("http://localhost/callback");
    expect(new URL(url).searchParams.get("code_challenge_method")).toBe("S256");
    await tokens.completeLogin({ server: "im", state, cookieState: state, code: "c" });
    expect(await tokens.getAccessToken()).toBe("new-token");
    expect(JSON.stringify(opened.db.select().from(mcpSessions).all())).not.toContain("new-token");
    await expect(tokens.completeLogin({ server: "im", state, cookieState: state, code: "c" })).rejects.toThrow("STATE_EXPIRED");
  });

  it("rejects a missing cookie, the wrong server and an expired state", async () => {
    const a = await tokens.beginLogin("food");
    await expect(tokens.completeLogin({ server: "food", state: a.state, cookieState: undefined, code: "c" })).rejects.toThrow("STATE_MISMATCH");
    await expect(tokens.completeLogin({ server: "im", state: a.state, cookieState: a.state, code: "c" })).rejects.toThrow("STATE_EXPIRED");
    const b = await tokens.beginLogin("food");
    opened.db.update(oauthStates).set({ expiresAt: new Date(0).toISOString() }).run();
    await expect(tokens.completeLogin({ server: "food", state: b.state, cookieState: b.state, code: "c" })).rejects.toThrow("STATE_EXPIRED");
    expect(tokenRequests).toBe(0);
  });

  it("signs cookies per purpose and rejects tampering", () => {
    const signed = signValue("student", "stu_arjun");
    expect(verifyValue("student", signed)).toBe("stu_arjun");
    expect(verifyValue("oauth-state", signed)).toBeUndefined();
    expect(verifyValue("student", signed.replace("arjun", "rahul"))).toBeUndefined();
    expect(verifyValue("student", "stu_arjun")).toBeUndefined();
  });
});
