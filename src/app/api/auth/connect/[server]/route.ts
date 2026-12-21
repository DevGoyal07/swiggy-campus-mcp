import { DomainError } from "../../../../../lib/domain/pool-engine";
import { handle } from "../../../../../lib/http";
import { getCallbackListener } from "../../../../../lib/mcp/callback-listener";
import { getMcpManager } from "../../../../../lib/mcp/client-manager";
import { isMcpServer } from "../../../../../lib/mcp/servers";
import { isPublicDemo } from "../../../../../lib/runtime/public-demo";
import { setOAuthState } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (request: Request, { params }: { params: Promise<{ server: string }> }) =>
  handle(async () => {
    const { server } = await params;
    // Swiggy only sends logins back to this computer, so a hosted copy never starts one.
    const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").replace(/:\d+$/, "");
    if (isPublicDemo() || !["localhost", "127.0.0.1"].includes(host)) {
      throw new DomainError("HOSTED_DEMO", "This hosted demo uses recorded Swiggy data. Swiggy login works only on a local copy.", 409);
    }
    if (!isMcpServer(server)) throw new DomainError("UNKNOWN_SERVER", "Choose food, im or dineout.", 404);
    const manager = getMcpManager();
    if (manager.replayOnly) throw new DomainError("REPLAY_MODE", "Swiggy login is off while MCP_MODE=replay.", 409);
    try {
      await getCallbackListener().open();
    } catch (error) {
      console.error("Login listener failed", error);
      throw new DomainError("PORT_80_UNAVAILABLE", "Swiggy login needs port 80 on this computer, but another program is using it.", 503);
    }
    const { url, state } = await manager.tokens.beginLogin(server);
    await setOAuthState(state);
    return new Response(null, { status: 302, headers: { location: url, "cache-control": "no-store" } });
  });
