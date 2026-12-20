import { z } from "zod";
import { getDb } from "../../../../../lib/db";
import { getItemCatalog } from "../../../../../lib/domain/item-catalog";
import { assertCanJoin, listPools, payAndLock } from "../../../../../lib/domain/pool-engine";
import { assertSameOrigin, handle, parseBody, WantedItems, type PoolRoute } from "../../../../../lib/http";
import { getEventBus } from "../../../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ items: WantedItems });

export const POST = (request: Request, { params }: PoolRoute) =>
  handle(async () => {
    assertSameOrigin(request);
    const { poolId } = await params;
    const { items } = await parseBody(request, Body);
    const db = getDb();
    const studentId = await getSessionStudentId();
    const { pool } = assertCanJoin(db, poolId, studentId);
    payAndLock(db, { poolId, studentId, items: getItemCatalog().price(pool.vertical, pool.merchantId, items) });
    getEventBus().emit({ type: "pool.updated", poolId });
    return Response.json({ pool: listPools(db, studentId, { poolId })[0] });
  });
