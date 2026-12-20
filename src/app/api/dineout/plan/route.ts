import { z } from "zod";
import { planDineout } from "../../../../lib/domain/dineout-plan";
import { assertSameOrigin, handle, parseBody } from "../../../../lib/http";
import { getMcpManager } from "../../../../lib/mcp/client-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  partySize: z.number().int().min(2).max(6),
  timeSlot: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  perHeadBudgetPaise: z.number().int().min(5_000).max(1_000_000),
  venueId: z.string().max(40).optional(),
});

/** Read-only: compares restaurants and estimates the bill. Nothing is booked. */
export const POST = (request: Request) =>
  handle(async () => {
    assertSameOrigin(request);
    return Response.json(await planDineout(getMcpManager(), await parseBody(request, Body)));
  });
