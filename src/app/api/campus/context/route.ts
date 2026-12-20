import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import campusSeed from "../../../../../data/seed/campus-context.json";
import { getDb, type Db } from "../../../../lib/db";
import { campusContext, orderMatesGraph, SCENARIOS, students } from "../../../../lib/db/schema";
import { calendarFor, istDate, resolveCalendar } from "../../../../lib/domain/campus-calendar";
import { zoneOf } from "../../../../lib/domain/context-resolver";
import { messRadar, todaysMesses } from "../../../../lib/domain/mess-menu";
import { DomainError } from "../../../../lib/domain/pool-engine";
import { assertSameOrigin, handle, parseBody } from "../../../../lib/http";
import { getEventBus } from "../../../../lib/mcp/event-bus";
import { getSessionStudentId } from "../../../../lib/security/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function readContext(db: Db, studentId: string) {
  const now = new Date();
  const row = db.select().from(campusContext).where(eq(campusContext.id, campusSeed.id)).get();
  const student = db.select().from(students).where(eq(students.id, studentId)).get();
  if (!row || !student) throw new DomainError("NOT_SEEDED", "Campus data is missing.", 500);
  const orderMates = db
    .select({ edge: orderMatesGraph, mate: students })
    .from(orderMatesGraph)
    .innerJoin(students, eq(students.id, orderMatesGraph.mateId))
    .where(eq(orderMatesGraph.studentId, student.id))
    .orderBy(desc(orderMatesGraph.sharedOrdersCount))
    .all()
    .map(({ edge, mate }) => ({
      id: mate.id, name: mate.name, hostelId: mate.hostelId, floor: mate.floor, sharedOrdersCount: edge.sharedOrdersCount,
      lastOrderedTogether: edge.lastOrderedTogether, usualCravingTag: edge.usualCravingTag,
      canJoinYourPools: mate.hostelId === student.hostelId,
    }));
  const { source, events, nextTest } = calendarFor(student, [campusSeed.active_calendar_event], now);
  return {
    context: {
      id: row.id, campusName: row.campusName, lat: row.lat, lng: row.lng, activeDay: istDate(now), scenario: row.activeScenario,
      activeCalendarEvent: row.activeScenario === "QUIZ_NIGHT" ? nextTest : null, calendar: { source, events },
      academicCalendar: resolveCalendar(campusSeed.academic_calendar, campusSeed.active_calendar_event, now),
      messes: todaysMesses(row.messMenu, zoneOf(student.hostelId)), messRadar: messRadar(row.messMenu, zoneOf(student.hostelId)), hostels: campusSeed.hostels, dropPoints: campusSeed.drop_points, lockers: campusSeed.lockers,
    },
    student,
    orderMates,
  };
}

export const GET = () => handle(async () => Response.json(readContext(getDb(), await getSessionStudentId())));

export const PATCH = (request: Request) =>
  handle(async () => {
    assertSameOrigin(request);
    const { preset } = await parseBody(request, z.object({ preset: z.enum(SCENARIOS) }));
    const db = getDb();
    db.update(campusContext)
      .set({ activeScenario: preset })
      .where(eq(campusContext.id, campusSeed.id))
      .run();
    getEventBus().emit({ type: "scenario.changed", scenario: preset });
    return Response.json(readContext(db, await getSessionStudentId()));
  });
