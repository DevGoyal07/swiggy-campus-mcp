import { z } from "zod";
import { getDb } from "../../../../../lib/db";
import { dispatchPool, getDispatchTokens, getOrderGateway } from "../../../../../lib/domain/dispatch";
import { listPools } from "../../../../../lib/domain/pool-engine";
import { assertSameOrigin, handle, parseBody, type PoolRoute } from "../../../../../lib/http";
import { getEventBus } from "../../../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (request: Request, { params }: PoolRoute) =>
  handle(async () => {
    assertSameOrigin(request);
    const { poolId } = await params;
    const { dispatchToken } = await parseBody(request, z.object({ dispatchToken: z.string().min(1).max(128) }));
    const studentId = await getSessionStudentId();
    getDispatchTokens().consume(dispatchToken, poolId, studentId);
    const db = getDb();
    const { simulated } = await dispatchPool({ db, bus: getEventBus(), gateway: getOrderGateway() }, poolId);
    return Response.json({ simulated, pool: listPools(db, studentId, { poolId })[0] });
  });
