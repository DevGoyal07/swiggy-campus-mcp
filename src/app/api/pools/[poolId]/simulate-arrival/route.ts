import { getDb } from "../../../../../lib/db";
import { arriveAtLocker, assertPaidMember, listPools } from "../../../../../lib/domain/pool-engine";
import { assertSameOrigin, handle, type PoolRoute } from "../../../../../lib/http";
import { getEventBus } from "../../../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (request: Request, { params }: PoolRoute) =>
  handle(async () => {
    assertSameOrigin(request);
    const { poolId } = await params;
    const db = getDb();
    const studentId = await getSessionStudentId();
    assertPaidMember(db, poolId, studentId);
    arriveAtLocker(db, poolId);
    getEventBus().emit({ type: "pool.updated", poolId });
    return Response.json({ simulated: true, pool: listPools(db, studentId, { poolId })[0] });
  });
