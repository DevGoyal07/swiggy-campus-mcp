import { useEffect, useMemo } from "react";
import { selectPool, useCampus } from "../../lib/client/store";
import type { RideSpot } from "../../lib/ride/world-layout";
import { box, paint, rounded, shadeBase, sign, type Part } from "../../lib/scene/geometry";
import { activePool } from "../map/MapLabels";
import { ApproachZone } from "./VenueNode";

const FULL_AT = 4;
const FLOOR_HEIGHT = 1.8;
const ROOMS = [-3.3, -1.98, -0.66, 0.66, 1.98, 3.3];

const building = (floors: number, pooled: boolean) => {
  const height = floors * FLOOR_HEIGHT + 0.5;
  return shadeBase(paint([
    { shape: rounded(8.8, height, 5.4, 0.2, 2), color: pooled ? "#ffe2cb" : "#ecd9c2", at: [0, height / 2, 0] },
    { shape: rounded(9.4, 0.5, 6, 0.14, 2), color: pooled ? "#ff5200" : "#a5846a", at: [0, height + 0.15, 0] },
    { shape: rounded(1.7, 2, 0.5, 0.1, 1), color: "#6b4530", at: [0, 1, 2.7] },
    { shape: rounded(2.6, 0.22, 1.5, 0.08, 1), color: "#a5846a", at: [0, 2.15, 3.2] },
    ...Array.from({ length: floors - 1 }, (_, i): Part => ({ shape: rounded(8.6, 0.16, 0.9, 0.05, 1), color: "#c7a98e", at: [0, (i + 1) * FLOOR_HEIGHT + 0.35, 2.95] })), // Balconies.
    ...Array.from({ length: floors - 1 }, (_, i): Part => ({ shape: rounded(8.6, 0.5, 0.08, 0.03, 1), color: pooled ? "#ffb48a" : "#b99a80", at: [0, (i + 1) * FLOOR_HEIGHT + 0.65, 3.36] })),
    { shape: tube2(), color: "#5c6377", at: [2.9, height + 1, -1] },
  ]), 0, height, 0.6);
};
const tube2 = () => rounded(1.6, 1.3, 1.6, 0.3, 2);

/** Some rooms are lit. The same ones every time. */
const rooms = (floors: number, pooled: boolean) => paint(
  Array.from({ length: floors }, (_, f) => ROOMS.flatMap((x, r): Part[] => {
    if (f === 0 && Math.abs(x) < 1) return [];
    const lit = (f * 5 + r * 3) % 7 < (pooled ? 5 : 3);
    return [{ shape: box(0.86, 1, 0.06), color: lit ? "#ffbd70" : "#59627a", at: [x, f * FLOOR_HEIGHT + 1.35, 2.71], glow: lit ? 1.1 : 1 }];
  })).flat(),
);

/** A hostel whose ground ring fills as people pay into its pool, like the one in TOUR mode. */
export function HostelRideMarker({ spot }: { spot: RideSpot }) {
  const paid = useCampus((s) => activePool(s.pools, spot.id)?.paidCount ?? 0);
  const floors = useCampus((s) => s.campus?.context.hostels.find((h) => h.id === spot.id)?.floors ?? 4);
  const pooled = paid > 0;
  const [walls, windows] = useMemo(() => [building(floors, pooled), rooms(floors, pooled)], [floors, pooled]);
  useEffect(() => () => {
    walls.dispose();
    windows.dispose();
  }, [walls, windows]);
  return (
    <group position={[spot.building.x, 0, spot.building.z]}>
      <group rotation-y={spot.facing}>
        <mesh geometry={walls}><meshLambertMaterial vertexColors /></mesh>
        <mesh geometry={windows}><meshBasicMaterial vertexColors /></mesh>
        <mesh position={[0, floors * FLOOR_HEIGHT + 1.35, 2.9]}><planeGeometry args={[5, 1.02]} /><meshBasicMaterial map={sign(spot.name.toUpperCase(), pooled ? "#ff5200" : "#5c4436")} /></mesh>
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.13}><ringGeometry args={[6.7, 7.7, 72]} /><meshBasicMaterial color="#fff3e2" transparent opacity={0.85} /></mesh>
      {pooled && (
        <mesh key={paid} rotation-x={-Math.PI / 2} position-y={0.17}>
          <ringGeometry args={[6.5, 7.9, 72, 1, Math.PI / 2, Math.min(1, paid / FULL_AT) * Math.PI * 2]} /><meshBasicMaterial color={[1.5, 0.22, 0]} />
        </mesh>
      )}
    </group>
  );
}

const cabinet = () => shadeBase(paint([
  { shape: rounded(5.2, 3.2, 1.5, 0.14, 3), color: "#3a3f52", at: [0, 1.7, 0] },
  { shape: rounded(5.8, 0.22, 2.4, 0.08, 2), color: "#ff5200", at: [0, 3.95, 0.3] },
  ...[-2.6, 2.6].map((x): Part => ({ shape: box(0.12, 0.8, 0.12), color: "#3a3f52", at: [x, 3.5, 0.9] })),
  ...[-1.6, 0, 1.6].flatMap((x) => [0.85, 2.05].flatMap((y): Part[] => [
    { shape: rounded(1.42, 1.08, 0.1, 0.05, 2), color: "#fff1df", at: [x, y, 0.77] }, { shape: rounded(0.08, 0.34, 0.08, 0.03, 1), color: "#3a3f52", at: [x + 0.52, y, 0.84] },
  ])),
]), 0, 1.6, 0.7);
let locker: ReturnType<typeof cabinet> | undefined;

export function LockerRideMarker({ spot }: { spot: RideSpot }) {
  const ready = useCampus((s) => spot.id === "locker_main_gate" && selectPool(s)?.status === "AT_LOCKER");
  return (
    <>
      <group position={[spot.building.x, 0, spot.building.z]} rotation-y={spot.facing}>
        <mesh geometry={(locker ??= cabinet())}><meshLambertMaterial vertexColors /></mesh>
        <mesh position={[0, 2.98, 0.78]}><planeGeometry args={[2.9, 0.59]} /><meshBasicMaterial map={sign("Smart Locker", "#3a3f52")} /></mesh>
        {ready && <mesh position={[0, 2.05, 0.83]}><boxGeometry args={[1.42, 1.08, 0.06]} /><meshBasicMaterial color={[0.1, 1.5, 0.75]} /></mesh>}
      </group>
      <ApproachZone spot={spot} color="#7a4be8" active={ready} />
    </>
  );
}
