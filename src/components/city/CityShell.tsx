import { Bike, Footprints, Navigation } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { actions, useCampus } from "../../lib/client/store";
import { CITY_BOUNDS, CITY_VENUES, GATES, type Travel } from "../../lib/ride/city";
import { useRideInput } from "../../lib/ride/ride-input";
import { Brand } from "../Brand";
import { MapBoundary } from "../map/CampusMap";
import { VenueDetails } from "../map/VenueDetails";
import { LatestCalls } from "../ride/LatestCalls";
import { ModeToggle } from "../ride/ModeToggle";
import { RideControls } from "../ride/RideControls";
import { cityHud, NEARBY } from "./city-hud";
import { RideOut } from "./RideOut";

const Loading = () => <p className="grid h-full place-items-center bg-brand-deep text-[32px] font-extrabold tracking-tight text-white">Opening the gate…</p>;
const CityWorld = dynamic(() => import("./CityWorld"), { ssr: false, loading: Loading });
const CHIP = "rounded-md bg-ink px-2 py-0.5 text-[13px] font-bold leading-5 text-white";
const WAYS: { id: Travel; label: string; Icon: typeof Bike }[] = [{ id: "DRIVE", label: "Drive", Icon: Bike }, { id: "WALK", label: "Walk", Icon: Footprints }];

/** Full-screen City Ride: real streets outside the campus gates. Separate from TOUR and RIDE, which do not need it. */
export function CityShell() {
  const live = useCampus((s) => s.status?.mode === "LIVE");
  const gate = useCampus((s) => s.gate);
  const ride = useCampus((s) => s.rides);
  const [travel, setTravel] = useState<Travel>("DRIVE");
  useRideInput(false);
  return (
    <section
      aria-label="City ride" className="relative min-h-0 flex-1 overflow-hidden bg-[#f1dcc3]"
      ref={(el) => {
        cityHud.region = el;
        return () => void (cityHud.region = null);
      }}
    >
      <div className="absolute inset-0"><MapBoundary><CityWorld key={ride} gate={gate} travel={travel} /></MapBoundary></div>
      {/* Dusk haze over the far streets. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(246,150,96,0.6)_0%,rgba(250,184,132,0.24)_15%,rgba(255,214,170,0)_34%),radial-gradient(120%_90%_at_50%_60%,rgba(0,0,0,0)_62%,rgba(96,42,16,0.26)_100%)]" />

      <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between gap-4 p-4 *:pointer-events-none [&_button]:pointer-events-auto">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col items-start gap-2.5">
            <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white py-2 pl-2.5 pr-2 shadow-card"><h1><Brand /></h1><ModeToggle /></div>
            <RideOut />
            <div className="flex flex-wrap items-center gap-2.5">
              <div role="group" aria-label="Travel by" className="flex rounded-full bg-white p-1 shadow-card">
                {WAYS.map(({ id, label, Icon }) => (
                  <button key={id} type="button" aria-pressed={travel === id} onClick={() => setTravel(id)} className="flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[14px] font-bold text-ink-2 transition-colors aria-pressed:bg-brand-deep aria-pressed:text-white">
                    <Icon size={17} aria-hidden />{label}
                  </button>
                ))}
              </div>
              <div className="pointer-events-auto"><RideControls /></div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap justify-end gap-2">
              <span className={CHIP}>REAL MAP • {live ? "LIVE" : "REPLAYED"} MCP DATA</span>
              <span className={CHIP}>CONCEPT PROTOTYPE</span>
            </div>
            <Nearby />
          </div>
        </header>
        <div className="grid items-end gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <LatestCalls />
          <div className="pointer-events-auto justify-self-center"><CityCard /></div>
          <div className="flex flex-col items-end gap-2">
            <Overview />
            <p className="rounded-md bg-white/90 px-2 py-0.5 text-[12px] font-medium text-ink-2">Map and pin positions © OpenStreetMap contributors, Protomaps. Trees and some building heights are illustrative.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Nearby() {
  return (
    <section aria-label="Nearest restaurants" className="w-[290px] rounded-2xl bg-white px-4 py-3 shadow-card max-lg:hidden">
      <h2 className="text-[15px] font-extrabold">Nearest restaurants</h2>
      <ul className="mt-1.5 text-[15px]">
        {Array.from({ length: NEARBY }, (_, i) => (
          <li
            key={i} className="flex items-center gap-2.5 py-1"
            ref={(el) => {
              cityHud.rows[i] = el;
              return () => void (cityHud.rows[i] = null);
            }}
          >
            <span aria-hidden className="grid size-6 shrink-0 place-items-center text-brand-deep"><Navigation size={17} className="-rotate-45 fill-current" /></span>
            <span className="min-w-0 flex-1 truncate font-semibold" />
            <span className="text-ink-2 tabular-nums" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Slides up on approach. The details come through Swiggy MCP at that moment. */
function CityCard() {
  const place = useCampus((s) => CITY_VENUES.find((v) => v.venueId === s.near));
  const venue = useCampus((s) => (place ? s.venues[place.venueId] : undefined));
  return (
    <div aria-live="polite" className="w-[420px] max-w-full">
      {place && (
        <section key={place.venueId} aria-label={`Near ${place.name}`} data-testid="city-card" className="animate-[slide-up_280ms_ease-out] rounded-card bg-white px-5 pb-5 pt-2.5 shadow-[0_8px_30px_rgba(2,6,12,0.28)]">
          <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#d4d5dd]" />
          {venue && venue !== "loading" ? (
            <>
              <VenueDetails venue={venue} />
              {venue.kind === "FOOD" && (
                <button type="button" onClick={() => actions.setMode("TOUR")} className="mt-4 w-full rounded-2xl bg-brand-deep px-5 py-3 text-[16px] font-extrabold text-white transition-colors hover:bg-[#e64a00]">Open WingCart</button>
              )}
            </>
          ) : (
            <p className="text-[15px] text-ink-2"><b className="block text-[18px] font-extrabold text-ink">{place.name}</b>{venue ? "Asking Swiggy…" : "Swiggy did not answer. Ride away and come back to try again."}</p>
          )}
        </section>
      )}
    </div>
  );
}

const { min, max } = CITY_BOUNDS;
function Overview() {
  const [w, h] = [max.x - min.x, max.y - min.y];
  return (
    <figure className="w-[230px] rounded-2xl bg-white p-3 shadow-card max-lg:hidden">
      <svg viewBox={`${min.x} ${-max.y} ${w} ${h}`} role="img" aria-label="Overview of the streets you can ride, with gates, restaurants and your position" className="block w-full rounded-xl bg-[#f1dcc3]">
        {/* Drawn ahead of time by scripts/build-city.mjs. */}
        <image href="/city/overview.svg" x={min.x} y={-max.y} width={w} height={h} />
        {GATES.map((g) => <rect key={g.id} x={g.x - 130} y={-g.y - 130} width={260} height={260} rx={60} fill="#02060c" stroke="#fff" strokeWidth={50} />)}
        {CITY_VENUES.map((v) => <circle key={v.venueId} cx={v.x} cy={-v.y} r={125} fill={v.kind === "FOOD" ? "#ff5200" : "#0c8a5a"} stroke="#fff" strokeWidth={50} />)}
        <g
          ref={(el) => {
            cityHud.me = el;
            return () => void (cityHud.me = null);
          }}
        >
          <path d="M0 -330 L230 260 L0 130 L-230 260 Z" fill="#5b2bc4" stroke="#fff" strokeWidth={60} />
        </g>
      </svg>
      <figcaption className="mt-2 flex justify-between text-[13px] font-semibold text-ink-2">
        {[["#ff5200", "Food"], ["#0c8a5a", "Dineout"], ["#02060c", "Gate"]].map(([color, name]) => <span key={name} className="flex items-center gap-1"><span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />{name}</span>)}
      </figcaption>
    </figure>
  );
}
