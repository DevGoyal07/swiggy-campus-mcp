export type Spot = readonly [x: number, z: number];
export interface Pose {
  x: number;
  z: number;
  /** Turn around the upright axis; 0 faces +z. */
  heading: number;
}

/** A there-and-back walk along a road, always keeping `side` to the left of the centre line, as traffic does in India. */
export function createLoop(road: readonly Spot[], side: number): { length: number; at(distance: number): Pose } {
  const keepLeft = (points: readonly Spot[]): Spot[] =>
    points.map(([x, z], i) => {
      const [before, after] = [points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!];
      const [dx, dz] = [after[0] - before[0], after[1] - before[1]];
      const k = side / Math.hypot(dx, dz);
      return [x + dz * k, z - dx * k];
    });
  const corners = [...keepLeft(road), ...keepLeft([...road].reverse())];
  const legs = corners.map((from, i) => {
    const to = corners[(i + 1) % corners.length]!;
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const length = legs.reduce((sum, leg) => sum + leg.length, 0);
  return {
    length,
    at(distance) {
      let left = ((distance % length) + length) % length;
      const leg = legs.find((l) => left < l.length || ((left -= l.length), false)) ?? legs[0]!;
      const t = Math.min(1, left / leg.length);
      const [dx, dz] = [leg.to[0] - leg.from[0], leg.to[1] - leg.from[1]];
      return { x: leg.from[0] + dx * t, z: leg.from[1] + dz * t, heading: Math.atan2(dx, dz) };
    },
  };
}
