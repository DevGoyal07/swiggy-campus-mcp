import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { LabelAnchor } from "./LabelAnchor";
import { LOCKER_LABEL } from "./MapLabels";

export function LockerPin({ position: [x, , z], ready }: { position: [number, number, number]; ready: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [ready, invalidate]);
  return (
    <>
      <group position={[x + 1.2, 0, z]}>
        <mesh position={[0, 0.85, 0]}><boxGeometry args={[2.4, 1.7, 0.8]} /><meshLambertMaterial color="#3d4152" /></mesh>
        {[-0.75, 0, 0.75].flatMap((dx) => [0.45, 1.2].map((y) => (
          <mesh key={`${dx}${y}`} position={[dx, y, 0.41]}><boxGeometry args={[0.64, 0.62, 0.04]} /><meshLambertMaterial color={ready && dx === 0 && y > 1 ? "#1ba672" : "#f5f3ec"} /></mesh>
        )))}
      </group>
      <LabelAnchor id={LOCKER_LABEL} position={[x + 1.2, 3, z]} />
    </>
  );
}
