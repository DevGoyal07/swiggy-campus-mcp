import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../../../lib/db";
import { students, wingPools } from "../../../../../lib/db/schema";
import { assertMate } from "../../../../../lib/domain/invites";
import { getItemCatalog } from "../../../../../lib/domain/item-catalog";
import { addDishes, assertPaidMember, DomainError, listPools } from "../../../../../lib/domain/pool-engine";
import { realOrdersEnabled } from "../../../../../lib/domain/real-orders";
import { assertSameOrigin, handle, parseBody, WantedItems, type PoolRoute } from "../../../../../lib/http";
import { getEventBus } from "../../../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** mateId is for the demo only: it plays a SIMULATED friend who adds their own dishes. */
const Body = z.object({ items: WantedItems, mateId: z.string().min(1).max(64).optional() });

export const POST = (request: Request, { params }: PoolRoute) =>
  handle(async () => {
    assertSameOrigin(request);
    const { poolId } = await params;
    const { items, mateId } = await parseBody(request, Body);
    const db = getDb();
    const me = await getSessionStudentId();
    const studentId = mateId ?? me;
    assertPaidMember(db, poolId, me);
    const pool = db.select().from(wingPools).where(eq(wingPools.id, poolId)).get()!;
    const catalog = getItemCatalog();
    if (mateId) {
      if (realOrdersEnabled()) throw new DomainError("SIMULATION_ONLY", "Friends can only be played while orders are simulated.", 403);
      assertMate(db, me, mateId);
      const mate = db.select().from(students).where(eq(students.id, mateId)).get()!;
      const suits = new Set(catalog.menuFor(mate.dietaryPref, pool.vertical, pool.merchantId).map((d) => d.skuId));
      if (items.some((i) => !suits.has(i.skuId))) throw new DomainError("DIET_MISMATCH", `${mate.name} does not eat that.`, 409);
    }
    addDishes(db, { poolId, studentId, items: catalog.price(pool.vertical, pool.merchantId, items) });
    getEventBus().emit({ type: "pool.updated", poolId });
    return Response.json({ pool: listPools(db, me, { poolId })[0] });
  });
