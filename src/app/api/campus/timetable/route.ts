import { getDb } from "../../../../lib/db";
import { ingestTimetable } from "../../../../lib/domain/timetable";
import { assertSameOrigin, handle } from "../../../../lib/http";
import { getSessionStudentId } from "../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The simulated timetable upload. It takes no file. */
export const POST = (request: Request) =>
  handle(async () => {
    assertSameOrigin(request);
    return Response.json(ingestTimetable(getDb(), await getSessionStudentId()));
  });
