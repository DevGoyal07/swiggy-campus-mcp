import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const SWIGGY_ORIGIN = "https://mcp.swiggy.com";
/** Swiggy matches redirect URIs exactly; this one is on its permitted list. */
export const REDIRECT_URI = "http://localhost/callback";
const SCOPE = "mcp:tools";
const TIMEOUT_MS = 20_000;

const MetadataSchema = z.object({
  authorization_endpoint: z.url(),
  token_endpoint: z.url(),
  registration_endpoint: z.url(),
});
const TokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().optional(),
  expires_in: z.number().positive().default(432_000),
});

export interface OAuthClient {
  clientId: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
}
export interface OAuthSession extends OAuthClient {
  accessToken: string;
  refreshToken?: string;
  expiresAt: string;
}

export class OAuthError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(`Token request failed: HTTP ${status} ${code}`);
  }
}

/** Endpoints receive credentials, so only accept HTTPS on Swiggy's own origin. */
function assertSwiggy(url: string): string {
  if (new URL(url).origin !== SWIGGY_ORIGIN) throw new Error("OAuth metadata points outside mcp.swiggy.com.");
  return url;
}

export async function registerClient(): Promise<OAuthClient> {
  const metaRes = await fetch(`${SWIGGY_ORIGIN}/.well-known/oauth-authorization-server`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!metaRes.ok) throw new Error(`OAuth metadata failed: HTTP ${metaRes.status}`);
  const meta = MetadataSchema.parse(await metaRes.json());
  const res = await fetch(assertSwiggy(meta.registration_endpoint), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_name: "Local MCP Client",
      redirect_uris: [REDIRECT_URI],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Client registration failed: HTTP ${res.status}`);
  const { client_id } = z.object({ client_id: z.string().min(1) }).parse(await res.json());
  return {
    clientId: client_id,
    authorizationEndpoint: assertSwiggy(meta.authorization_endpoint),
    tokenEndpoint: assertSwiggy(meta.token_endpoint),
  };
}

export function buildAuthorization(
  client: OAuthClient,
  state = randomBytes(32).toString("base64url"),
): { url: string; state: string; codeVerifier: string } {
  const codeVerifier = randomBytes(64).toString("base64url");
  const url = new URL(client.authorizationEndpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: client.clientId,
    redirect_uri: REDIRECT_URI,
    code_challenge: createHash("sha256").update(codeVerifier).digest("base64url"),
    code_challenge_method: "S256",
    state,
    scope: SCOPE,
  }).toString();
  return { url: url.toString(), state, codeVerifier };
}

async function requestToken(client: OAuthClient, params: Record<string, string>, previousRefresh?: string): Promise<OAuthSession> {
  const res = await fetch(client.tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ client_id: client.clientId, ...params }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    throw new OAuthError(res.status, typeof body.error === "string" ? body.error : "unknown_error");
  }
  const token = TokenSchema.parse(await res.json());
  return {
    clientId: client.clientId,
    authorizationEndpoint: client.authorizationEndpoint,
    tokenEndpoint: client.tokenEndpoint,
    accessToken: token.access_token,
    refreshToken: token.refresh_token ?? previousRefresh,
    expiresAt: new Date(Date.now() + token.expires_in * 1000).toISOString(),
  };
}

export const exchangeCode = (client: OAuthClient, code: string, codeVerifier: string): Promise<OAuthSession> =>
  requestToken(client, { grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI, code_verifier: codeVerifier });

export function refreshSession(session: OAuthSession): Promise<OAuthSession> {
  if (!session.refreshToken) throw new Error("No refresh token; log in again.");
  return requestToken(session, { grant_type: "refresh_token", refresh_token: session.refreshToken }, session.refreshToken);
}
