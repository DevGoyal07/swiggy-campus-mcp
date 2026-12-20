import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { openDatabase } from "../../src/lib/db/index";
import { EventBus } from "../../src/lib/mcp/event-bus";
import { TokenStore } from "../../src/lib/mcp/token-store";
import { buildAuthorization, exchangeCode, refreshSession, registerClient, SWIGGY_ORIGIN, type OAuthSession } from "../../src/lib/mcp/oauth-pkce";
import { decrypt, encrypt } from "../../src/lib/security/crypto";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const FIXTURES = resolve(ROOT, "data/seed/mcp-fixtures.json");
export const SERVERS = ["food", "im", "dineout"] as const;
export type ServerName = (typeof SERVERS)[number];

const SESSION_FILE = resolve(ROOT, ".auth/swiggy-session.enc");
const LOGIN_TIMEOUT_MS = 9 * 60_000;

export function loadEnv(): void {
  const file = resolve(ROOT, ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
  encrypt("startup check"); // Fail before login if ENCRYPTION_SECRET is unusable.
}

/** Write then rename, so an interrupted run never leaves a half-written file. */
export function writeAtomic(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.tmp`, content, { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
}

const saveSession = (session: OAuthSession) => writeAtomic(SESSION_FILE, encrypt(JSON.stringify(session)));

function listen(server: Server, host: string): Promise<void> {
  return new Promise((ok, fail) => {
    server.once("error", fail);
    server.listen({ port: 80, host, exclusive: true }, () => {
      server.off("error", fail);
      ok();
    });
  });
}

async function login(): Promise<OAuthSession> {
  const client = await registerClient();
  const { url, state, codeVerifier } = buildAuthorization(client);
  let settle!: { ok: (code: string) => void; fail: (error: Error) => void };
  const codePromise = new Promise<string>((ok, fail) => (settle = { ok, fail }));
  codePromise.catch(() => {}); // Handled below; avoids an unhandled rejection during setup.

  // "localhost" may resolve to IPv4 or IPv6, so listen on both loopback addresses.
  const servers = ["127.0.0.1", "::1"].map((host) => ({
    host,
    server: createServer((req, res) => {
      const incoming = new URL(req.url ?? "/", "http://localhost");
      const reply = (status: number, text: string) => {
        res.writeHead(status, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", connection: "close" });
        res.end(text);
      };
      if (incoming.pathname !== "/callback") return reply(404, "Not found");
      if (incoming.searchParams.get("state") !== state) return reply(400, "Login state did not match. Return to the terminal and try again.");
      const code = incoming.searchParams.get("code");
      if (!code) {
        reply(400, "Swiggy did not approve the login. Return to the terminal.");
        return settle.fail(new Error(`Swiggy returned: ${incoming.searchParams.get("error") ?? "no authorization code"}`));
      }
      reply(200, "Swiggy login received. You can close this tab and return to the terminal.");
      settle.ok(code);
    }),
  }));
  const timer = setTimeout(() => settle.fail(new Error("Login timed out. Run the command again.")), LOGIN_TIMEOUT_MS);
  try {
    const results = await Promise.allSettled(servers.map(({ server, host }) => listen(server, host)));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) throw new Error(`Cannot listen on localhost port 80: ${String(failed.reason)}`);
    console.log(`Log in to Swiggy in your browser. If it does not open, visit:\n${url}\n`);
    if (process.platform === "win32") {
      spawn("rundll32", ["url.dll,FileProtocolHandler", url], { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
    }
    const session = await exchangeCode(client, await codePromise, codeVerifier);
    saveSession(session);
    console.log("LOGIN OK: permitted redirect and token exchange both work.");
    return session;
  } finally {
    clearTimeout(timer);
    for (const { server } of servers) server.close();
  }
}

/** The login made in the app with "Log in to Swiggy". A refreshed token is saved back there, so the app stays logged in. */
async function appSession(): Promise<{ accessToken: string } | null> {
  const file = resolve(ROOT, process.env.SWIGGY_CAMPUS_DB || "data/swiggy-campus.db");
  if (!existsSync(file)) return null;
  const { db, sqlite } = openDatabase(file);
  try {
    const tokens = new TokenStore(db, new EventBus());
    return tokens.isConnected() ? { accessToken: await tokens.getAccessToken() } : null;
  } finally {
    sqlite.close();
  }
}

/** Uses the app's login first, then the scripts' own. */
export async function getSession(): Promise<{ accessToken: string }> {
  const app = await appSession();
  if (app) {
    console.log("Using the login from the app");
    return app;
  }
  if (existsSync(SESSION_FILE)) {
    try {
      const saved = JSON.parse(decrypt(readFileSync(SESSION_FILE, "utf8"))) as OAuthSession;
      if (Date.parse(saved.expiresAt) > Date.now() + 5 * 60_000) return saved;
      const fresh = await refreshSession(saved);
      saveSession(fresh);
      return fresh;
    } catch (error) {
      console.log(`Saved login is unusable (${error instanceof Error ? error.message : "unknown error"}). Logging in again.`);
    }
  }
  return login();
}

/**
 * Retries 429 and 5xx up to twice, honouring Retry-After. Safe here only because
 * these scripts make read-only calls; never reuse this for orders or checkout.
 */
const readOnlyFetch: typeof fetch = async (input, init) => {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(input, init);
    if (attempt >= 2 || (res.status !== 429 && res.status < 500)) return res;
    const header = Number(res.headers.get("retry-after"));
    const waitMs = header > 0 ? header * 1000 : 2_000 * 2 ** attempt + Math.random() * 500;
    if (waitMs > 20_000) return res; // Too long to wait inside one call; report it instead.
    console.log(`     HTTP ${res.status}; retrying in ${Math.ceil(waitMs / 1000)}s`);
    await res.body?.cancel();
    await new Promise((done) => setTimeout(done, waitMs));
  }
};

export async function connect(server: ServerName, session: { accessToken: string }, fetchImpl: typeof fetch = readOnlyFetch): Promise<Client> {
  const client = new Client({ name: "local-mcp-client", version: "0.1.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${SWIGGY_ORIGIN}/${server}`), {
      fetch: fetchImpl,
      requestInit: { headers: { Authorization: `Bearer ${session.accessToken}` } },
    }),
  );
  return client;
}

export async function listAllTools(client: Client) {
  const tools = [];
  let cursor: string | undefined;
  do {
    const page = await client.listTools(cursor ? { cursor } : {});
    tools.push(...page.tools);
    cursor = page.nextCursor;
  } while (cursor);
  return tools;
}
