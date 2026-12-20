import { dayLabel, timeIst } from "../../lib/client/format";
import { actions } from "../../lib/client/store";
import type { CampusView } from "../../lib/client/types";
import { Badge } from "../Badge";

/** What the concierge already knows about the student's day. */
export function ContextBanner({ campus: { context, student } }: { campus: CampusView }) {
  const { scenario, activeCalendarEvent: event, messRadar: radar, calendar } = context;
  const eatingOut = scenario === "DINEOUT_PLAN";
  const quiz = scenario === "QUIZ_NIGHT" && event !== null;
  const fromTimetable = quiz && calendar.source === "TIMETABLE";
  const after = fromTimetable ? calendar.events[calendar.events.findIndex((e) => e.startsAt === event.startsAt) + 1] : undefined;
  const [title, detail] =
    quiz
      ? [`${event.name} at ${timeIst(event.startsAt)}`, "Exam fuel: energy drinks, coffee and snacks come first."]
      : eatingOut
        ? ["Eating out with the gang", "Compare nearby Dineout restaurants, seat your friends and split the bill."]
        : [student.schedule?.classes?.[0]?.label ?? "Lab just finished", !radar ? "" : radar.weak ? `Mess radar: ${radar.messName} is weak today (${radar.lunch.slice(0, 3).join(", ")}). No main dish at lunch.` : `Mess radar: ${radar.messName} has ${radar.mainDish} for lunch.`];
  return (
    <div className="rounded-2xl bg-[#fff1e8] px-4 py-3">
      <p className="text-[16px] font-bold">{title}</p>
      <p className="mt-0.5 text-[14px] leading-snug text-ink-2">{detail}</p>
      {after && <p className="mt-1 text-[14px] leading-snug text-ink-2">Next: {after.name}, {dayLabel(after.date)}.</p>}
      {!eatingOut && <p className="mt-2">{fromTimetable ? <Badge tone="SIMULATED">FROM YOUR TIMETABLE</Badge> : <Badge tone="SEEDED">CAMPUS DATA</Badge>}</p>}
      {eatingOut && (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => actions.openDineout()} className="flex-1 rounded-xl bg-ink px-3 py-2.5 text-[15px] font-extrabold text-white">Plan a table for six</button>
          <button type="button" onClick={() => actions.setMode("RIDE")} className="rounded-xl bg-brand-deep px-4 py-2.5 text-[15px] font-extrabold text-white">Ride out</button>
        </div>
      )}
    </div>
  );
}
