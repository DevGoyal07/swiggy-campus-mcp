import { afterEach, describe, expect, it } from "vitest";
import { getDb } from "../src/lib/db";
import { wingPools } from "../src/lib/db/schema";
import { assertSameOrigin } from "../src/lib/http";
import { getMcpManager } from "../src/lib/mcp/client-manager";
import { getRanker } from "../src/lib/agent/gemini-ranker";
import { realOrdersEnabled } from "../src/lib/domain/real-orders";
import { expiredSandboxes, IDLE_MS, runInSandbox } from "../src/lib/runtime/public-demo";
import { dropSandbox, sandboxExists } from "../src/lib/runtime/singletons";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const post = (origin: string, headers: Record<string, string> = {}) =>
  new Request("http://0.0.0.0:8080/api/pools", { method: "POST", headers: { origin, ...headers } });

afterEach(() => {
  delete process.env.PUBLIC_DEMO;
  for (const id of [A, B]) dropSandbox(id);
});

describe("hosted public demo", () => {
  it("gives each visitor a campus of their own", () => {
    const poolsIn = (id: string) => runInSandbox(id, () => getDb().select().from(wingPools).all().length);
    const before = poolsIn(B);
    runInSandbox(A, () => getDb().update(wingPools).set({ status: "CANCELLED" }).run());
    runInSandbox(A, () => expect(getDb().select().from(wingPools).all().every((p) => p.status === "CANCELLED")).toBe(true));
    expect(runInSandbox(B, () => getDb().select().from(wingPools).all().some((p) => p.status !== "CANCELLED"))).toBe(true);
    expect(poolsIn(B)).toBe(before);
    expect(runInSandbox(A, () => getDb())).not.toBe(runInSandbox(B, () => getDb()));
  });

  it("frees a campus left idle", () => {
    runInSandbox(A, () => getDb());
    expect(sandboxExists(A)).toBe(true);
    const dropped = expiredSandboxes(Date.now() + IDLE_MS + 1);
    expect(dropped).toContain(A);
    for (const id of dropped) dropSandbox(id);
    expect(sandboxExists(A)).toBe(false);
  });

  it("accepts its own public address only when hosted", () => {
    const own = post("https://campus.up.railway.app", { host: "campus.up.railway.app", "x-forwarded-proto": "https" });
    expect(() => assertSameOrigin(own)).toThrow();
    process.env.PUBLIC_DEMO = "true";
    expect(() => assertSameOrigin(own)).not.toThrow();
    expect(() => assertSameOrigin(post("https://evil.example", { host: "campus.up.railway.app", "x-forwarded-proto": "https" }))).toThrow();
    expect(() => assertSameOrigin(post("http://localhost:3000"))).not.toThrow();
  });

  it("never logs in, ranks with Gemini or places a real order", () => {
    process.env.PUBLIC_DEMO = "true";
    expect(runInSandbox(A, () => getMcpManager().replayOnly)).toBe(true);
    expect(realOrdersEnabled({ ENABLE_REAL_ORDERS: "true", DEMO_RECORDING: "false", MCP_MODE: "live", PUBLIC_DEMO: "true" })).toBe(false);
    const key = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "test-key";
    try {
      expect(getRanker()).toBeNull();
    } finally {
      if (key === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = key;
    }
  });
});
