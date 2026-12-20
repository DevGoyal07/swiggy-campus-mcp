import { z } from "zod";
import { getDb } from "../../../../../lib/db";
import { inviteMate } from "../../../../../lib/domain/invites";
import { getItemCatalog } from "../../../../../lib/domain/item-catalog";
import { assertSameOrigin, handle, parseBody, type PoolRoute } from "../../../../../lib/http";
import { getEventBus } from "../../../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (request: Request, { params }: PoolRoute) =>
  handle(async () => {
    assertSameOrigin(request);
    const { poolId } = await params;
    const { targetMateId } = await parseBody(request, z.object({ targetMateId: z.string().min(1).max(64) }));
    const deps = { db: getDb(), bus: getEventBus(), catalog: getItemCatalog() };
    return Response.json(inviteMate(deps, { poolId, inviterId: await getSessionStudentId(), mateId: targetMateId }), { status: 202 });
  });
