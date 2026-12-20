"use client";

import { Canvas } from "@react-three/fiber";
import { AdditiveBlending, MathUtils } from "three";
import { useCampus } from "../../lib/client/store";
import { CORRIDOR, nearestOnRoad, ROAD_WIDTH, ROADS, SPOTS } from "../../lib/ride/world-layout";
import { block, crown, drawn, groundQuad, sign, softSpot } from "../../lib/scene/geometry";
import { Atmosphere, HAZE } from "./Atmosphere";
import { BikeAvatar } from "./BikeAvatar";
import { HostelRideMarker, LockerRideMarker } from "./HostelRideMarker";
import { Instances, type Placement } from "./Instances";
import { VenueNode } from "./VenueNode";

const alongRoads = (width: number, height: number, y: number, extra: number): Placement[] =>
  ROADS.map(({ from, to }) => ({
    at: [(from.x + to.x) / 2, y, (from.z + to.z) / 2], size: [width, height, Math.hypot(to.x - from.x, to.z - from.z) + extra], turn: Math.atan2(to.x - from.x, to.z - from.z),
  }));
const VERGES = alongRoads(CORRIDOR * 2 + 2.5, 0.04, 0, CORRIDOR * 2);
const KERBS = alongRoads(ROAD_WIDTH + 0.7, 0.05, 0.03, ROAD_WIDTH + 0.7);
const TARMAC = alongRoads(ROAD_WIDTH, 0.04, 0.05, ROAD_WIDTH);
/** One item every few metres along each road. */
const every = (gap: number, make: (x: number, z: number, turn: number, i: number) => Placement): Placement[] =>
  ROADS.flatMap(({ from, to }) => {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const turn = Math.atan2(to.x - from.x, to.z - from.z);
    return Array.from({ length: Math.floor(length / gap) }, (_, i) => {
      const t = ((i + 0.5) * gap) / length;
      return make(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, turn, i);
    });
  });
const DASHES = every(5, (x, z, turn) => ({ at: [x, 0.09, z], size: [0.2, 0.02, 2.2], turn }));
const LAMP_SIDE = 6.6;
const LAMPS = every(22, (x, z, turn, i) => {
  const side = (i % 2 ? 1 : -1) * LAMP_SIDE;
  return { at: [x + Math.cos(turn) * side, 2.9, z - Math.sin(turn) * side], size: [0.13, 5.8, 0.13], turn: turn + (i % 2 ? Math.PI : 0) };
}).filter(({ at: [x, , z] }) => nearestOnRoad({ x, z }).distance > CORRIDOR && SPOTS.every((s) => Math.hypot(s.building.x - x, s.building.z - z) > 6.5));
/** Lamp arms reach over the road. */
const overRoad = (reach: number, y: number, size: [number, number, number]) =>
  LAMPS.map(({ at: [x, , z], turn = 0 }): Placement => ({ at: [x + Math.cos(turn) * reach, y, z - Math.sin(turn) * reach], size, turn }));
const LAMP_ARMS = overRoad(0.75, 5.75, [1.6, 0.1, 0.1]);
const LAMP_HEADS = overRoad(1.45, 5.66, [0.85, 0.12, 0.34]);
const LAMP_POOLS = overRoad(2.2, 0.12, [9.5, 1, 9.5]);

/** The same spots on every load, clear of roads and buildings. */
function scatter(seed: number, count: number, x: [number, number], z: [number, number], roadGap: number, spotGap: number): { x: number; z: number; n: number }[] {
  MathUtils.seededRandom(seed);
  const random = (lo: number, hi: number) => lo + MathUtils.seededRandom() * (hi - lo);
  return Array.from({ length: count }, () => ({ x: random(...x), z: random(...z), n: random(0, 1) })).filter(
    (p) => nearestOnRoad(p).distance > roadGap && SPOTS.every((s) => Math.hypot(s.building.x - p.x, s.building.z - p.z) > spotGap),
  );
}
const TREES = scatter(7, 320, [-150, 70], [-50, 150], 10, 9.5);
const GREENS = ["#6f9a4e", "#86ad55", "#5b8a4c", "#a3b257", "#739f5a"];
const CROWNS = TREES.map(({ x, z, n }, i): Placement => ({ at: [x, 4 + n * 1.8, z], size: [2.4 + n * 1.5, 2.6 + n * 1.6, 2.4 + n * 1.5], turn: n * 40, color: GREENS[i % GREENS.length] }));
const TRUNKS = TREES.map(({ x, z, n }): Placement => ({ at: [x, 1.4 + n * 0.6, z], size: [0.36, 3 + n * 1.2, 0.36] }));
const WALLS = ["#f0dcc6", "#e6c9ae", "#d9b7a3", "#cfc3c4", "#ead3b4", "#c9a794"];
const BLOCKS = [
  ...scatter(21, 150, [84, 220], [-190, 130], 15, 16), ...scatter(22, 110, [-200, 84], [-190, -62], 15, 16), ...scatter(23, 40, [-215, -160], [-60, 150], 15, 16),
].map(({ x, z, n }, i): Placement => ({ at: [x, 4 + n * 7, z], size: [10 + (i % 3) * 2, 8 + n * 14, 9 + (i % 4)], color: WALLS[i % WALLS.length] }));
const CONTACT = [
  ...TREES.map(({ x, z, n }): Placement => ({ at: [x - 0.6, 0.02, z - 0.6], size: [7 + n * 4, 1, 7 + n * 4] })),
  ...BLOCKS.map(({ at: [x, , z], size: [w, , d] }): Placement => ({ at: [x, 0.01, z], size: [w * 1.9, 1, d * 1.9] })),
  ...SPOTS.map(({ building: b }): Placement => ({ at: [b.x, 0.015, b.z], size: [17, 1, 17] })),
];

const QUAD = groundQuad();
const CROWN = crown(2); // Two lumps keep the forest inside the triangle budget.
const BLOCK = block();

const COLUMNS = 4;
const ROWS = 6;
const windowGrid = (key: string, ground: string, paint: (lit: boolean) => string) => drawn(key, 128, 192, (ctx) => {
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 128, 192);
  for (let x = 0; x < COLUMNS; x++) for (let y = 0; y < ROWS; y++) {
    ctx.fillStyle = paint((x * 7 + y * 11 + x * y) % 5 < 2);
    ctx.fillRect(8 + x * 31, 10 + y * 31, 18, 17);
  }
});
const wallMap = () => windowGrid("walls", "#ffffff", () => "#5d6880");
const litMap = () => windowGrid("lit", "#000000", (lit) => (lit ? "#ffb866" : "#000000"));

/** The main gate, which the ride passes under at the start. */
const GATE_Z = 131;
const GATE: Placement[] = [
  ...[-8.8, 8.8].flatMap((x): Placement[] => [
    { at: [x, 4.6, GATE_Z], size: [2.2, 9.2, 2.2], color: "#e8c39c" }, { at: [x, 0.5, GATE_Z], size: [2.8, 1, 2.8], color: "#b98a68" }, { at: [x, 9.4, GATE_Z], size: [2.8, 0.5, 2.8], color: "#b98a68" },
  ]),
  { at: [0, 8.3, GATE_Z], size: [16, 1.9, 1.3], color: "#e8c39c" }, { at: [0, 9.45, GATE_Z], size: [16.4, 0.35, 1.7], color: "#b98a68" },
];

/** Local low-poly world: no map tiles or downloads, and repeated props are instanced. */
export default function RideWorld() {
  const near = useCampus((s) => s.near);
  return (
    <Canvas dpr={[1, 2]} gl={{ antialias: false, powerPreference: "high-performance" }} camera={{ fov: 55, near: 0.3, far: 300 }}>
      <color attach="background" args={[HAZE]} />
      <Atmosphere />

      <mesh rotation-x={-Math.PI / 2} position-y={-0.14}><planeGeometry args={[900, 900]} /><meshLambertMaterial color="#b0a08d" /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-40, -0.07, 50]}><planeGeometry args={[226, 206]} /><meshLambertMaterial color="#86a565" /></mesh>
      <Instances items={CONTACT}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#1d1426" transparent opacity={0.5} depthWrite={false} /></Instances>
      <Instances items={VERGES}><boxGeometry /><meshLambertMaterial color="#a99c8d" /></Instances>
      <Instances items={KERBS}><boxGeometry /><meshLambertMaterial color="#d8cdbf" /></Instances>
      <Instances items={TARMAC}><boxGeometry /><meshStandardMaterial color="#454a5c" roughness={0.5} metalness={0.1} /></Instances>
      <Instances items={DASHES}><boxGeometry /><meshBasicMaterial color="#fff3e2" /></Instances>
      <Instances items={LAMP_POOLS}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#ffb45c" transparent opacity={0.42} depthWrite={false} blending={AdditiveBlending} fog={false} /></Instances>

      <Instances items={TRUNKS}><cylinderGeometry args={[0.4, 0.7, 1, 6, 1, true]} /><meshLambertMaterial color="#6d4f3c" /></Instances>
      <Instances items={CROWNS}><primitive object={CROWN} attach="geometry" /><meshLambertMaterial vertexColors /></Instances>
      <Instances items={BLOCKS}><primitive object={BLOCK} attach="geometry" /><meshLambertMaterial vertexColors map={wallMap()} emissiveMap={litMap()} emissive="#ffffff" emissiveIntensity={1.15} /></Instances>
      <Instances items={LAMPS}><boxGeometry /><meshLambertMaterial color="#3b3f50" /></Instances>
      <Instances items={LAMP_ARMS}><boxGeometry /><meshLambertMaterial color="#3b3f50" /></Instances>
      <Instances items={LAMP_HEADS}><boxGeometry /><meshBasicMaterial color={[2.4, 1.75, 0.95]} /></Instances>

      <Instances items={GATE}><primitive object={BLOCK} attach="geometry" /><meshLambertMaterial vertexColors /></Instances>
      {[1, -1].map((side) => (
        <mesh key={side} position={[0, 8.3, GATE_Z + side * 0.67]} rotation-y={side > 0 ? 0 : Math.PI}><planeGeometry args={[7.6, 1.54]} /><meshBasicMaterial map={sign("IIT MADRAS", "#8a3f1d")} /></mesh>
      ))}

      {SPOTS.map((spot) =>
        spot.kind === "HOSTEL" ? <HostelRideMarker key={spot.id} spot={spot} />
        : spot.kind === "LOCKER" ? <LockerRideMarker key={spot.id} spot={spot} />
        : <VenueNode key={spot.id} spot={spot} active={near === spot.id} />,
      )}
      <BikeAvatar />
    </Canvas>
  );
}
