import { actions, useCampus } from "../../lib/client/store";
import { CITY_RIDE, OPEN_GATES } from "../../lib/ride/city";

/** "Ride out of" a campus gate, into the real streets. Shown only when City Ride is switched on. */
export function RideOut() {
  const gate = useCampus((s) => (s.mode === "CITY" ? s.gate : null));
  if (!CITY_RIDE) return null;
  return (
    <div role="group" aria-label="Ride out of a gate" className="flex w-fit flex-wrap items-center rounded-full bg-white p-1 pl-3.5 text-[14px] shadow-card">
      <span className="mr-1.5 font-semibold text-ink-2">Ride out of</span>
      {OPEN_GATES.map((g) => (
        <button
          key={g.id} type="button" aria-pressed={gate === g.id} onClick={() => actions.rideOut(g.id)}
          className="rounded-full px-3 py-1.5 font-bold text-brand-deep transition-colors hover:bg-soft aria-pressed:bg-ink aria-pressed:text-white"
        >
          {g.name}
        </button>
      ))}
    </div>
  );
}
