import { eq } from "drizzle-orm";
import campusSeed from "../../../data/seed/campus-context.json";
import type { Db } from "../db/index";
import { campusContext, students, type Scenario } from "../db/schema";
import { calendarFor } from "./campus-calendar";
import { DomainError } from "./errors";
import { messRadar } from "./mess-menu";
import { listPools } from "./pool-engine";

/** The part of campus a hostel belongs to, which decides its mess. */
export const zoneOf = (hostelId: string): string | undefined => campusSeed.hostels.find((h) => h.id === hostelId)?.zone;

/** Everything the concierge needs to know about the student and campus right now. */
export function resolveContext(db: Db, studentId: string, scenarioOverride?: Scenario, now = new Date()) {
  const student = db.select().from(students).where(eq(students.id, studentId)).get();
  const campus = db.select().from(campusContext).where(eq(campusContext.id, campusSeed.id)).get();
  if (!student || !campus) throw new DomainError("NOT_SEEDED", "Campus data is missing.", 500);
  const scenario = scenarioOverride ?? campus.activeScenario;
  const event = scenario === "QUIZ_NIGHT" ? calendarFor(student, [campusSeed.active_calendar_event], now).nextTest : null;
  return {
    student,
    scenario,
    event,
    /** Mess Radar: a poor mess day is a good reason to suggest a pooled meal. */
    messIsPoor: messRadar(campus.messMenu, zoneOf(student.hostelId))?.weak ?? false,
    location: { latitude: campus.lat, longitude: campus.lng },
    openPools: listPools(db, studentId, { hostelId: student.hostelId }).filter(
      (p) => p.status === "OPEN" && p.paidCount < p.maxMembers && !p.members.some((m) => m.studentId === studentId && m.paymentStatus === "PAID_LOCKED"),
    ),
  };
}
export type CampusSituation = ReturnType<typeof resolveContext>;
