import dynamic from "next/dynamic";
import { Component, type ReactNode } from "react";
import world from "../../../data/seed/ride-world.json";
import { actions, useCampus, type CameraPreset } from "../../lib/client/store";
import { Badge } from "../Badge";
import { RideOut } from "../city/RideOut";
import { ModeToggle } from "../ride/ModeToggle";
import { MapLabels } from "./MapLabels";
import { VenueDetails } from "./VenueDetails";

const CampusScene3D = dynamic(() => import("./CampusScene3D"), { ssr: false, loading: () => <Message>Loading the campus map…</Message> });

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: "overview", label: "Campus overview" },
  { id: "jamuna", label: "Jamuna hostel" },
  { id: "locker", label: "Main gate locker" },
  { id: "strip", label: "Dineout strip" },
];
const restaurants = (kind: string) => world.venues.filter((v) => v.kind === kind).map((v) => ({ id: v.venueId, name: v.name.replace(/\s*\(.*?\)/, "") }));

const Message = ({ children }: { children: ReactNode }) => <p className="grid h-full place-items-center p-6 text-center text-[15px] text-ink-2">{children}</p>;

/** Without WebGL, the rest of the workspace must keep working. */
export class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override render() {
    return this.state.failed ? <Message>The 3D map cannot run in this browser. Everything else still works.</Message> : this.props.children;
  }
}

const PILL = "rounded-full px-3.5 py-1.5 text-[14px] font-semibold transition-colors";

export function CampusMap() {
  const camera = useCampus((s) => s.camera);
  const live = useCampus((s) => s.status?.mode === "LIVE");
  const activeVenueId = useCampus((s) => s.activeVenueId);
  return (
    <section aria-label="Campus map" className="relative h-[460px] min-h-0 overflow-hidden rounded-card bg-[#f3ead9] shadow-card xl:h-auto">
      <div className="absolute inset-0">
        <MapBoundary><CampusScene3D /></MapBoundary>
      </div>
      <MapLabels />
      {/* In one flowing row, so the buttons can never cover the label that says what is real. */}
      <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex flex-wrap items-start justify-between gap-2 *:pointer-events-auto">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 min-[1700px]:flex-col min-[1700px]:items-start">
          <span className="rounded-md bg-ink px-2 py-0.5 text-[13px] font-bold leading-5 whitespace-nowrap text-white">SCHEMATIC MAP • {live ? "LIVE" : "REPLAYED"} MCP DATA</span>
          <Badge tone="SIMULATED">SIMULATED PEOPLE</Badge>
          <ModeToggle />
        </div>
        <div role="group" aria-label="Camera" className="flex rounded-full bg-white p-1 shadow-card">
          {PRESETS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={camera === id} onClick={() => actions.setCamera(id)} className={`${PILL} whitespace-nowrap text-ink-2 aria-pressed:bg-ink aria-pressed:text-white`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="absolute inset-x-4 bottom-4 flex flex-col items-start gap-2">
        {activeVenueId && <VenueCard venueId={activeVenueId} />}
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Restaurants on the map" className="flex flex-wrap gap-2">
          {restaurants(camera === "strip" ? "DINEOUT" : "FOOD").map(({ id, name }) => (
            <button
              key={id} type="button" aria-pressed={activeVenueId === id} onClick={() => void actions.showVenue(activeVenueId === id ? null : id)}
              className={`${PILL} bg-white text-ink shadow-card aria-pressed:bg-brand-deep aria-pressed:font-bold aria-pressed:text-white`}
            >
              {name}
            </button>
          ))}
        </div>
        <RideOut />
        </div>
      </div>
    </section>
  );
}

function VenueCard({ venueId }: { venueId: string }) {
  const venue = useCampus((s) => s.venues[venueId]);
  if (!venue) return null;
  if (venue === "loading") return <p className="rounded-2xl bg-white px-4 py-3 text-[15px] shadow-card">Asking Swiggy…</p>;
  return (
    <div data-testid="venue-card" className="w-[340px] max-w-full rounded-2xl bg-white p-4 shadow-card">
      <VenueDetails venue={venue} />
    </div>
  );
}
