import { Group, Mesh, MeshLambertMaterial, TorusGeometry, type BufferGeometry } from "three";
import { ball, limb, paint, rounded, tube, type Part, type V3 } from "./geometry";
import type { Spot } from "./loop";

/**
 * Illustrative people for the campus map: they are nobody in particular and track nothing.
 * Same scale and facing as the delivery scooter, but far simpler, and never in its orange.
 */
const DARK = "#1c1f29";
const STEEL = "#c9ced8";
const SKIN = ["#b9805a", "#8d5a3b", "#c99a72"] as const;

const pair = (make: (side: number) => Part | Part[]) => [-1, 1].flatMap((side) => make(side));
const head = (y: number, z: number, skin: string, top: string): Part[] => [
  { shape: ball(0.23, 12), color: skin, at: [0, y, z] },
  { shape: ball(0.26, 12), color: top, at: [0, y + 0.07, z - 0.05], size: [1, 0.85, 1] },
];
const hoop = (r: number, z: number): Part => ({ shape: new TorusGeometry(r, 0.05, 6, 18), color: DARK, at: [0, r + 0.05, z], turn: [0, Math.PI / 2, 0] });
const disc = (r: number, width: number, at: V3): Part => ({ shape: tube(r, width, 14), color: DARK, at, turn: [0, 0, Math.PI / 2] });
const leg = (length: number, color: string) => () => paint([limb([0, 0, 0], [0, -length, 0.04], 0.1, color), { shape: rounded(0.16, 0.12, 0.34, 0.04, 1), color: "#f4f4f6", at: [0, -length - 0.06, 0.1] }]);

const cyclist = () => paint([
  hoop(0.43, -0.72), hoop(0.43, 0.72),
  limb([0, 0.48, -0.72], [0, 1.02, -0.3], 0.035, "#1aa6b7"), limb([0, 0.45, 0], [0, 1.12, 0.5], 0.04, "#1aa6b7"), limb([0, 1.0, -0.3], [0, 1.12, 0.5], 0.04, "#1aa6b7"),
  limb([0, 0.48, 0.72], [0, 1.36, 0.46], 0.035, STEEL), limb([-0.32, 1.36, 0.42], [0.32, 1.36, 0.42], 0.03, DARK),
  { shape: rounded(0.24, 0.09, 0.4, 0.04, 1), color: DARK, at: [0, 1.12, -0.34] },
  { shape: rounded(0.44, 0.74, 0.3, 0.12, 2), color: "#2563eb", at: [0, 1.56, -0.18], turn: [0.42, 0, 0] },
  ...pair((x) => limb([x * 0.25, 1.78, -0.02], [x * 0.29, 1.4, 0.4], 0.07, "#2563eb")),
  ...head(2.12, 0.1, SKIN[0], "#f8fafc"),
]);

const student = () => paint([
  { shape: rounded(0.5, 0.74, 0.32, 0.13, 2), color: "#7c3aed", at: [0, 1.44, 0] },
  { shape: rounded(0.44, 0.58, 0.24, 0.08, 2), color: "#facc15", at: [0, 1.48, -0.26] }, // Backpack.
  { shape: rounded(0.46, 0.24, 0.3, 0.09, 1), color: "#334155", at: [0, 1.04, 0] },
  ...pair((x) => limb([x * 0.31, 1.7, 0], [x * 0.34, 1.12, 0.1], 0.075, "#7c3aed")),
  ...head(2.08, 0.02, SKIN[1], DARK),
]);

const tealScooter = () => paint([
  disc(0.36, 0.16, [0, 0.36, -0.82]), disc(0.36, 0.16, [0, 0.36, 0.92]),
  { shape: rounded(0.44, 0.52, 1.06, 0.18, 2), color: "#0f9f8f", at: [0, 0.74, -0.62] },
  { shape: rounded(0.46, 0.1, 0.8, 0.04, 1), color: "#334155", at: [0, 0.42, 0.2] },
  { shape: rounded(0.5, 0.98, 0.14, 0.06, 1), color: "#0f9f8f", at: [0, 0.92, 0.66], turn: [-0.16, 0, 0] },
  { shape: rounded(0.38, 0.15, 0.94, 0.07, 1), color: DARK, at: [0, 1.08, -0.5] },
  limb([-0.44, 1.46, 0.5], [0.44, 1.46, 0.5], 0.035, DARK),
  { shape: ball(0.11, 10), color: "#fff0cf", at: [0, 1.4, 0.7] },
  { shape: rounded(0.48, 0.7, 0.32, 0.13, 2), color: "#e11d63", at: [0, 1.56, -0.36], turn: [0.12, 0, 0] },
  ...pair((x) => [
    limb([x * 0.28, 1.78, -0.3], [x * 0.4, 1.48, 0.42], 0.08, "#e11d63"),
    limb([x * 0.16, 1.22, -0.36], [x * 0.2, 1.06, 0.16], 0.12, "#1f2937"), limb([x * 0.2, 1.06, 0.16], [x * 0.18, 0.52, 0.26], 0.09, "#1f2937"),
  ]),
  ...head(2.14, -0.24, SKIN[2], "#f1f5f9"),
]);

const auto = () => paint([
  disc(0.32, 0.18, [0, 0.32, 1.12]), disc(0.34, 0.2, [-0.62, 0.34, -0.72]), disc(0.34, 0.2, [0.62, 0.34, -0.72]),
  { shape: rounded(1.36, 0.66, 1.5, 0.16, 2), color: "#15803d", at: [0, 0.78, -0.56] },
  { shape: rounded(0.98, 0.78, 0.72, 0.2, 2), color: "#15803d", at: [0, 0.8, 0.86] },
  { shape: rounded(1.4, 0.26, 2.3, 0.12, 2), color: "#facc15", at: [0, 2.12, -0.1] },
  { shape: rounded(1.34, 0.84, 0.14, 0.05, 1), color: "#facc15", at: [0, 1.6, -1.2] },
  { shape: rounded(1.0, 0.74, 0.06, 0.02, 1), color: "#9cc7d8", at: [0, 1.58, 1.0], turn: [-0.14, 0, 0] },
  ...pair((x) => limb([x * 0.6, 1.1, 0.3], [x * 0.6, 2.06, 0.3], 0.04, DARK)),
  ...pair((x) => ({ shape: ball(0.1, 10), color: "#fff0cf", at: [x * 0.3, 0.98, 1.24] as V3 })),
  { shape: rounded(0.46, 0.6, 0.3, 0.12, 2), color: "#a16207", at: [0, 1.34, 0.34] },
  ...head(1.78, 0.36, SKIN[1], DARK).slice(0, 1),
]);

interface Legs {
  shape: () => BufferGeometry;
  hip: V3;
  swing: number;
  /** Radians of stride per unit travelled. */
  pace: number;
}
interface Kind {
  id: string;
  body: () => BufferGeometry;
  legs?: Legs;
  road: readonly Spot[];
  /** How far left of the centre line. Walkers keep to the edge. */
  side: number;
  speed: number;
  start: number;
  shadow: readonly [number, number];
}

/** Each has a stretch of its own, clear of buildings, pins and the delivery scooter's route. Scene units: ride-world.json × 0.05. */
export const FIGURES: readonly Kind[] = [
  { id: "cyclist", body: cyclist, legs: { shape: leg(0.62, "#1e293b"), hip: [0.15, 1.12, -0.2], swing: 0.5, pace: 1.7 }, road: [[-8.5, 5], [-15, 5], [-19.6, 6.25]], side: 0.25, speed: 1.9, start: 7, shadow: [1.4, 2.8] },
  { id: "student", body: student, legs: { shape: leg(0.82, "#334155"), hip: [0.13, 1.0, 0], swing: 0.5, pace: 3.4 }, road: [[0.9, 11], [0.9, 28]], side: 0.05, speed: 0.75, start: 3, shadow: [1.6, 1.6] },
  { id: "scooter", body: tealScooter, road: [[10.5, 5], [15, 5], [26, 3]], side: 0.45, speed: 3.1, start: 4, shadow: [1.6, 3.4] },
  { id: "auto", body: auto, road: [[0, 2.5], [0, -10], [12.5, -17.5], [26, -26]], side: 0.5, speed: 2.6, start: 5, shadow: [2.6, 4.2] },
];

export function createFigure({ body, legs }: Kind) {
  const root = new Group();
  const cloth = (material ??= new MeshLambertMaterial({ vertexColors: true }));
  root.add(new Mesh(body(), cloth));
  const limbs = legs
    ? [-1, 1].map((side) => {
        const mesh = new Mesh(legs.shape(), cloth);
        mesh.position.set(legs.hip[0] * side, legs.hip[1], legs.hip[2]);
        root.add(mesh);
        return mesh;
      })
    : [];
  return {
    root,
    /** Poses the legs for a distance travelled. */
    stride(distance: number) {
      limbs.forEach((l, i) => void (l.rotation.x = (i ? 1 : -1) * Math.sin(distance * legs!.pace) * legs!.swing));
    },
  };
}
let material: MeshLambertMaterial | undefined;
