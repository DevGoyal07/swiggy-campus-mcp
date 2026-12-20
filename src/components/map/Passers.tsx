import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group } from "three";
import { createFigure, FIGURES } from "../../lib/scene/figures";
import { groundQuad, softSpot } from "../../lib/scene/geometry";
import { createLoop } from "../../lib/scene/loop";

/** A little larger than life beside the hostels, so they read in the overview. */
const SIZE = 0.86;
const QUAD = groundQuad();
const REPORT_SECONDS = 0.25;

/**
 * Illustrative passers-by on the schematic roads. They move all the time, so the map redraws
 * every frame while they are on screen. They stand still when the viewer prefers less motion.
 */
export function Passers() {
  const groups = useRef<(Group | null)[]>([]);
  const { gl, invalidate } = useThree();
  const travelled = useRef(0);
  const sinceReport = useRef(REPORT_SECONDS);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const people = useMemo(() => FIGURES.map((kind) => ({ kind, figure: createFigure(kind), loop: createLoop(kind.road, kind.side) })), []);
  useEffect(() => invalidate(), [invalidate]);

  useFrame((_, delta) => {
    const seconds = Math.min(delta, 0.05);
    if (!calm) travelled.current += seconds;
    people.forEach(({ kind, figure, loop }, i) => {
      const group = groups.current[i];
      if (!group) return;
      const distance = kind.start + travelled.current * kind.speed;
      const { x, z, heading } = loop.at(distance);
      group.position.set(x, 0.05, z);
      const turn = Math.atan2(Math.sin(heading - group.rotation.y), Math.cos(heading - group.rotation.y)); // The short way round.
      group.rotation.y += sinceStart(group) ? turn * (1 - Math.exp(-7 * seconds)) : turn;
      figure.stride(distance);
    });
    sinceReport.current += delta;
    if (sinceReport.current >= REPORT_SECONDS) {
      sinceReport.current = 0;
      const { calls, triangles } = gl.info.render; // The previous frame's cost, checked by the map test.
      Object.assign(gl.domElement.dataset, {
        drawCalls: String(calls), triangles: String(triangles), figures: groups.current.map((g) => `${g?.position.x.toFixed(2)},${g?.position.z.toFixed(2)}`).join(" "),
      });
    }
    if (!calm) invalidate();
  });

  return people.map(({ kind, figure }, i) => (
    <group key={kind.id} ref={(el) => void (groups.current[i] = el)} scale={SIZE}>
      <mesh position-y={0.03} scale={[kind.shadow[0], 1, kind.shadow[1]]}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#2a2430" transparent opacity={0.5} depthWrite={false} /></mesh>
      <primitive object={figure.root} />
    </group>
  ));
}

/** False only on the first frame, so figures start facing the right way. */
function sinceStart(group: Group): boolean {
  if (group.userData.placed) return true;
  group.userData.placed = true;
  return false;
}
