import { getMapVenue } from "../../../../../lib/domain/venue-info";
import { handle } from "../../../../../lib/http";
import { getMcpManager } from "../../../../../lib/mcp/client-manager";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Details for one restaurant, for TOUR pins and RIDE approaches. Its tool calls also appear on /api/events. */
export const GET = (_request: Request, { params }: { params: Promise<{ venueId: string }> }) =>
  handle(async () => Response.json(await getMapVenue(getMcpManager(), (await params).venueId)));
