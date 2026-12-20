import { z } from "zod";
import { askConcierge } from "../../../../lib/agent/concierge";
import { getRanker } from "../../../../lib/agent/gemini-ranker";
import { getDb } from "../../../../lib/db";
import { SCENARIOS } from "../../../../lib/db/schema";
import { assertSameOrigin, handle, parseBody } from "../../../../lib/http";
import { getMcpManager } from "../../../../lib/mcp/client-manager";
import { getSessionStudentId } from "../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ message: z.string().trim().min(1).max(500), scenarioOverride: z.enum(SCENARIOS).optional() });

export const POST = (request: Request) =>
  handle(async () => {
    assertSameOrigin(request);
    const input = await parseBody(request, Body);
    const studentId = await getSessionStudentId();
    return Response.json(await askConcierge({ db: getDb(), mcp: getMcpManager(), ranker: getRanker() }, { studentId, ...input }));
  });
