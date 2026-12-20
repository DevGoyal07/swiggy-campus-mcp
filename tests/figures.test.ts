import { describe, expect, it } from "vitest";
import world from "../data/seed/ride-world.json";
import { createFigure, FIGURES } from "../src/lib/scene/figures";
import { createLoop } from "../src/lib/scene/loop";
import type { Mesh } from "three";

const ROADS = world.roads.flatMap((r) => r.points.slice(1).map((to, i) => [r.points[i]!, to].map(([x, z]) => [x! * 0.05, z! * 0.05] as const)));
const fromLines = (lines: (readonly [number, number])[][], x: number, z: number) =>
  Math.min(...lines.map(([from, to]) => {
    const [dx, dz] = [to![0] - from![0], to![1] - from![1]];
    const t = Math.min(1, Math.max(0, ((x - from![0]) * dx + (z - from![1]) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - from![0] - t * dx, z - from![1] - t * dz);
  }));

describe("figures on the campus map", () => {
  it("keep left, and come back on the other side", () => {
    const loop = createLoop([[0, 0], [0, 10]], 1);
    expect(loop.length).toBeCloseTo(24);
    expect(loop.at(5)).toMatchObject({ x: 1, z: 5, heading: 0 });
    expect(loop.at(17).x).toBeCloseTo(-1);
    expect(loop.at(5 + loop.length).z).toBeCloseTo(5);
  });
  it.each(FIGURES.map((f) => [f.id, f] as const))("%s stays on the schematic roads", (_id, f) => {
    const loop = createLoop(f.road, f.side);
    for (let d = 0; d < loop.length; d += 0.25) expect(fromLines(ROADS, loop.at(d).x, loop.at(d).z)).toBeLessThan(1.06);
  });
  it.each(FIGURES.map((f) => [f.id, f] as const))("%s never touches a building, a pin or the delivery scooter", (_id, f) => {
    const scene = ([x, z]: number[]) => [x! * 0.05, z! * 0.05] as const;
    const pins = world.venues.map((v) => scene(v.schematicXY));
    // The delivery scooter rides from a food pin to the crossing, then down to the gate.
    const deliveries = [...world.venues.filter((v) => v.kind === "FOOD").map((v) => [scene(v.schematicXY), [0, 5] as const]), [[0, 5] as const, [0, 33.2] as const]];
    const loop = createLoop(f.road, f.side);
    for (let d = 0; d < loop.length; d += 0.1) {
      const { x, z, heading } = loop.at(d);
      for (const along of f.id === "student" ? [0] : [-1.1, 0, 1.1]) {
        const [px, pz] = [x + Math.sin(heading) * along, z + Math.cos(heading) * along];
        for (const h of world.hostels) {
          const [hx, hz] = scene(h.schematicXY);
          expect(Math.abs(px - hx) < 1.3 + 0.2 && Math.abs(pz - hz) < 0.9 + 0.2, h.venueId).toBe(false);
        }
        for (const [ax, az] of pins) expect(Math.hypot(px - ax, pz - az)).toBeGreaterThan(1.4);
        expect(fromLines(deliveries, px, pz)).toBeGreaterThan(0.7);
      }
    }
  });
  it("are four distinct, light shapes", () => {
    const triangles = FIGURES.map((f) => {
      let count = 0;
      createFigure(f).root.traverse((o) => void (count += ((o as Mesh).geometry?.getAttribute("position").count ?? 0) / 3));
      return count;
    });
    console.log("Triangles:", FIGURES.map((f, i) => `${f.id} ${triangles[i]}`).join(", "));
    expect(new Set(FIGURES.map((f) => f.id)).size).toBe(4);
    expect(Math.max(...triangles)).toBeLessThan(5_000);
  });
});