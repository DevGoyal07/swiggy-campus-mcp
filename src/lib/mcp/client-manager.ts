import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { and, count, eq, notInArray } from "drizzle-orm";
import { getDb, type Db } from "../db/index";
import { mcpTelemetryLogs, mcpToolCatalog } from "../db/schema";
import { getItemCatalog, type ItemCatalog } from "../domain/item-catalog";
import { realOrdersEnabled } from "../domain/real-orders";
import { isPublicDemo } from "../runtime/public-demo";
import { singleton } from "../runtime/singletons";
import { collectPrivateValues, redact, REDACTED } from "../security/redactor";
import { getEventBus, type EventBus } from "./event-bus";
import { FixtureStore, getFixtureStore, type CatalogTool } from "./fixture-store";
import { SWIGGY_ORIGIN } from "./oauth-pkce";
import { readToolData } from "./read-tool-data";
import { MCP_SERVERS, type McpServer } from "./servers";
import { AuthRequiredError, TokenStore } from "./token-store";
import { isLlmAllowed, isOrderingTool, isReadOnlyTool } from "./tool-adapter";

const CALL_TIMEOUT_MS = 20_000;
const RETRY_DELAYS_MS = [500, 1500];
const MAX_INLINE_WAIT_MS = 5_000;
/** Swiggy kept returning 429 for over five minutes in Phase 0, so stop asking for a while. */
const COOLDOWN_MS = 10 * 60_000;
/** After a lost connection, answer from recordings for a moment instead of making every call wait. */
const OFFLINE_PAUSE_MS = 30_000;
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX = 200;
const MAX_CONCURRENT = 2;

type Args = Record<string, unknown>;
export type McpMode = "LIVE" | "HYBRID_FALLBACK";

export interface ToolCallResult {
  ok: boolean;
  data: unknown;
  status: "OK" | "ERROR" | "REPLAYED";
  latencyMs: number;
  error?: string;
  httpStatus?: number;
  /** Served from memory; no new request was made or logged. */
  cached?: boolean;
}

class UpstreamHttpError extends Error {
  readonly #token: string;
  constructor(readonly status: number, readonly retryAfterMs: number | undefined, token: string) {
    super(`Swiggy returned HTTP ${status}`);
    this.#token = token; // Private, so it never appears in logs.
  }
  get rejectedToken(): string {
    return this.#token;
  }
}
class UnknownToolError extends Error {}

function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const ms = /^\d+$/.test(header.trim()) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : undefined;
}

/** HTTP status for a failure; 503 covers network errors and timeouts. */
function statusOf(error: unknown): number {
  if (error instanceof UpstreamHttpError) return error.status;
  if (error instanceof UnknownToolError) return 400;
  const message = error instanceof Error ? error.message : "";
  if (/too many requests|rate.?limit/i.test(message)) return 429;
  const code = (error as { code?: unknown } | null)?.code;
  return code === -32602 || code === -32601 || code === -32600 ? 400 : 503;
}

const isTimeout = (error: unknown): boolean => (error as { code?: unknown } | null)?.code === -32001 || (error instanceof Error && error.name === "TimeoutError");
/** Swiggy could not be reached at all, as opposed to answering with an error. */
const isNetworkFailure = (error: unknown): boolean => isTimeout(error) || (error instanceof TypeError && /fetch failed/i.test(error.message));

/** Keeps event payloads small; the full redacted response stays in the database. */
function compact(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.length > 240 ? `${value.slice(0, 240)}…` : value;
  if (typeof value !== "object" || value === null) return value;
  if (depth >= 7) return "…";
  if (Array.isArray(value)) {
    const head = value.slice(0, 3).map((v) => compact(v, depth + 1));
    return value.length > 3 ? [...head, `… ${value.length - 3} more`] : head;
  }
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, compact(v, depth + 1)]));
}

export interface ManagerDeps {
  db: Db;
  bus: EventBus;
  tokens: TokenStore;
  fixtures?: FixtureStore;
  /** Learns item prices from every live menu or product search. */
  items?: ItemCatalog;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  /** When true, never contact Swiggy. */
  replayOnly?: boolean;
}

export class McpManager {
  private readonly db: Db;
  private readonly bus: EventBus;
  readonly tokens: TokenStore;
  private readonly fixtures: FixtureStore;
  private readonly items?: ItemCatalog;
  private readonly fetch: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  readonly replayOnly: boolean;

  private readonly clients = new Map<McpServer, Promise<Client>>();
  private connectQueue: Promise<unknown> = Promise.resolve();
  private readonly cache = new Map<string, { expires: number; data: unknown }>();
  private active = 0;
  private readonly waiting: (() => void)[] = [];
  private cooldownUntil = 0;
  private offlineUntil = 0;
  private privateValues: string[] = [];

  constructor(deps: ManagerDeps) {
    this.db = deps.db;
    this.bus = deps.bus;
    this.tokens = deps.tokens;
    this.fixtures = deps.fixtures ?? new FixtureStore();
    this.items = deps.items;
    this.fetch = deps.fetch ?? ((input, init) => fetch(input, init));
    this.sleep = deps.sleep ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
    this.replayOnly = deps.replayOnly ?? false;
    // Until the first live connection, use the recorded tool list.
    for (const server of MCP_SERVERS) {
      const recorded = this.fixtures.catalog(server);
      if (recorded.length && this.toolCount(server) === 0) this.saveCatalog(server, recorded);
    }
  }

  get mode(): McpMode {
    return !this.replayOnly && !this.paused && this.tokens.isConnected() ? "LIVE" : "HYBRID_FALLBACK";
  }
  /** True while rate-limited or offline, when recordings answer at once. */
  private get paused(): boolean {
    return Date.now() < Math.max(this.cooldownUntil, this.offlineUntil);
  }
  get rateLimitedUntil(): string | null {
    return this.cooldownUntil > Date.now() ? new Date(this.cooldownUntil).toISOString() : null;
  }
  toolCount(server: McpServer): number {
    return this.db.select({ n: count() }).from(mcpToolCatalog).where(eq(mcpToolCatalog.server, server)).get()?.n ?? 0;
  }

  /**
   * Calls a tool live. Failed reads fall back to a matching recording (REPLAYED).
   * Mutations are sent at most once and are never replayed, so callers always
   * know when a real change did not happen or its outcome is unknown.
   */
  async callTool(server: McpServer, tool: string, args: Args = {}, options: { replay?: boolean } = {}): Promise<ToolCallResult> {
    const readOnly = isReadOnlyTool(tool);
    // Last line of defence: whatever calls this, real orders need both flags, and tables are never booked.
    if (isOrderingTool(tool) && (tool.startsWith("book_") || !realOrdersEnabled())) {
      return { ok: false, data: null, status: "ERROR", latencyMs: 0, error: "Real ordering is turned off", httpStatus: 403 };
    }
    // Dineout is discovery only: no booking carts, bookings or payments, whatever the flags say.
    if (server === "dineout" && !readOnly) {
      return { ok: false, data: null, status: "ERROR", latencyMs: 0, error: "Dineout is read-only in this app", httpStatus: 403 };
    }
    const cacheKey = /^(search_|get_restaurant)/.test(tool)
      ? JSON.stringify([server, tool, Object.entries(args).sort(([a], [b]) => a.localeCompare(b))])
      : undefined;
    const hit = cacheKey ? this.cache.get(cacheKey) : undefined;
    if (hit && hit.expires > Date.now()) return { ok: true, data: hit.data, status: "OK", latencyMs: 0, cached: true };

    const started = performance.now();
    const elapsed = () => Math.round(performance.now() - started);
    let failure: { error: string; httpStatus?: number } = { error: "Live calls are paused" };

    if (!options.replay && !this.replayOnly && !this.paused) {
      try {
        const raw = await this.limited(() => this.callLive(server, tool, args, readOnly));
        const parsed = readToolData(raw);
        if (/address/i.test(tool)) this.privateValues = [...new Set([...this.privateValues, ...collectPrivateValues(parsed.data)])];
        const latencyMs = elapsed();
        this.record(server, tool, args, parsed.ok ? parsed.data : { error: parsed.error }, latencyMs, parsed.ok ? "OK" : "ERROR");
        if (parsed.ok) this.items?.remember(server, tool, parsed.data);
        if (parsed.ok && cacheKey) this.remember(cacheKey, parsed.data);
        if (!readOnly) this.cache.clear();
        return { ...parsed, status: parsed.ok ? "OK" : "ERROR", latencyMs };
      } catch (error) {
        failure = { error: error instanceof Error ? error.message : "Unknown failure", httpStatus: error instanceof AuthRequiredError ? 401 : statusOf(error) };
        if (readOnly && isNetworkFailure(error)) this.offlineUntil = Date.now() + OFFLINE_PAUSE_MS;
        this.record(server, tool, args, { error: failure.error }, elapsed(), "ERROR");
        if (error instanceof UnknownToolError) return { ok: false, data: null, status: "ERROR", latencyMs: elapsed(), ...failure };
      }
    }

    if (readOnly) {
      const recorded = this.fixtures.find(server, tool, args);
      if (recorded !== undefined) {
        const parsed = readToolData(recorded);
        const latencyMs = elapsed();
        this.record(server, tool, args, parsed.data, latencyMs, "REPLAYED");
        return { ...parsed, status: "REPLAYED", latencyMs };
      }
      failure.error += "; no matching recording";
    }
    return { ok: false, data: null, status: "ERROR", latencyMs: elapsed(), ...failure };
  }

  private async callLive(server: McpServer, tool: string, args: Args, readOnly: boolean): Promise<unknown> {
    let refreshed = false;
    let reinitialized = false;
    let retries = 0;
    for (;;) {
      try {
        const client = await this.client(server);
        if (!this.hasTool(server, tool)) throw new UnknownToolError(`${server} has no tool named ${tool}`);
        return await client.callTool({ name: tool, arguments: args }, undefined, { timeout: CALL_TIMEOUT_MS });
      } catch (error) {
        if (error instanceof AuthRequiredError || error instanceof UnknownToolError) throw error;
        const status = statusOf(error);
        if (status === 419) throw this.tokens.invalidate("SESSION_REVOKED");
        if (status === 401 && error instanceof UpstreamHttpError) {
          if (refreshed) throw this.tokens.invalidate("LOGIN_EXPIRED");
          refreshed = true;
          await this.tokens.refresh(error.rejectedToken); // The request was rejected, so repeating it is safe.
          continue;
        }
        if (status === 404) {
          this.clients.delete(server);
          if (!readOnly || reinitialized) throw error;
          reinitialized = true;
          continue;
        }
        // A request that already timed out once is not worth another 20-second wait.
        const temporary = (status === 429 || status >= 500) && !isTimeout(error);
        const hinted = error instanceof UpstreamHttpError ? error.retryAfterMs : undefined;
        const delay = hinted ?? RETRY_DELAYS_MS[retries];
        if (temporary && readOnly && retries < RETRY_DELAYS_MS.length && delay !== undefined && delay <= MAX_INLINE_WAIT_MS) {
          retries++;
          await this.sleep(delay);
          continue;
        }
        if (status === 429) this.cooldownUntil = Date.now() + Math.max(hinted ?? 0, COOLDOWN_MS);
        throw error;
      }
    }
  }

  /** Swiggy asks clients to initialize servers one at a time and then reuse the connection. */
  private client(server: McpServer): Promise<Client> {
    const existing = this.clients.get(server);
    if (existing) return existing;
    const created = this.connectQueue.then(() => this.connect(server));
    this.connectQueue = created.catch(() => {});
    this.clients.set(server, created);
    created.catch(() => {
      if (this.clients.get(server) === created) this.clients.delete(server);
    });
    return created;
  }

  private async connect(server: McpServer): Promise<Client> {
    const authorizedFetch: typeof fetch = async (input, init) => {
      const token = await this.tokens.getAccessToken();
      const headers = new Headers(init?.headers);
      headers.set("authorization", `Bearer ${token}`);
      const res = await this.fetch(input, { ...init, headers });
      // GET is the optional event stream; the SDK handles its 405 itself.
      if (res.status >= 400 && init?.method === "POST") {
        await res.body?.cancel();
        throw new UpstreamHttpError(res.status, parseRetryAfter(res.headers.get("retry-after")), token);
      }
      return res;
    };
    const client = new Client({ name: "local-mcp-client", version: "0.1.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${SWIGGY_ORIGIN}/${server}`), { fetch: authorizedFetch }), {
      timeout: CALL_TIMEOUT_MS,
    });
    const tools: CatalogTool[] = [];
    let cursor: string | undefined;
    do {
      const page = await client.listTools(cursor ? { cursor } : {}, { timeout: CALL_TIMEOUT_MS });
      tools.push(...page.tools);
      cursor = page.nextCursor;
    } while (cursor);
    this.saveCatalog(server, tools);
    return client;
  }

  /** Called after login so the header shows live tool counts. */
  async syncCatalogs(): Promise<void> {
    if (this.replayOnly || this.rateLimitedUntil) return;
    for (const server of MCP_SERVERS) {
      try {
        await this.client(server);
      } catch (error) {
        if (statusOf(error) === 429) {
          this.cooldownUntil = Date.now() + COOLDOWN_MS;
          return;
        }
      }
    }
  }

  private hasTool(server: McpServer, name: string): boolean {
    return this.db.select({ id: mcpToolCatalog.id }).from(mcpToolCatalog).where(eq(mcpToolCatalog.id, `${server}:${name}`)).get() !== undefined;
  }

  private saveCatalog(server: McpServer, tools: readonly CatalogTool[]): void {
    if (!tools.length) return;
    const updatedAt = new Date().toISOString();
    this.db.transaction((tx) => {
      for (const tool of tools) {
        const row = {
          id: `${server}:${tool.name}`, server, name: tool.name, description: tool.description ?? "",
          inputSchema: tool.inputSchema, isLlmAllowed: isLlmAllowed(server, tool.name), updatedAt,
        };
        tx.insert(mcpToolCatalog).values(row).onConflictDoUpdate({ target: mcpToolCatalog.id, set: row }).run();
      }
      tx.delete(mcpToolCatalog)
        .where(and(eq(mcpToolCatalog.server, server), notInArray(mcpToolCatalog.name, tools.map((t) => t.name))))
        .run();
    });
  }

  private remember(key: string, data: unknown): void {
    const oldest = this.cache.keys().next().value;
    if (this.cache.size >= CACHE_MAX && oldest !== undefined) this.cache.delete(oldest);
    this.cache.set(key, { expires: Date.now() + CACHE_TTL_MS, data });
  }

  private async limited<T>(work: () => Promise<T>): Promise<T> {
    if (this.active >= MAX_CONCURRENT) await new Promise<void>((resume) => this.waiting.push(resume));
    else this.active++;
    try {
      return await work();
    } finally {
      const next = this.waiting.shift();
      if (next) next(); // Hands its slot straight to the next caller.
      else this.active--;
    }
  }

  private record(server: McpServer, tool: string, args: Args, response: unknown, latencyMs: number, status: ToolCallResult["status"]): void {
    const entry = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      server,
      latencyMs,
      status,
    };
    const safeArgs = redact(args, this.privateValues);
    // Address tools are personal from top to bottom, so nothing from them is kept.
    const safeResponse = /address/i.test(tool) ? REDACTED : redact(response, this.privateValues);
    this.db.insert(mcpTelemetryLogs).values({ ...entry, toolName: tool, argsRedacted: safeArgs, responseRedacted: safeResponse }).run();
    this.bus.emit({ type: "mcp.call", ...entry, tool, args: compact(safeArgs), response: compact(safeResponse) });
  }
}

export const getMcpManager = (): McpManager =>
  singleton("mcpManager", () => {
    const db = getDb();
    const bus = getEventBus();
    return new McpManager({
      db, bus, tokens: new TokenStore(db, bus), fixtures: getFixtureStore(), items: getItemCatalog(), replayOnly: process.env.MCP_MODE === "replay" || isPublicDemo(),
    });
  });
