import city from "../../../data/seed/city-ride.json";
import type { RideInput } from "./ride-input";

/** City Ride is extra: without this flag nothing of it is shown or loaded. */
export const CITY_RIDE = process.env.NEXT_PUBLIC_CITY_RIDE === "on";

/** Metres east and north of city.origin. */
export interface Spot {
  x: number;
  y: number;
}
export interface Rider extends Spot {
  /** Compass radians: 0 is north, a quarter turn is east. */
  heading: number;
  speed: number;
}
export type Travel = "DRIVE" | "WALK";
export type GateId = "main" | "velachery" | "taramani";

const [LNG0, LAT0] = city.origin as [number, number];
const PER_LAT = 110_574;
const PER_LNG = 111_320 * Math.cos((LAT0 * Math.PI) / 180);
export const toSpot = ({ lng, lat }: { lng: number; lat: number }): Spot => ({ x: (lng - LNG0) * PER_LNG, y: (lat - LAT0) * PER_LAT });
export const toLngLat = ({ x, y }: Spot): [number, number] => [LNG0 + x / PER_LNG, LAT0 + y / PER_LAT];

const min = toSpot({ lng: city.bounds.west, lat: city.bounds.south });
const max = toSpot({ lng: city.bounds.east, lat: city.bounds.north });
export const CITY_BOUNDS = { min, max };
export const GATES = city.gates.map((g) => ({ ...g, id: g.id as GateId, ...toSpot(g) }));
/** Gates a rider may leave by. The others are drawn on the map, but no recorded restaurant is within a short ride of them. */
export const OPEN_GATES = GATES.filter((g) => g.id === "main");
export const CITY_VENUES = city.venues.map((v) => ({ ...v, kind: v.kind as "FOOD" | "DINEOUT", ...toSpot(v) }));
export type CityVenue = (typeof CITY_VENUES)[number];

type Segment = { ax: number; ay: number; bx: number; by: number; half: number };
export interface OnRoad extends Spot {
  distance: number;
  half: number;
  /** Compass radians along the road, in either direction. */
  along: number;
}
const CELL = 80;

/** Real streets, looked up through a grid so it stays instant with thousands of them. */
export class Streets {
  private readonly cells = new Map<string, Segment[]>();

  /** Each line is [half width, x0, y0, x1, y1, ...], as written by scripts/build-city.mjs. */
  constructor(readonly lines: number[][]) {
    for (const [half, ...p] of lines) {
      for (let i = 0; i + 3 < p.length; i += 2) {
        const s = { ax: p[i]!, ay: p[i + 1]!, bx: p[i + 2]!, by: p[i + 3]!, half: half! };
        for (let cx = Math.floor(Math.min(s.ax, s.bx) / CELL); cx <= Math.floor(Math.max(s.ax, s.bx) / CELL); cx++) {
          for (let cy = Math.floor(Math.min(s.ay, s.by) / CELL); cy <= Math.floor(Math.max(s.ay, s.by) / CELL); cy++) {
            const key = `${cx},${cy}`;
            const cell = this.cells.get(key);
            if (cell) cell.push(s);
            else this.cells.set(key, [s]);
          }
        }
      }
    }
  }

  /**
   * The street whose edge is closest, looking further out until one is found.
   * Given a heading, streets running that way are preferred, so a rider keeps to their road at forks and crossings.
   */
  nearest(p: Spot, heading?: number, widest = false): OnRoad | null {
    const [cx, cy] = [Math.floor(p.x / CELL), Math.floor(p.y / CELL)];
    for (let reach = 1; reach <= 8; reach++) {
      let best: OnRoad | null = null;
      let bestScore = Infinity;
      for (let x = cx - reach; x <= cx + reach; x++) {
        for (let y = cy - reach; y <= cy + reach; y++) {
          for (const s of this.cells.get(`${x},${y}`) ?? []) {
            if (widest && s.half < 6) continue;
            const [dx, dy] = [s.bx - s.ax, s.by - s.ay];
            const t = Math.min(1, Math.max(0, ((p.x - s.ax) * dx + (p.y - s.ay) * dy) / (dx * dx + dy * dy || 1)));
            const at = { x: s.ax + dx * t, y: s.ay + dy * t };
            const distance = Math.hypot(p.x - at.x, p.y - at.y);
            const along = Math.atan2(dx, dy);
            const score = Math.max(heading === undefined ? -Infinity : 0, distance - s.half) + (heading === undefined ? 0 : Math.abs(Math.sin(along - heading)) * 40);
            if (score < bestScore) [best, bestScore] = [{ ...at, distance, half: s.half, along }, score];
          }
        }
      }
      if (best) return best;
    }
    return null;
  }
}

/** Faster than real life, so a street takes seconds rather than minutes. Metres a second. */
const SPEED = { DRIVE: { top: 38, boost: 64, back: 10, gain: 30 }, WALK: { top: 11, boost: 18, back: 5, gain: 40 } } as const;
const STEP = 1 / 60;
const MAX_CATCH_UP = 0.25;
const toward = (value: number, goal: number, by: number) => (value < goal ? Math.min(goal, value + by) : Math.max(goal, value - by));
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A street runs both ways; this is the way closest to the heading. */
const sameWay = (along: number, heading: number) => (Math.abs(turnTo(heading, along)) > Math.PI / 2 ? along + Math.PI : along);

/** Moves the rider. A scooter is held to the streets and eased along their bends; someone on foot may cut through. */
export function stepRider(r: Rider, input: RideInput, travel: Travel, streets: Streets, seconds: number): void {
  const speed = SPEED[travel];
  for (let left = Math.min(seconds, MAX_CATCH_UP); left > 1e-6; left -= STEP) {
    const dt = Math.min(STEP, left);
    const goal = input.throttle > 0 ? input.throttle * (input.boost ? speed.boost : speed.top) : input.throttle * speed.back;
    const braking = input.throttle !== 0 && Math.sign(input.throttle) !== Math.sign(r.speed);
    r.speed = toward(r.speed, goal, speed.gain * (braking ? 2.4 : input.throttle ? 1 : 0.8) * dt);
    const grip = travel === "WALK" ? 1 : Math.min(1, Math.abs(r.speed) / 8) / (1 + Math.abs(r.speed) / 90);
    r.heading += input.steer * (travel === "WALK" ? 1 : Math.sign(r.speed)) * 2.2 * grip * dt;
    r.x = clamp(r.x + Math.sin(r.heading) * r.speed * dt, min.x, max.x);
    r.y = clamp(r.y + Math.cos(r.heading) * r.speed * dt, min.y, max.y);
    if (travel === "WALK") continue;

    const road = streets.nearest(r);
    if (!road) continue;
    if (road.distance > road.half) {
      const k = road.half / road.distance;
      [r.x, r.y] = [road.x + (r.x - road.x) * k, road.y + (r.y - road.y) * k];
    }
    if (!input.steer && r.speed > 2) {
      const lane = streets.nearest(r, r.heading) ?? road;
      const bend = turnTo(r.heading, sameWay(lane.along, r.heading));
      if (lane.distance < lane.half + 2 && Math.abs(bend) < 1.1) r.heading += bend * (1 - Math.exp(-3.5 * dt)); // Not at crossings, where the rider chooses.
    }
  }
}

/** Puts the rider just outside a gate, on the nearest main street. */
export function leaveBy(gateId: GateId, streets: Streets): Rider {
  const gate = GATES.find((g) => g.id === gateId)!;
  const wanted = (gate.bearing * Math.PI) / 180;
  const main = streets.nearest(gate, undefined, true);
  const road = main && main.distance < 150 ? main : streets.nearest(gate);
  return { x: road?.x ?? gate.x, y: road?.y ?? gate.y, heading: road ? sameWay(road.along, wanted) : wanted, speed: 0 };
}

export const APPROACH = 48;
/** The restaurant being visited. The current one is kept a little longer, so its card does not flicker at the edge. */
export function cityVenueNear(p: Spot, currentId: string | null): CityVenue | null {
  const [best] = CITY_VENUES.map((v) => ({ v, d: Math.hypot(v.x - p.x, v.y - p.y) - (v.venueId === currentId ? 12 : 0) })).sort((a, b) => a.d - b.d);
  return best && best.d <= APPROACH ? best.v : null;
}
