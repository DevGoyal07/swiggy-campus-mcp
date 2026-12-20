import { useThree } from "@react-three/fiber";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Color, Object3D, type InstancedMesh } from "three";

export interface Placement {
  at: [number, number, number];
  size: [number, number, number];
  turn?: number;
  color?: string;
}

/** Many copies of one shape in a single draw call. Pass a constant list. */
export function Instances({ items, children }: { items: readonly Placement[]; children: ReactNode }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const dummy = new Object3D();
    const tint = new Color();
    items.forEach(({ at, size, turn = 0, color }, i) => {
      dummy.position.set(...at);
      dummy.scale.set(...size);
      dummy.rotation.set(0, turn, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (color) mesh.setColorAt(i, tint.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere(); // Needed for frustum culling.
    invalidate(); // TOUR draws only when asked.
  }, [items, invalidate]);
  return <instancedMesh ref={ref} args={[undefined, undefined, items.length]}>{children}</instancedMesh>;
}
