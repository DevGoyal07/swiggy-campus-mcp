import { useFrame, useThree } from "@react-three/fiber";
import { MathUtils, Vector3 } from "three";
import { labelElements } from "./MapLabels";

const point = new Vector3();
/** Labels this close to the top would sit under the map's buttons, or be cut off. */
const TOP_CONTROLS = 68;
const BOTTOM_CONTROLS = 20;

/** Keeps one page label above a spot in the scene. */
export function LabelAnchor({ id, position }: { id: string; position: [number, number, number] }) {
  const { camera, size } = useThree();
  useFrame(() => {
    const el = labelElements.get(id);
    if (!el) return;
    camera.updateMatrixWorld();
    point.set(...position).project(camera);
    // A label near a side slides inward, so its text is never cut off.
    const edge = el.offsetWidth / 2 + 8;
    const x = MathUtils.clamp(((point.x + 1) / 2) * size.width, edge, size.width - edge);
    const y = ((1 - point.y) / 2) * size.height;
    el.style.visibility = point.z < 1 && Math.abs(point.x) < 1 && y > TOP_CONTROLS && y < size.height - BOTTOM_CONTROLS ? "visible" : "hidden";
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
  });
  return null;
}
