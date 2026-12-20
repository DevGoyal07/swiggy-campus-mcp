import { getDb } from "../../../../../lib/db";
import { getDispatchTokens } from "../../../../../lib/domain/dispatch";
import { assertPaidMember } from "../../../../../lib/domain/pool-engine";
import { assertSameOrigin, handle, type PoolRoute } from "../../../../../lib/http";
import { getSessionStudentId } from "../../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (request: Request, { params }: PoolRoute) =>
  handle(async () => {
    assertSameOrigin(request);
    const { poolId } = await params;
    const studentId = await getSessionStudentId();
    assertPaidMember(getDb(), poolId, studentId);
    return Response.json(getDispatchTokens().issue(poolId, studentId), { headers: { "cache-control": "no-store" } });
  });
