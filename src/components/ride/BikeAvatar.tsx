import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, InstancedMesh, MathUtils, Object3D, Vector3, type Group, type MeshBasicMaterial, type PerspectiveCamera } from "three";
import { rupees } from "../../lib/client/format";
import { actions, selectPool, useCampus } from "../../lib/client/store";
import { readRideInput, spawnBike, stepBike, type BikeState } from "../../lib/ride/ride-input";
import { approached, SPOTS, type RideSpot } from "../../lib/ride/world-layout";
import { groundQuad, softSpot } from "../../lib/scene/geometry";
import { createScooter } from "../../lib/scene/scooter";
import { activePool } from "../map/MapLabels";
import { hud, MAX_LABELS } from "./hud";

const LABEL_HEIGHT = { FOOD: 10.4, DINEOUT: 10.4, HOSTEL: 13.2, LOCKER: 5.4 } as const;
const LABEL_RANGE = 120;
const HUD_SECONDS = 0.1;
const FOV = 55;
const BOOST_FOV = 68;
/** The camera swoops down from above the gate when a ride starts. */
const ARRIVAL_SECONDS = 1.8;

const behind = (b: BikeState) => new Vector3(b.x - Math.sin(b.heading) * 7.6, 4.1, b.z - Math.cos(b.heading) * 7.6);
const ahead = (b: BikeState) => new Vector3(b.x + Math.sin(b.heading) * 6, 1.1, b.z + Math.cos(b.heading) * 6);

/** Scooter and rider, plus everything that follows them: camera, approach checks, labels and minimap. */
export function BikeAvatar() {
  const body = useRef<Group>(null);
  const lean = useRef<Group>(null);
  const bike = useRef(spawnBike());
  const scooter = useMemo(createScooter, []);
  const look = useRef(new Vector3());
  const nearest = useRef<RideSpot[]>([]);
  const sinceHud = useRef(HUD_SECONDS);
  const boost = useRef(0);
  const age = useRef(0);
  const calm = useRef(false);
  const { gl, size } = useThree();
  const camera = useThree((s) => s.camera) as PerspectiveCamera;

  useLayoutEffect(() => {
    calm.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm.current) age.current = ARRIVAL_SECONDS;
    camera.position.copy(behind(bike.current));
    if (!calm.current) camera.position.add(new Vector3(9, 17, 14));
    look.current.copy(ahead(bike.current));
    camera.lookAt(look.current);
  }, [camera]);

  useFrame((_, delta) => {
    const b = bike.current;
    const dt = Math.min(delta, 0.25);
    const input = readRideInput();
    const before = b.speed;
    stepBike(b, input, delta);
    age.current += dt;
    if (body.current && lean.current) {
      body.current.position.set(b.x, 0.07, b.z);
      body.current.rotation.y = b.heading;
      const tilt = calm.current ? 0 : input.steer * Math.min(1, Math.abs(b.speed) / 12) * 0.34;
      lean.current.rotation.z = MathUtils.damp(lean.current.rotation.z, tilt, 8, dt);
      const squat = calm.current || !dt ? 0 : MathUtils.clamp(((b.speed - before) / dt) * -0.004, -0.07, 0.07);
      lean.current.rotation.x = MathUtils.damp(lean.current.rotation.x, squat, 7, dt);
      scooter.animate(b.speed, input.steer, dt);
    }
    boost.current = MathUtils.damp(boost.current, !calm.current && input.boost && b.speed > 19 ? 1 : 0, 4, dt);
    const arriving = Math.min(1, age.current / ARRIVAL_SECONDS);
    camera.position.lerp(behind(b), calm.current ? 1 : 1 - Math.exp(-MathUtils.lerp(1.5, 6, arriving) * dt));
    look.current.lerp(ahead(b), calm.current ? 1 : 1 - Math.exp(-8 * dt));
    camera.lookAt(look.current);
    const fov = MathUtils.lerp(FOV, BOOST_FOV, boost.current);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const was = useCampus.getState().near;
    const now = approached(b, was)?.id ?? null;
    if (now !== was) actions.arriveAt(now);

    sinceHud.current += delta;
    if (sinceHud.current >= HUD_SECONDS) {
      sinceHud.current = 0;
      nearest.current = [...SPOTS].sort((p, q) => distance(p, b) - distance(q, b)).slice(0, MAX_LABELS);
      nearest.current.forEach(writeLabel);
      hud.bike?.setAttribute("transform", `translate(${b.x.toFixed(1)} ${b.z.toFixed(1)}) rotate(${(180 - MathUtils.radToDeg(b.heading)).toFixed(0)})`);
      const { calls, triangles } = gl.info.render; // The previous frame's cost, checked by the ride test.
      if (hud.region) Object.assign(hud.region.dataset, { x: b.x.toFixed(2), z: b.z.toFixed(2), heading: b.heading.toFixed(3), drawCalls: String(calls), triangles: String(triangles) });
    }
    camera.updateMatrixWorld();
    nearest.current.forEach((spot, i) => placeLabel(spot, i, distance(spot, b)));
  });

  const placeLabel = (spot: RideSpot, i: number, away: number) => {
    const el = hud.labels[i];
    if (!el) return;
    point.set(spot.building.x, LABEL_HEIGHT[spot.kind], spot.building.z).project(camera);
    const visible = point.z < 1 && Math.abs(point.x) < 0.96 && point.y < 0.82 && point.y > -1 && // Clear of the badges along the top.
      away < LABEL_RANGE;
    el.style.visibility = visible ? "visible" : "hidden";
    if (visible) el.style.transform = `translate(${(((point.x + 1) / 2) * size.width).toFixed(1)}px, ${(((1 - point.y) / 2) * size.height).toFixed(1)}px) translate(-50%, -100%)`;
  };

  return (
    <group ref={body}>
      {/* Painted on the ground instead of real-time shadows: contact shadow, then the headlight's beam. */}
      <mesh position-y={0.06} scale={[2.1, 1, 4]}><primitive object={spot} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#0d0a14" transparent opacity={0.8} depthWrite={false} /></mesh>
      <mesh position={[0, 0.08, 9.5]} scale={[4.6, 1, 13]}><primitive object={spot} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#ffd9a0" transparent opacity={0.26} depthWrite={false} blending={AdditiveBlending} /></mesh>
      <group ref={lean}><primitive object={scooter.root} /></group>
      <SpeedStreaks boost={boost} />
    </group>
  );
}

const spot = groundQuad();
const point = new Vector3();
const distance = (s: RideSpot, b: BikeState) => Math.hypot(s.building.x - b.x, s.building.z - b.z);

const STREAKS = 44;
const REACH = 46;
/** Thin light trails rushing past the rider while boosting. */
function SpeedStreaks({ boost }: { boost: { current: number } }) {
  const mesh = useRef<InstancedMesh>(null);
  const trails = useMemo(() => Array.from({ length: STREAKS }, (_, i) => {
    const angle = (i / STREAKS) * Math.PI; // Above the road only.
    const radius = 3.4 + ((i * 7) % 11) * 0.42;
    return { x: Math.cos(angle) * radius, y: 0.5 + Math.sin(angle) * radius * 0.8, z: ((i * 13) % STREAKS) / STREAKS * REACH, speed: 60 + ((i * 5) % 7) * 7 };
  }), []);
  const dummy = useMemo(() => new Object3D(), []);
  useFrame((_, delta) => {
    const m = mesh.current;
    if (!m) return;
    m.visible = boost.current > 0.04;
    if (!m.visible) return;
    (m.material as MeshBasicMaterial).opacity = boost.current * 0.55;
    trails.forEach((t, i) => {
      t.z -= t.speed * Math.min(delta, 0.05);
      if (t.z < -8) t.z += REACH;
      dummy.position.set(t.x, t.y, t.z);
      dummy.scale.set(0.028, 0.028, 2.5 + boost.current * 3.5);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, STREAKS]} visible={false} frustumCulled={false}>
      <boxGeometry /><meshBasicMaterial color="#ffe3c4" transparent depthWrite={false} blending={AdditiveBlending} fog={false} />
    </instancedMesh>
  );
}

function writeLabel(spot: RideSpot, i: number): void {
  const el = hud.labels[i];
  if (!el) return;
  const state = useCampus.getState();
  const pool = spot.kind === "HOSTEL" ? activePool(state.pools, spot.id) : undefined;
  const ready = spot.id === "locker_main_gate" && selectPool(state)?.status === "AT_LOCKER";
  const text = pool ? `${spot.name} ${pool.paidCount} in, ${rupees(pool.projectedFeePaise)} each` : ready ? "Ready to collect" : spot.name;
  if (el.textContent !== text) el.textContent = text;
  el.dataset.tone = pool ? "pool" : ready ? "ready" : "plain";
}
