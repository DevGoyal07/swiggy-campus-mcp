import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../../lib/db";
import { students, VERTICALS } from "../../../lib/db/schema";
import { createPool, DomainError, evaluateCutoffs, listPools } from "../../../lib/domain/pool-engine";
import { assertSameOrigin, handle, parseBody } from "../../../lib/http";
import { getEventBus } from "../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const text = (max: number) => z.string().trim().min(1).max(max);
const NewPoolSchema = z.object({
  vertical: z.enum(VERTICALS),
  hostelId: text(64),
  floor: z.number().int().min(0).max(20),
  dropPointId: text(64),
  merchantId: text(64),
  merchantName: text(120),
  windowLabel: text(80),
});

export const GET = (request: Request) =>
  handle(async () => {
    const db = getDb();
    for (const poolId of evaluateCutoffs(db)) getEventBus().emit({ type: "pool.updated", poolId });
    const hostelId = new URL(request.url).searchParams.get("hostelId") ?? undefined;
    return Response.json({ pools: listPools(db, await getSessionStudentId(), { hostelId }) });
  });

export const POST = (request: Request) =>
  handle(async () => {
    assertSameOrigin(request);
    const input = await parseBody(request, NewPoolSchema);
    const db = getDb();
    const studentId = await getSessionStudentId();
    const student = db.select().from(students).where(eq(students.id, studentId)).get();
    if (student?.hostelId !== input.hostelId) {
      throw new DomainError("WRONG_HOSTEL", "You can only open pools for your own hostel.", 403);
    }
    const poolId = createPool(db, input);
    getEventBus().emit({ type: "pool.updated", poolId });
    return Response.json({ pool: listPools(db, studentId, { poolId })[0] }, { status: 201 });
  });
