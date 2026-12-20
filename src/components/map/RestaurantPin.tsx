import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { actions } from "../../lib/client/store";

/** Schematic position; pointing at it loads the restaurant's details from Food MCP. */
export function RestaurantPin({ venueId, position, active }: { venueId: string; position: [number, number, number]; active: boolean }) {
  const { invalidate, gl } = useThree();
  useEffect(() => invalidate(), [active, invalidate]);
  const show = () => {
    gl.domElement.style.cursor = "pointer";
    void actions.showVenue(venueId);
  };
  return (
    <group
      position={position} scale={active ? 1.35 : 1} onPointerOut={() => void (gl.domElement.style.cursor = "")}
      onPointerOver={(e) => {
        e.stopPropagation();
        show();
      }}
      onClick={(e) => {
        e.stopPropagation();
        show();
      }}
    >
      <mesh position={[0, 0.75, 0]} rotation-x={Math.PI}><coneGeometry args={[0.62, 1.5, 24]} /><meshLambertMaterial color="#ff5200" /></mesh>
      <mesh position={[0, 1.75, 0]}><sphereGeometry args={[0.78, 24, 16]} /><meshLambertMaterial color="#ff5200" /></mesh>
      <mesh position={[0, 1.95, 0.42]}><sphereGeometry args={[0.42, 18, 12]} /><meshLambertMaterial color="#ffffff" /></mesh>
    </group>
  );
}
