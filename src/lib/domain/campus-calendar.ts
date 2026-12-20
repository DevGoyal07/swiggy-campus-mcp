const DAY_MS = 86_400_000;

export interface SeedEvent {
  name: string;
  type: string;
  tag: string;
  note?: string;
  starts_at: { day_offset: number; time_ist: string; roll_if_past?: boolean };
}
export interface CalendarEntry {
  name: string;
  type: string;
  tag: string;
  day_offset: number;
}

/** Calendar date in Asia/Kolkata as YYYY-MM-DD, optionally offset by whole days. */
export function istDate(now: Date, dayOffset = 0): string {
  // India has no daylight saving, so adding 24-hour days is exact.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(now.getTime() + dayOffset * DAY_MS));
}

export function resolveEvent(event: SeedEvent, now: Date) {
  const at = (offset: number) => new Date(`${istDate(now, offset)}T${event.starts_at.time_ist}:00+05:30`);
  const { day_offset, roll_if_past } = event.starts_at;
  const first = at(day_offset);
  const offset = roll_if_past && first <= now ? day_offset + 1 : day_offset;
  return { name: event.name, type: event.type, tag: event.tag, date: istDate(now, offset), startsAt: at(offset).toISOString() };
}

/** Events still to come, soonest first. */
export const upcomingEvents = (events: readonly SeedEvent[], now: Date) =>
  events.map((e) => resolveEvent(e, now)).filter((e) => Date.parse(e.startsAt) > now.getTime()).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

export type CalendarSource = "CAMPUS" | "TIMETABLE";

/** The student's own dates once a timetable has been uploaded; until then, the campus calendar. */
export function calendarFor(student: { ingestedCalendar: { events: SeedEvent[] } | null }, campusEvents: readonly SeedEvent[], now: Date) {
  const source: CalendarSource = student.ingestedCalendar ? "TIMETABLE" : "CAMPUS";
  const events = upcomingEvents(student.ingestedCalendar?.events ?? campusEvents, now);
  return { source, events, nextTest: events.find((e) => e.type === "QUIZ" || e.type === "EXAM") ?? null };
}

export function resolveCalendar(entries: readonly CalendarEntry[], active: SeedEvent, now: Date) {
  const current = resolveEvent(active, now);
  return entries.map(({ name, type, tag, day_offset }) => ({
    name, type, tag,
    // Keep the active event's date in step if it rolled to tomorrow.
    date: name === active.name ? current.date : istDate(now, day_offset),
  }));
}
