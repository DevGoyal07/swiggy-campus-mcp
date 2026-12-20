import { Bike, MapPin } from "lucide-react";
import dynamic from "next/dynamic";
import { useCampus } from "../../lib/client/store";
import { useRideInput } from "../../lib/ride/ride-input";
import { ROADS, SPOTS, type SpotKind } from "../../lib/ride/world-layout";
import { Badge } from "../Badge";
import { Brand } from "../Brand";
import { MapBoundary } from "../map/CampusMap";
import { RideOut } from "../city/RideOut";
import { hud, MAX_LABELS } from "./hud";
import { LatestCalls } from "./LatestCalls";
import { ModeToggle } from "./ModeToggle";
import { RideControls } from "./RideControls";
import { VenueProximityCard } from "./VenueProximityCard";

const Loading = () => (
  <div className="grid h-full place-items-center bg-brand-deep text-center text-white">
    <div>
      <Bike size={64} strokeWidth={1.8} aria-hidden className="mx-auto" />
      <p className="mt-3 text-[32px] font-extrabold tracking-tight">Getting your scooter…</p>
      <div aria-hidden className="mx-auto mt-5 h-1.5 w-56 overflow-hidden rounded-full bg-white/30"><div className="h-full w-2/5 animate-[rider-across_900ms_ease-in-out_infinite] rounded-full bg-white" /></div>
    </div>
  </div>
);
const RideWorld = dynamic(() => import("./RideWorld"), { ssr: false, loading: Loading });
const CHIP = "rounded-md bg-ink px-2 py-0.5 text-[13px] font-bold leading-5 text-white";

/** Full-screen RIDE mode: the 3D world with everything else floating on top. */
export function RideShell() {
  const live = useCampus((s) => s.status?.mode === "LIVE");
  useRideInput(useCampus((s) => s.dineoutOpen));
  return (
    <section
      aria-label="Campus ride" className="relative min-h-0 flex-1 overflow-hidden bg-[#eaa27c]"
      ref={(el) => {
        hud.region = el;
        return () => void (hud.region = null);
      }}
    >
      <div className="absolute inset-0 animate-[fade-in_450ms_ease-out]"><MapBoundary><RideWorld /></MapBoundary></div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: MAX_LABELS }, (_, i) => (
          <p
            key={i} data-ride-label style={{ visibility: "hidden" }}
            ref={(el) => {
              hud.labels[i] = el;
              return () => void (hud.labels[i] = null);
            }}
            className="absolute left-0 top-0 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[16px] font-bold text-ink shadow-card data-[tone=pool]:bg-brand-deep data-[tone=pool]:text-white data-[tone=ready]:bg-[#0c7a50] data-[tone=ready]:text-white"
          />
        ))}
      </div>

      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between gap-4 p-4 *:pointer-events-none [&_button]:pointer-events-auto">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white py-2 pl-2.5 pr-2 shadow-card">
              <h1><Brand /></h1>
              <p className="flex items-center gap-1.5 text-[15px] font-semibold text-ink-2"><MapPin size={18} className="text-brand-deep" aria-hidden /> Taramani IIT Gate Rd</p>
              <ModeToggle />
            </div>
            <RideOut />
            <RideControlsHint />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className={CHIP}>SCHEMATIC MAP • {live ? "LIVE" : "REPLAYED"} MCP DATA</span>
            <Badge tone="SIMULATED">SIMULATED POOLS AND LOCKERS</Badge>
            <span className={CHIP}>CONCEPT PROTOTYPE</span>
          </div>
        </header>
        <div className="grid items-end gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <LatestCalls />
          <div className="pointer-events-auto justify-self-center"><VenueProximityCard /></div>
          <Minimap />
        </div>
      </div>
    </section>
  );
}

const RideControlsHint = () => <div className="pointer-events-auto w-fit pointer-coarse:fixed pointer-coarse:inset-x-4 pointer-coarse:bottom-4 pointer-coarse:z-10 pointer-coarse:w-auto"><RideControls /></div>;

const DOTS: Record<SpotKind, { color: string; label: string }> = {
  FOOD: { color: "#ff5200", label: "Food" }, DINEOUT: { color: "#0c8a5a", label: "Dineout" }, HOSTEL: { color: "#3d4152", label: "Hostel" }, LOCKER: { color: "#5b2bc4", label: "Locker" },
};

function Minimap() {
  return (
    <figure className="w-[290px] justify-self-end rounded-2xl bg-white p-3 shadow-card max-lg:hidden">
      <svg viewBox="-125 -118 280 268" role="img" aria-label="Map of the ride world, showing your position" className="block w-full rounded-xl bg-[#eef3e8]">
        {ROADS.map((r) => <line key={r.id} x1={r.from.x} y1={r.from.z} x2={r.to.x} y2={r.to.z} stroke="#b4bac6" strokeWidth={9} strokeLinecap="round" />)}
        {SPOTS.map((s) => <circle key={s.id} cx={s.building.x} cy={s.building.z} r={6.5} fill={DOTS[s.kind].color} stroke="#fff" strokeWidth={2} />)}
        <g
          ref={(el) => {
            hud.bike = el;
            return () => void (hud.bike = null);
          }}
        >
          <path d="M0 -13 L9 10 L0 5 L-9 10 Z" fill="#02060c" stroke="#fff" strokeWidth={2} />
        </g>
      </svg>
      <figcaption className="mt-2 flex flex-wrap justify-between gap-x-2 text-[13px] font-semibold text-ink-2">
        {Object.values(DOTS).map(({ color, label }) => <span key={label} className="flex items-center gap-1"><span aria-hidden className="size-2.5 rounded-full" style={{ background: color }} />{label}</span>)}
      </figcaption>
    </figure>
  );
}
