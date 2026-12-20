import { actions, useCampus } from "../../lib/client/store";

/** TOUR is the default; nothing in the ordering journey needs RIDE. */
export function ModeToggle() {
  const mode = useCampus((s) => s.mode);
  return (
    <div role="group" aria-label="Map mode" className="flex w-fit rounded-full bg-white p-1 shadow-card">
      {(["TOUR", "RIDE"] as const).map((id) => (
        <button
          key={id} type="button" aria-pressed={mode === id} onClick={() => actions.setMode(id)}
          className="rounded-full px-4 py-1.5 text-[14px] font-bold text-ink-2 transition-colors aria-pressed:bg-brand-deep aria-pressed:text-white"
        >
          {id === "TOUR" ? "Tour" : "Ride"}
        </button>
      ))}
    </div>
  );
}
