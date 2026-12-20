import { realOrdersEnabled } from "../../../../lib/domain/real-orders";
import { handle } from "../../../../lib/http";
import { getMcpManager } from "../../../../lib/mcp/client-manager";
import { MCP_SERVERS } from "../../../../lib/mcp/servers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = () =>
  handle(() => {
    const manager = getMcpManager();
    const connected = !manager.replayOnly && manager.tokens.isConnected();
    return Response.json({
      servers: Object.fromEntries(MCP_SERVERS.map((server) => [server, { connected, toolCount: manager.toolCount(server) }])),
      mode: manager.mode,
      replayOnly: manager.replayOnly,
      realOrders: realOrdersEnabled(),
      rateLimitedUntil: manager.rateLimitedUntil,
    });
  });
