import { Group, Mesh, MeshStandardMaterial } from "three";
import { ball, limb, paint, rounded, tube, type Part } from "./geometry";

const SHIRT = "#fc8019";
const BAG = "#ff5200";
const TROUSERS = "#2b3040";
const SKIN = "#b9805a";
const HAIR = "#1c1f29";

const pair = (make: (side: number) => Part | Part[]) => [-1, 1].flatMap((side) => make(side));
const torso = () => paint([
  { shape: rounded(0.56, 0.76, 0.34, 0.14, 4), color: SHIRT, at: [0, 1.5, 0] },
  { shape: rounded(0.5, 0.62, 0.28, 0.1, 4), color: BAG, at: [0, 1.52, -0.3] },
  { shape: rounded(0.34, 0.26, 0.1, 0.04, 3), color: "#e04600", at: [0, 1.4, -0.45] },
  ...pair((x) => ({ shape: rounded(0.07, 0.6, 0.37, 0.03), color: BAG, at: [x * 0.19, 1.56, 0.01] }) satisfies Part),
  { shape: rounded(0.48, 0.24, 0.32, 0.1, 3), color: TROUSERS, at: [0, 1.08, 0] },
  { shape: tube(0.09, 0.16), color: SKIN, at: [0, 1.94, 0] },
  { shape: ball(0.23, 22), color: SKIN, at: [0, 2.16, 0.02] },
  { shape: ball(0.25, 22), color: HAIR, at: [0, 2.22, -0.04], size: [1, 0.9, 1] },
]);
const leg = () => paint([limb([0, 0, 0], [0, -0.86, 0], 0.11, TROUSERS), { shape: rounded(0.17, 0.13, 0.36, 0.06, 3), color: "#f4f4f6", at: [0, -0.95, 0.07] }]);
const arm = () => paint([limb([0, 0, 0], [0, -0.34, 0], 0.085, SHIRT), limb([0, -0.34, 0], [0, -0.66, 0.06], 0.062, SKIN)]);

/** A student with a backpack, on the same scale and facing the same way as the scooter. */
export function createWalker() {
  const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const root = new Group();
  const [legShape, armShape] = [leg(), arm()];
  const hang = (shape: ReturnType<typeof leg>, x: number, y: number) => {
    const mesh = new Mesh(shape, cloth);
    mesh.position.set(x, y, 0);
    root.add(mesh);
    return mesh;
  };
  root.add(new Mesh(torso(), cloth));
  const legs = [hang(legShape, -0.14, 1.04), hang(legShape, 0.14, 1.04)];
  const arms = [hang(armShape, -0.35, 1.8), hang(armShape, 0.35, 1.8)];
  let stride = 0;
  return {
    root,
    animate(speed: number, seconds: number) {
      stride += speed * seconds * 0.85;
      const swing = Math.sin(stride) * Math.min(0.75, Math.abs(speed) * 0.12);
      legs.forEach((l, i) => void (l.rotation.x = i ? swing : -swing));
      arms.forEach((a, i) => void (a.rotation.x = (i ? -swing : swing) * 0.8));
      root.position.y = Math.abs(Math.cos(stride)) * Math.min(0.06, Math.abs(speed) * 0.02);
    },
  };
}
