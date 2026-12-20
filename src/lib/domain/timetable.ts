import { eq } from "drizzle-orm";
import campusSeed from "../../../data/seed/campus-context.json";
import type { Db } from "../db/index";
import { campusContext, students } from "../db/schema";
import { upcomingEvents, type SeedEvent } from "./campus-calendar";
import { zoneOf } from "./context-resolver";
import { DomainError } from "./errors";
import { todaysMesses } from "./mess-menu";

export interface IngestedCalendar {
  fileName: string;
  ingestedAt: string;
  events: SeedEvent[];
}

const count = (n: number, what: string) => (n ? [`${n} ${what}${n === 1 ? "" : "s"}`] : []);

/** SIMULATED: "reads" the sample timetable from the seed and saves its dates for this student. No file is opened. */
export function ingestTimetable(db: Db, studentId: string, now = new Date()) {
  const student = db.select().from(students).where(eq(students.id, studentId)).get();
  const campus = db.select().from(campusContext).where(eq(campusContext.id, campusSeed.id)).get();
  if (!student || !campus) throw new DomainError("NOT_SEEDED", "Campus data is missing.", 500);
  const { file_name: fileName, events } = campusSeed.sample_timetable;
  db.update(students).set({ ingestedCalendar: { fileName, ingestedAt: now.toISOString(), events } }).where(eq(students.id, studentId)).run();

  const mess = todaysMesses(campus.messMenu, zoneOf(student.hostelId))[0]!;
  const days = campus.messMenu.messes.find((m) => m.id === mess.id)!.days.length;
  const of = (type: string) => events.filter((e) => e.type === type).length;
  const found = [...count(of("QUIZ"), "quiz date"), ...count(of("EXAM"), "exam date")].join(", ");
  return {
    simulated: true as const, fileName, messName: mess.name, messDays: days, dates: upcomingEvents(events, now),
    message: `Ingested ${found} and ${days >= 7 ? "this week's" : "today's"} mess menu.`,
  };
}
export type IngestResult = ReturnType<typeof ingestTimetable>;
