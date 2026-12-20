import { APP_ORIGIN, handle } from "../../../../../lib/http";
import { getCallbackListener } from "../../../../../lib/mcp/callback-listener";
import { getMcpManager } from "../../../../../lib/mcp/client-manager";
import { isMcpServer } from "../../../../../lib/mcp/servers";
import { takeOAuthState } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const home = (query: string) =>
  new Response(null, { status: 302, headers: { location: `${APP_ORIGIN}/?${query}`, "cache-control": "no-store", "referrer-policy": "no-referrer" } });

export const GET = (request: Request, { params }: { params: Promise<{ server: string }> }) =>
  handle(async () => {
    const { server } = await params;
    const query = new URL(request.url).searchParams;
    const [code, state] = [query.get("code"), query.get("state")];
    const cookieState = await takeOAuthState();
    if (!isMcpServer(server) || !code || !state) return home("auth_error=LOGIN_NOT_COMPLETED");
    const manager = getMcpManager();
    try {
      await manager.tokens.completeLogin({ server, state, cookieState, code });
    } catch (error) {
      console.error("Swiggy login failed:", error instanceof Error ? error.message : "unknown error");
      return home("auth_error=LOGIN_FAILED");
    }
    getCallbackListener().close();
    void manager.syncCatalogs(); // One login covers every server; do not hold up the redirect.
    return home(`connected=${server}`);
  });
