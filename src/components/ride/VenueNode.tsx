import type { BufferGeometry } from "three";
import type { RideSpot } from "../../lib/ride/world-layout";
import { ball, box, cone, paint, rounded, shadeBase, sign, softSpot, tube, type Part, type V3 } from "../../lib/scene/geometry";

export const VENUE_COLOR = { FOOD: "#ff5200", DINEOUT: "#0c8a5a" } as const;

/** A glowing circle on the road that shows where to ride. */
export function ApproachZone({ spot, color, active = false }: { spot: RideSpot; color: string; active?: boolean }) {
  return (
    <group position={[spot.stop.x, 0.11, spot.stop.z]} rotation-x={-Math.PI / 2}>
      <mesh><ringGeometry args={[spot.radius - 0.28, spot.radius, 72]} /><meshBasicMaterial color={color} transparent opacity={active ? 1 : 0.75} depthWrite={false} /></mesh>
      <mesh scale={spot.radius * 2}><planeGeometry /><meshBasicMaterial map={softSpot()} color={color} transparent opacity={active ? 0.5 : 0.22} depthWrite={false} /></mesh>
    </group>
  );
}

const STRIPES = 8;
function shop(kind: keyof typeof VENUE_COLOR): BufferGeometry {
  const color = VENUE_COLOR[kind];
  const awning = Array.from({ length: STRIPES }, (_, i): Part => ({
    shape: rounded(8 / STRIPES, 0.14, 1.9, 0.06, 1), color: i % 2 ? "#d9cbb9" : color, at: [-4 + (i + 0.5) * (8 / STRIPES), 3.12, 3.25], turn: [0.36, 0, 0],
  }));
  const plants = [-3.3, 3.3].flatMap((x): Part[] => [
    { shape: tube(0.34, 0.6, 12, 0.42), color: "#8a5a3c", at: [x, 0.3, 3.1] }, { shape: ball(0.55, 12), color: "#5f8f4a", at: [x, 0.95, 3.1], size: [1, 1.15, 1] },
  ]);
  const table = (x: number): Part[] => [
    { shape: tube(0.05, 2.4, 8), color: "#5a4636", at: [x, 1.2, 1.2] }, { shape: cone(1.35, 0.6, 10), color, at: [x, 2.5, 1.2] },
    { shape: tube(0.65, 0.08, 18), color: "#d9cbb9", at: [x, 0.85, 1.2] }, ...[-0.95, 0.95].map((dz): Part => ({ shape: rounded(0.42, 0.5, 0.42, 0.08, 1), color: "#5a4636", at: [x, 0.28, 1.2 + dz] })),
  ];
  return shadeBase(paint([
    { shape: rounded(7.8, 4.9, 5.2, 0.22, 2), color: "#ffe9d2", at: [0, 2.45, 0] },
    { shape: rounded(8.2, 0.45, 5.6, 0.12, 1), color: "#a97f60", at: [0, 0.22, 0] },
    { shape: rounded(8.3, 0.5, 5.7, 0.16, 2), color, at: [0, 4.95, 0] },
    ...[-2.35, 2.35].map((x): Part => ({ shape: rounded(2.6, 2, 0.16, 0.06, 1), color: "#6b4530", at: [x, 1.65, 2.6] })),
    { shape: rounded(1.5, 2.7, 0.18, 0.06, 1), color: "#6b4530", at: [0, 1.4, 2.6] },
    ...awning, ...plants, ...(kind === "DINEOUT" ? [...table(-5.7), ...table(5.7)] : []),
  ]), 0, 2.6, 0.66);
}
const litRooms = () => paint([
  ...[-2.95, -1.75, 1.75, 2.95].map((x): Part => ({ shape: box(1.04, 1.7, 0.06), color: "#ffc27a", at: [x, 1.65, 2.67], glow: 1.12 })),
  { shape: box(1.2, 2.4, 0.06), color: "#ffb35e", at: [0, 1.35, 2.69], glow: 1.05 },
]);
const marker = (color: string) => paint([
  { shape: cone(0.82, 1.9, 24), color, at: [0, 0.9, 0], turn: [Math.PI, 0, 0] }, { shape: ball(1.05, 24), color, at: [0, 2.1, 0] },
  ...[1, -1].map((z): Part => ({ shape: ball(0.56, 16), color: "#ffffff", at: [0, 2.12, z * 0.62] as V3 })),
]);
const made = new Map<string, BufferGeometry>();
const once = (key: string, make: () => BufferGeometry) => made.get(key) ?? made.set(key, make()).get(key)!;

/** A schematic restaurant: orange for delivery, green for Dineout. */
export function VenueNode({ spot, active }: { spot: RideSpot; active: boolean }) {
  const kind = spot.kind === "DINEOUT" ? "DINEOUT" : "FOOD";
  const color = VENUE_COLOR[kind];
  return (
    <>
      <group position={[spot.building.x, 0, spot.building.z]} rotation-y={spot.facing}>
        <mesh geometry={once(kind, () => shop(kind))}><meshLambertMaterial vertexColors /></mesh>
        <mesh geometry={once("rooms", litRooms)}><meshBasicMaterial vertexColors /></mesh>
        <mesh position={[0, 4.35, 2.68]}><planeGeometry args={[6.6, 1.34]} /><meshBasicMaterial map={sign(spot.name, color)} /></mesh>
        <mesh geometry={once(`marker-${kind}`, () => marker(color))} position-y={6} scale={active ? 1.3 : 1}><meshLambertMaterial vertexColors emissive={color} emissiveIntensity={0.25} /></mesh>
      </group>
      <ApproachZone spot={spot} color={color} active={active} />
    </>
  );
}
