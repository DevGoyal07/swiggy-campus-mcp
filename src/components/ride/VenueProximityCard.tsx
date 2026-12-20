import type { ReactNode } from "react";
import { rupees } from "../../lib/client/format";
import { actions, selectPool, useCampus } from "../../lib/client/store";
import { SPOTS, type RideSpot } from "../../lib/ride/world-layout";
import { Badge } from "../Badge";
import { activePool } from "../map/MapLabels";
import { VenueDetails } from "../map/VenueDetails";

/** Slides up when the rider reaches a place. Restaurants are filled in through Swiggy MCP at that moment. */
export function VenueProximityCard() {
  const near = useCampus((s) => s.near);
  const spot = SPOTS.find((s) => s.id === near);
  return (
    <div aria-live="polite" className="w-[420px] max-w-full">
      {spot && (
        <section key={spot.id} aria-label={`Near ${spot.name}`} data-testid="proximity-card" className="animate-[slide-up_280ms_ease-out] rounded-card bg-white px-5 pb-5 pt-2.5 shadow-[0_8px_30px_rgba(2,6,12,0.28)]">
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d4d5dd]" />
          {spot.kind === "HOSTEL" ? <Hostel spot={spot} /> : spot.kind === "LOCKER" ? <Locker spot={spot} /> : <Restaurant spot={spot} />}
        </section>
      )}
    </div>
  );
}

const Action = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="mt-4 w-full rounded-2xl bg-brand-deep px-5 py-3 text-[16px] font-extrabold text-white transition-colors hover:bg-[#e64a00]">{children}</button>
);

function Restaurant({ spot }: { spot: RideSpot }) {
  const venue = useCampus((s) => s.venues[spot.id]);
  if (!venue || venue === "loading") {
    return <p className="text-[15px] text-ink-2"><b className="block text-[18px] font-extrabold text-ink">{spot.name}</b>{venue ? "Asking Swiggy…" : "Swiggy did not answer. Ride away and come back to try again."}</p>;
  }
  return (
    <>
      <VenueDetails venue={venue} />
      {venue.kind === "DINEOUT"
        ? <Action onClick={() => actions.openDineout(spot.id)}>Pick a table and split</Action>
        : <Action onClick={() => actions.setMode("TOUR")}>Open WingCart</Action>}
    </>
  );
}

function Hostel({ spot }: { spot: RideSpot }) {
  const pool = useCampus((s) => activePool(s.pools, spot.id));
  return (
    <>
      <p className="text-[18px] font-extrabold leading-tight">{spot.name} hostel</p>
      <p className="mt-1 text-[15px] text-ink-2">
        {pool ? <><b className="text-ink">{pool.merchantName}</b>: {pool.paidCount} paid in, {rupees(pool.projectedFeePaise)} delivery each right now.</> : "Nobody has paid into a pool here yet."}
      </p>
      {pool && <p className="mt-2.5"><Badge tone="SIMULATED">SIMULATED POOL</Badge></p>}
      <Action onClick={() => actions.setMode("TOUR")}>Open WingCart</Action>
    </>
  );
}

function Locker({ spot }: { spot: RideSpot }) {
  const pool = useCampus(selectPool);
  const name = useCampus((s) => s.campus?.context.lockers.find((l) => l.id === spot.id)?.name);
  const pin = spot.id === "locker_main_gate" && pool?.status === "AT_LOCKER" ? pool.lockerPin : null;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[18px] font-extrabold leading-tight">{name ?? spot.name}</p>
        <Badge tone="SIMULATED">SIMULATED LOCKER</Badge>
      </div>
      {pin ? (
        <p className="mt-2 text-[15px] text-ink-2">Your {pool?.merchantName} order is here. PIN <b className="ml-1 text-[28px] font-extrabold tracking-[0.1em] text-ink">{pin}</b></p>
      ) : (
        <p className="mt-1 text-[15px] text-ink-2">Pooled orders wait here. You get a PIN when yours arrives.</p>
      )}
    </>
  );
}
