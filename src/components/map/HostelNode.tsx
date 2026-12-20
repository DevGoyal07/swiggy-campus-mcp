import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { box, groundQuad, paint, rounded, shadeBase, softSpot, type Part } from "../../lib/scene/geometry";
import { LabelAnchor } from "./LabelAnchor";

const FULL_AT = 4;
const FLOOR = 0.62;
const QUAD = groundQuad();

const building = (floors: number, pooled: boolean) => {
  const height = floors * FLOOR;
  return shadeBase(paint([
    { shape: rounded(2.6, height, 1.75, 0.07), color: pooled ? "#ffe6d4" : "#f4ead9", at: [0, height / 2, 0] },
    { shape: rounded(2.85, 0.2, 2, 0.07), color: pooled ? "#ff5200" : "#c39a78", at: [0, height + 0.08, 0] },
    { shape: rounded(0.6, 0.4, 0.5, 0.08), color: "#7d8498", at: [0.8, height + 0.32, -0.3] },
    ...Array.from({ length: floors }, (_, f) => [-1, -0.5, 0, 0.5, 1].flatMap((x): Part[] => [1, -1].map((side): Part => ({ shape: box(0.3, 0.32, 0.03), color: "#73809a", at: [x, 0.34 + f * FLOOR, side * 0.885] })))).flat(),
  ]), 0, height * 0.8, 0.72);
};

/** A hostel, with a ring that fills as people pay into its pool. */
export function HostelNode({ id, position, floors, labelHeight, paid }: { id: string; position: [number, number, number]; floors: number; labelHeight: number; paid: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const pooled = paid > 0;
  const geometry = useMemo(() => building(floors, pooled), [floors, pooled]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => invalidate(), [paid, floors, invalidate]);
  const height = floors * FLOOR;
  return (
    <>
      <group position={position}>
        <mesh position={[0.3, 0.02, -0.2]} scale={[5.4, 1, 4.4]}><primitive object={QUAD} attach="geometry" /><meshBasicMaterial map={softSpot()} color="#3a3026" transparent opacity={0.5} depthWrite={false} /></mesh>
        <mesh geometry={geometry}><meshLambertMaterial vertexColors /></mesh>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, 0]}><ringGeometry args={[2.05, 2.55, 64]} /><meshBasicMaterial color="#ffffff" /></mesh>
        {pooled && (
          <mesh key={paid} rotation-x={-Math.PI / 2} position={[0, 0.07, 0]}>
            <ringGeometry args={[1.98, 2.62, 64, 1, Math.PI / 2, Math.min(1, paid / FULL_AT) * Math.PI * 2]} /><meshBasicMaterial color="#ff5200" />
          </mesh>
        )}
        <mesh position={[0, (height + labelHeight) / 2, 0]}><cylinderGeometry args={[0.04, 0.04, labelHeight - height, 6]} /><meshBasicMaterial color="#3d4152" /></mesh>
      </group>
      <LabelAnchor id={id} position={[position[0], labelHeight, position[2]]} />
    </>
  );
}
