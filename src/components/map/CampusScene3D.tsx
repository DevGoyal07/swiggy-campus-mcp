"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { MathUtils, Vector3, type Group } from "three";
import world from "../../../data/seed/ride-world.json";
import { actions, selectPool, useCampus, type CameraPreset } from "../../lib/client/store";
import { block, crown, groundQuad, softSpot } from "../../lib/scene/geometry";
import { createScooter } from "../../lib/scene/scooter";
import { Instances, type Placement } from "../ride/Instances";
import { HostelNode } from "./HostelNode";
import { LockerPin } from "./LockerPin";
import { activePool } from "./MapLabels";
import { Passers } from "./Passers";
import { RestaurantPin } from "./RestaurantPin";
import { toScene } from "./scale";

const PRESETS: Record<CameraPreset, { at: Vector3; look: Vector3 }> = {
  overview: { at: new Vector3(-6, 36, 58), look: new Vector3(-8, 0, 15) },
  jamuna: { at: new Vector3(-11, 10, 23), look: new Vector3(-18.5, 1.5, 4.5) },
  locker: { at: new Vector3(11, 9, 46), look: new Vector3(0.5, 1, 28) },
  strip: { at: new Vector3(5, 37, 0), look: new Vector3(31, 0, -6) },
};
const FOOD = world.venues.filter((v) => v.kind === "FOOD");
const DINEOUT = world.venues.filter((v) => v.kind === "DINEOUT");
const ROADS = world.roads.flatMap((r) => r.points.slice(1).map((end, i) => ({ id: `${r.id}-${i}`, from: toScene(r.points[i]!), to: toScene(end) })));
const HAZE = "#f3ead9";
const QUAD = groundQuad();
const CROWN = crown(3);
const BLOCK = block();
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Local, schematic world: no map tiles or downloaded assets. */
export default function CampusScene3D() {
  const activeVenueId = useCampus((s) => s.activeVenueId);
  const pools = useCampus((s) => s.pools);
  const hostels = useCampus((s) => s.campus?.context.hostels);
  const pool = useCampus(selectPool);
  const delivering = pool?.status === "DISPATCHED";
  const arrived = pool?.status === "AT_LOCKER";
  return (
    <Canvas flat dpr={[1, 2]} frameloop="demand" camera={{ fov: 40, near: 1, far: 220, position: PRESETS.overview.at.toArray() }} onPointerMissed={() => void actions.showVenue(null)}>
      <color attach="background" args={[HAZE]} />
      <fog attach="fog" args={[HAZE, 62, 135]} />
      <hemisphereLight args={["#fffaf0", "#b7c6a8", 2.05]} />
      <directionalLight position={[-30, 44, 34]} color="#ffe9cc" intensity={1.7} />
      <CameraRig />
      <Ground />
      <Trees />
      <CityBlocks />
      {world.hostels.map((h, i) => (
        <HostelNode
          key={h.venueId} id={h.hostel_id} position={toScene(h.schematicXY)} floors={hostels?.find((x) => x.id === h.hostel_id)?.floors ?? 4}
          labelHeight={i % 2 ? 8 : 4.4} paid={activePool(pools, h.hostel_id)?.paidCount ?? 0}
        />
      ))}
      {[...FOOD, ...DINEOUT].map((v) => <RestaurantPin key={v.venueId} venueId={v.venueId} position={toScene(v.schematicXY)} active={v.venueId === activeVenueId} />)}
      <Passers />
      <LockerPin position={toScene(world.lockers[0]!.schematicXY)} ready={arrived} />
      {(delivering || arrived) && pool && <Scooter key={pool.id} from={merchantPosition(pool.merchantName)} parked={arrived} />}
    </Canvas>
  );
}

function merchantPosition(merchantName: string): [number, number, number] {
  const name = merchantName.toLowerCase();
  const venue = FOOD.find((v) => name.startsWith(v.name.toLowerCase().replace(/\s*\(.*?\)/, "").slice(0, 8)));
  return toScene(venue?.schematicXY ?? [0, 100]);
}

function CameraRig() {
  const preset = useCampus((s) => s.camera);
  const { camera, invalidate } = useThree();
  const look = useRef(PRESETS.overview.look.clone());
  useEffect(() => invalidate(), [preset, invalidate]);
  useFrame((_, delta) => {
    const goal = PRESETS[preset];
    const step = reducedMotion() ? 1 : 1 - Math.exp(-3.2 * Math.min(delta, 0.05));
    camera.position.lerp(goal.at, step);
    look.current.lerp(goal.look, step);
    camera.lookAt(look.current);
    if (camera.position.distanceTo(goal.at) > 0.02 || look.current.distanceTo(goal.look) > 0.02) invalidate();
  });
  return null;
}

const roadStrip = (width: number, y: number, extra: number): Placement[] =>
  ROADS.map(({ from, to }) => ({ at: [(from[0] + to[0]) / 2, y, (from[2] + to[2]) / 2], size: [width, 0.05, Math.hypot(to[0] - from[0], to[2] - from[2]) + extra], turn: Math.atan2(to[0] - from[0], to[2] - from[2]) }));
const ROAD_EDGES = roadStrip(2.1, 0, 2.1);
const ROAD_TOPS = roadStrip(1.65, 0.02, 1.65);

function Ground() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.06, 0]}><planeGeometry args={[400, 400]} /><meshLambertMaterial color="#e6e0d2" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-10, -0.045, 12]}><planeGeometry args={[57, 53]} /><meshLambertMaterial color="#9cc48e" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-10, -0.03, 12]}><planeGeometry args={[56, 52]} /><meshLambertMaterial color="#c9e2b4" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-20, -0.015, 5.6]} scale={[13.5, 6.6, 1]}><circleGeometry args={[1, 48]} /><meshLambertMaterial color="#eee6cb" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-20, 0.005, 24]} rotation-z={0.3} scale={[5.4, 3, 1]}><circleGeometry args={[1, 40]} /><meshLambertMaterial color="#8fd0dc" /></mesh>
      <Instances items={ROAD_EDGES}><boxGeometry /><meshLambertMaterial color="#b4c3a6" /></Instances>
      <Instances items={ROAD_TOPS}><boxGeometry /><meshLambertMaterial color="#fffdf8" /></Instances>
    </group>
  );
}

type Point = [number, number, number];
/** Ground distance from a spot to a straight line between two points. */
function lineDistance(x: number, z: number, from: Point, to: Point): number {
  const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
  const t = MathUtils.clamp(((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz), 0, 1);
  return Math.hypot(x - from[0] - t * dx, z - from[2] - t * dz);
}
/** Props never block a road. */
const roadDistance = (x: number, z: number) => Math.min(...ROADS.map(({ from, to }) => lineDistance(x, z, from, to)));
/** Trees also stay out of the two close-up views. */
const inCloseUp = (x: number, z: number) => [PRESETS.jamuna, PRESETS.locker].some(({ at, look }) => lineDistance(x, z, at.toArray(), look.toArray()) < 5);

const KEEP_CLEAR = [...world.hostels, ...world.lockers, ...FOOD, ...DINEOUT].map((v) => toScene(v.schematicXY));
const isFree = (x: number, z: number, gap: number) => roadDistance(x, z) > gap && KEEP_CLEAR.every((p) => Math.hypot(p[0] - x, p[2] - z) > gap + 1.4);

function scatter(count: number, area: { x: [number, number]; z: [number, number] }, gap: number): { x: number; z: number; size: number }[] {
  return Array.from({ length: count }, () => ({
    x: MathUtils.seededRandom() * (area.x[1] - area.x[0]) + area.x[0], z: MathUtils.seededRandom() * (area.z[1] - area.z[0]) + area.z[0], size: 0.7 + MathUtils.seededRandom() * 0.7,
  })).filter(({ x, z }) => isFree(x, z, gap));
}

const LEAVES = ["#7fb56d", "#93c57b", "#6fa763", "#a5cf83"];
const inLake = (x: number, z: number) => Math.hypot((x + 20) / 6.6, (z - 24) / 4.2) < 1;
const TREES = (() => {
  MathUtils.seededRandom(7); // Same campus on every load.
  return scatter(460, { x: [-37, 17], z: [-13, 37] }, 1.9).filter(({ x, z }) => !inCloseUp(x, z) && !inLake(x, z));
})();
const CROWNS = TREES.map(({ x, z, size }, i): Placement => ({ at: [x, size * 0.95, z], size: [size * 1.02, size * 1.1, size * 1.02], turn: i, color: LEAVES[i % LEAVES.length] }));
const SHADES = TREES.map(({ x, z, size }): Placement => ({ at: [x + 0.25, 0.012, z - 0.2], size: [size * 3.2, 1, size * 3.2] }));
function Trees() {
  return (
    <>
      <Instances items={SHADES}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#2f4a2c" transparent opacity={0.4} depthWrite={false} /></Instances>
      <Instances items={CROWNS}><primitive object={CROWN} attach="geometry" /><meshLambertMaterial vertexColors /></Instances>
    </>
  );
}

const TOWN = ["#efe2cf", "#e7d3bb", "#dfc7ad", "#e9ddd0", "#d8cdbd"];
const CITY = (() => {
  MathUtils.seededRandom(21);
  return [...scatter(130, { x: [20, 62], z: [-50, 40] }, 2.6), ...scatter(90, { x: [-60, 62], z: [-60, -17] }, 2.6), ...scatter(40, { x: [-62, -41], z: [-16, 40] }, 2.6)];
})();
const CITY_BLOCKS = CITY.map(({ x, z, size }, i): Placement => ({ at: [x, size * 1.2, z], size: [2.1 + (i % 3) * 0.35, size * 2.4, 2 + (i % 4) * 0.25], color: TOWN[i % TOWN.length] }));
const CITY_SHADES = CITY.map(({ x, z }): Placement => ({ at: [x + 0.4, 0.01, z - 0.3], size: [5.2, 1, 5.2] }));
function CityBlocks() {
  return (
    <>
      <Instances items={CITY_SHADES}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#4a3d33" transparent opacity={0.34} depthWrite={false} /></Instances>
      <Instances items={CITY_BLOCKS}><primitive object={BLOCK} attach="geometry" /><meshLambertMaterial vertexColors /></Instances>
    </>
  );
}

/** Simulated rider: restaurant, along the avenue, to the gate locker. */
function Scooter({ from, parked }: { from: [number, number, number]; parked: boolean }) {
  const ref = useRef<Group>(null);
  const progress = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  const scooter = useMemo(createScooter, []);
  const path = useMemo(() => [new Vector3(...from), new Vector3(0, 0, 5), new Vector3(0, 0, 33.2)], [from]);
  useEffect(() => invalidate(), [parked, invalidate]);
  useFrame((_, delta) => {
    if (!ref.current) return;
    progress.current = parked || reducedMotion() ? 1 : Math.min(1, progress.current + Math.min(delta, 0.05) / 6);
    const first = path[0]!.distanceTo(path[1]!);
    const total = first + path[1]!.distanceTo(path[2]!);
    const travelled = progress.current * total;
    const [a, b, t] = travelled < first ? [path[0]!, path[1]!, travelled / first] : [path[1]!, path[2]!, (travelled - first) / (total - first)];
    ref.current.position.lerpVectors(a, b, t);
    ref.current.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
    if (progress.current < 1) invalidate();
  });
  return (
    <group ref={ref} scale={0.72}>
      <mesh position-y={0.1} scale={[2.4, 1, 4.2]}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#2a2430" transparent opacity={0.6} depthWrite={false} /></mesh>
      <primitive object={scooter.root} />
    </group>
  );
}
