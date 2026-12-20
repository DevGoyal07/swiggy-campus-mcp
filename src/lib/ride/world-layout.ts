import world from "../../../data/seed/ride-world.json";

/** ride-world.json units to RIDE scene units. Larger than TOUR, so streets feel full-size from a scooter. */
const SCALE = 0.2;
export const ROAD_WIDTH = 7;
/** How far the bike may stray from a road's centre line: the road plus a strip of verge. */
export const CORRIDOR = 6;
const SETBACK = { FOOD: 11.5, DINEOUT: 11.5, HOSTEL: 12.5, LOCKER: 7.5 } as const;

export interface Point {
  x: number;
  z: number;
}
export type SpotKind = keyof typeof SETBACK;
export interface RideSpot {
  id: string;
  kind: SpotKind;
  name: string;
  /** The point on the road that counts as arriving. */
  stop: Point;
  radius: number;
  /** Where it is drawn: set back from the road, facing it. */
  building: Point;
  facing: number;
}

const toRide = ([x, z]: number[]): Point => ({ x: x! * SCALE, z: z! * SCALE });

export const ROADS = world.roads.flatMap((r) => r.points.slice(1).map((end, i) => ({ id: `${r.id}-${i}`, from: toRide(r.points[i]!), to: toRide(end) })));
export const SPAWN = { ...toRide(world.world.spawn.schematicXY), heading: (world.world.spawn.heading_deg * Math.PI) / 180 };

export function nearestOnRoad(p: Point): Point & { distance: number } {
  let best = { x: p.x, z: p.z, distance: Infinity };
  for (const { from, to } of ROADS) {
    const [dx, dz] = [to.x - from.x, to.z - from.z];
    const t = Math.min(1, Math.max(0, ((p.x - from.x) * dx + (p.z - from.z) * dz) / (dx * dx + dz * dz)));
    const [x, z] = [from.x + t * dx, from.z + t * dz];
    const distance = Math.hypot(p.x - x, p.z - z);
    if (distance < best.distance) best = { x, z, distance };
  }
  return best;
}

/** Slides a position back to the edge of the road corridor if it has left it. */
export function keepOnRoad(p: Point): Point {
  const road = nearestOnRoad(p);
  if (road.distance <= CORRIDOR) return p;
  const k = CORRIDOR / road.distance;
  return { x: road.x + (p.x - road.x) * k, z: road.z + (p.z - road.z) * k };
}

function spot(id: string, kind: SpotKind, name: string, schematicXY: number[], approachRadius: number): RideSpot {
  const anchor = toRide(schematicXY);
  const stop = nearestOnRoad(anchor);
  // Keep the anchor's side of the road, but leave room for the road itself.
  const k = Math.max(stop.distance, SETBACK[kind]) / (stop.distance || 1);
  const building = { x: stop.x + (anchor.x - stop.x) * k, z: stop.z + (anchor.z - stop.z) * k };
  return { id, kind, name, stop: { x: stop.x, z: stop.z }, radius: approachRadius * SCALE, building, facing: Math.atan2(stop.x - building.x, stop.z - building.z) };
}

const title = (id: string) => id[0]!.toUpperCase() + id.slice(1);
export const SPOTS: readonly RideSpot[] = [
  ...world.venues.map((v) => spot(v.venueId, v.kind as "FOOD" | "DINEOUT", v.name.replace(/\s*\(.*?\)/, ""), v.schematicXY, v.approachRadius)),
  ...world.hostels.map((h) => spot(h.hostel_id, "HOSTEL", title(h.hostel_id), h.schematicXY, h.approachRadius)),
  ...world.lockers.map((l) => spot(l.locker_id, "LOCKER", "Gate locker", l.schematicXY, l.approachRadius)),
];

/** The spot being visited. The current one is kept a little longer, so its card does not flicker at the edge. */
export function approached(p: Point, currentId: string | null): RideSpot | null {
  let best: RideSpot | null = null;
  let bestDistance = Infinity;
  for (const s of SPOTS) {
    const distance = Math.hypot(p.x - s.stop.x, p.z - s.stop.z) - (s.id === currentId ? 2 : 0);
    if (distance <= s.radius && distance < bestDistance) [best, bestDistance] = [s, distance];
  }
  return best;
}

/** GET /api/ride/venues: where things are. What they offer is fetched from Swiggy on approach. */
export const rideVenues = () => ({
  worldLayout: { world: world.world, roads: world.roads, lockers: world.lockers },
  venues: [
    ...world.venues.map((v) => ({ venueId: v.venueId, kind: v.kind, ...("merchantId" in v ? { merchantId: v.merchantId } : {}), schematicXY: v.schematicXY, approachRadius: v.approachRadius })),
    ...world.hostels.map((h) => ({ venueId: h.venueId, kind: h.kind, schematicXY: h.schematicXY, approachRadius: h.approachRadius })),
  ],
});
