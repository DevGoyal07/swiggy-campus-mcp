import { CalendarPlus, Check } from "lucide-react";
import { dayLabel, timeIst } from "../../lib/client/format";
import { actions, ingestLines, useCampus } from "../../lib/client/store";
import { Badge } from "../Badge";

/** SIMULATED: shows how a timetable would be read. It uses a sample from the seed and opens no file. */
export function TimetableUpload() {
  const ingest = useCampus((s) => s.ingest);
  const busy = useCampus((s) => s.busy);
  const done = ingest !== null && ingest.shown >= ingestLines(ingest.result);
  const lines = ingest
    ? [
        ["Reading", ingest.result.fileName],
        ["Mess menu", `${ingest.result.messName}, ${ingest.result.messDays} days`],
        ...ingest.result.dates.map((d) => [d.name, `${dayLabel(d.date)}, ${timeIst(d.startsAt)}`]),
      ].slice(0, ingest.shown)
    : [];
  return (
    <section aria-label="Timetable" className="rounded-2xl border border-edge px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button" disabled={busy !== null} onClick={() => void actions.uploadTimetable()}
          className="flex items-center gap-2 rounded-xl border-2 border-ink px-3 py-1.5 text-[14px] font-bold transition-colors enabled:hover:bg-soft disabled:border-[#d4d5dd] disabled:text-ink-3"
        >
          <CalendarPlus size={17} aria-hidden />{busy === "timetable" ? "Reading…" : done ? "Upload again" : "Upload your timetable"}
        </button>
        <Badge tone="SIMULATED" />
      </div>
      {lines.length > 0 && (
        <ul aria-label="Found in the timetable" className="mt-2.5 flex flex-col gap-1 text-[14px]">
          {lines.map(([what, detail]) => (
            <li key={what} className="flex animate-[fade-in_200ms_ease-out] items-baseline justify-between gap-3"><b>{what}</b><span className="text-right text-ink-2">{detail}</span></li>
          ))}
        </ul>
      )}
      {done && <p role="status" className="mt-2.5 flex items-start gap-1.5 text-[14px] font-bold text-[#0c7a50]"><Check size={17} className="mt-0.5 shrink-0" aria-hidden />{ingest.result.message}</p>}
      <p className="mt-2 text-[13px] text-ink-3">Uses a sample timetable. No file on your computer is read.</p>
    </section>
  );
}
