import { randomBytes, timingSafeEqual } from "node:crypto";
import { eq, lte } from "drizzle-orm";
import type { Db } from "../db/index";
import { mcpOauthClients, mcpSessions, oauthStates } from "../db/schema";
import { decrypt, encrypt } from "../security/crypto";
import type { AuthReason, EventBus } from "./event-bus";
import { buildAuthorization, exchangeCode, OAuthError, refreshSession, registerClient, type OAuthClient, type OAuthSession } from "./oauth-pkce";
import type { McpServer } from "./servers";

/** Phase 0 proved one Swiggy login covers every server, so there is one shared row. */
const SHARED = "swiggy";
const STATE_TTL_MS = 10 * 60_000;
const REFRESH_EARLY_MS = 60_000;

export class AuthRequiredError extends Error {
  constructor(readonly reason: AuthReason) {
    super(`Swiggy login required: ${reason}`);
  }
}

const sameText = (a: string, b: string): boolean => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

export class TokenStore {
  private refreshing?: Promise<string>;
  private lastReason?: AuthReason;

  constructor(private readonly db: Db, private readonly bus: EventBus) {}

  private session() {
    return this.db.select().from(mcpSessions).where(eq(mcpSessions.server, SHARED)).get();
  }

  isConnected(): boolean {
    const row = this.session();
    return row !== undefined && (row.refreshTokenEnc !== null || Date.parse(row.expiresAt) > Date.now());
  }

  async getAccessToken(): Promise<string> {
    const row = this.session();
    if (!row) throw this.require("NOT_CONNECTED");
    if (Date.parse(row.expiresAt) > Date.now() + REFRESH_EARLY_MS) return decrypt(row.accessTokenEnc);
    return this.refresh();
  }

  /**
   * Swiggy rotates refresh tokens, so only one refresh may run at a time.
   * Pass the rejected token: if another request already replaced it, reuse that result.
   */
  refresh(rejectedToken?: string): Promise<string> {
    this.refreshing ??= this.doRefresh(rejectedToken).finally(() => (this.refreshing = undefined));
    return this.refreshing;
  }

  private async doRefresh(rejectedToken?: string): Promise<string> {
    const row = this.session();
    const client = this.client();
    if (!row || !client) throw this.require("NOT_CONNECTED");
    const accessToken = decrypt(row.accessTokenEnc);
    if (rejectedToken !== undefined && rejectedToken !== accessToken) return accessToken;
    if (!row.refreshTokenEnc) throw this.invalidate("LOGIN_EXPIRED");
    try {
      const fresh = await refreshSession({ ...client, accessToken, refreshToken: decrypt(row.refreshTokenEnc), expiresAt: row.expiresAt });
      this.save(fresh);
      return fresh.accessToken;
    } catch (error) {
      if (error instanceof OAuthError && error.status === 419) throw this.invalidate("SESSION_REVOKED");
      // 429 and 5xx are temporary; keep the login and let the caller fall back.
      if (error instanceof OAuthError && error.status < 500 && error.status !== 429) throw this.invalidate("LOGIN_EXPIRED");
      throw error;
    }
  }

  /** Removes the saved login and tells the UI once. */
  invalidate(reason: AuthReason): AuthRequiredError {
    this.db.delete(mcpSessions).where(eq(mcpSessions.server, SHARED)).run();
    return this.require(reason);
  }

  private require(reason: AuthReason): AuthRequiredError {
    if (this.lastReason === undefined) {
      this.lastReason = reason;
      this.bus.emit({ type: "auth.required", reason });
    }
    return new AuthRequiredError(reason);
  }

  private client(): OAuthClient | undefined {
    return this.db.select().from(mcpOauthClients).where(eq(mcpOauthClients.server, SHARED)).get();
  }

  async beginLogin(server: McpServer): Promise<{ url: string; state: string }> {
    let client = this.client();
    if (!client) {
      client = await registerClient();
      this.db.insert(mcpOauthClients).values({ server: SHARED, ...client, createdAt: new Date().toISOString() }).onConflictDoNothing().run();
    }
    // The prefix lets the port-80 listener choose the right callback route.
    const { url, state, codeVerifier } = buildAuthorization(client, `${server}.${randomBytes(32).toString("base64url")}`);
    const now = Date.now();
    this.db.delete(oauthStates).where(lte(oauthStates.expiresAt, new Date(now).toISOString())).run();
    this.db.insert(oauthStates).values({ state, server, codeVerifier, expiresAt: new Date(now + STATE_TTL_MS).toISOString() }).run();
    return { url, state };
  }

  async completeLogin(input: { server: McpServer; state: string; cookieState: string | undefined; code: string }): Promise<void> {
    if (!input.cookieState || !sameText(input.cookieState, input.state)) throw new Error("STATE_MISMATCH");
    // Delete before use, so a login state can never be replayed.
    const saved = this.db.delete(oauthStates).where(eq(oauthStates.state, input.state)).returning().get();
    if (!saved || saved.server !== input.server || Date.parse(saved.expiresAt) <= Date.now()) throw new Error("STATE_EXPIRED");
    const client = this.client();
    if (!client) throw new Error("CLIENT_MISSING");
    this.save(await exchangeCode(client, input.code, saved.codeVerifier));
  }

  save(session: Pick<OAuthSession, "accessToken" | "refreshToken" | "expiresAt">): void {
    const row = {
      accessTokenEnc: encrypt(session.accessToken),
      refreshTokenEnc: session.refreshToken ? encrypt(session.refreshToken) : null,
      expiresAt: session.expiresAt,
    };
    this.db.insert(mcpSessions).values({ server: SHARED, ...row }).onConflictDoUpdate({ target: mcpSessions.server, set: row }).run();
    this.lastReason = undefined;
  }
}
