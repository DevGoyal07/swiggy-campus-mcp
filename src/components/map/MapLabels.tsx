import world from "../../../data/seed/ride-world.json";
import { rupees } from "../../lib/client/format";
import { selectPool, useCampus } from "../../lib/client/store";

/**
 * Labels are ordinary page elements; LabelAnchor moves them from inside the 3D scene.
 * At most four, to keep the map smooth. No 3D imports here: this file is in the first page load.
 */
export const labelElements = new Map<string, HTMLElement>();
const register = (id: string) => (el: HTMLElement | null) => {
  if (el) labelElements.set(id, el);
  return () => void labelElements.delete(id);
};
export const LOCKER_LABEL = "gate-locker";
const LABEL = "absolute left-0 top-0 rounded-lg px-2.5 py-1 text-[15px] font-bold whitespace-nowrap shadow-card";

export function MapLabels() {
  const pools = useCampus((s) => s.pools);
  const hostels = useCampus((s) => s.campus?.context.hostels);
  const arrived = useCampus((s) => selectPool(s)?.status === "AT_LOCKER");
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {world.hostels.map(({ hostel_id: id }) => {
        const pool = activePool(pools, id);
        return (
          <p key={id} data-map-label ref={register(id)} data-testid={`hostel-${id}`} style={{ visibility: "hidden" }} className={`${LABEL} ${pool ? "bg-brand-deep text-white" : "bg-white text-ink-2"}`}>
            {hostels?.find((h) => h.id === id)?.name ?? id}{pool ? ` ${pool.paidCount} in, ${rupees(pool.projectedFeePaise)} each` : ""}
          </p>
        );
      })}
      <p data-map-label ref={register(LOCKER_LABEL)} style={{ visibility: "hidden" }} className={`${LABEL} ${arrived ? "bg-[#0c7a50] text-white" : "bg-white text-ink-2"}`}>{arrived ? "Ready to collect" : "Gate locker"}</p>
    </div>
  );
}

/** The pool a hostel's ring and label describe. */
export const activePool = <T extends { hostelId: string; status: string; paidCount: number }>(pools: T[], hostelId: string): T | undefined =>
  pools.find((p) => p.hostelId === hostelId && p.status !== "AT_LOCKER" && p.paidCount > 0);
