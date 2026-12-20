import { DomainError } from "../../../../../lib/domain/pool-engine";
import { handle } from "../../../../../lib/http";
import { getCallbackListener } from "../../../../../lib/mcp/callback-listener";
import { getMcpManager } from "../../../../../lib/mcp/client-manager";
import { isMcpServer } from "../../../../../lib/mcp/servers";
import { setOAuthState } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (_request: Request, { params }: { params: Promise<{ server: string }> }) =>
  handle(async () => {
    const { server } = await params;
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
