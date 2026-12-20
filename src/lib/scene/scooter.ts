import { ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, TorusGeometry, type BufferGeometry, type Material } from "three";
import { ball, box, drawn, limb, paint, rounded, tube, type Part, type V3 } from "./geometry";

const LIVERY = "#ff5200";
const JACKET = "#fc8019";
const DARK = "#1c1f29";
const TROUSERS = "#2b3040";
const CHROME = "#c9ced8";
const CREAM = "#fff4e6";
const WHEEL_RADIUS = 0.37;
const WHEELS = [-0.86, 0.98];
/** Where the fork meets the body: the handlebar, fork and front wheel turn around this. */
const STEER_Z = 0.8;

/** A side outline (along the scooter, then up), given thickness. Drawn facing forward along +z. */
function slab(outline: (s: Shape) => void, width: number, bevel: number): BufferGeometry {
  const shape = new Shape();
  outline(shape);
  const g = new ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 14 });
  return g.translate(0, 0, -width / 2).rotateY(-Math.PI / 2);
}

const cowl = () => slab((s) => {
  s.moveTo(-1.26, 0.86);
  s.quadraticCurveTo(-1.28, 1.02, -1.05, 1.02);
  s.lineTo(-0.12, 0.98);
  s.quadraticCurveTo(0.02, 0.94, 0.02, 0.72);
  s.lineTo(0.04, 0.42);
  s.lineTo(-0.36, 0.38);
  s.quadraticCurveTo(-0.44, 0.84, -0.86, 0.84);
  s.quadraticCurveTo(-1.12, 0.84, -1.26, 0.86);
}, 0.3, 0.09);
const legShield = () => slab((s) => {
  s.moveTo(0.46, 0.36);
  s.quadraticCurveTo(0.66, 0.4, 0.66, 0.8);
  s.lineTo(0.56, 1.34);
  s.lineTo(0.66, 1.38);
  s.quadraticCurveTo(0.86, 0.9, 0.78, 0.5);
  s.quadraticCurveTo(0.74, 0.32, 0.46, 0.3);
}, 0.46, 0.05);

const pair = (make: (side: number) => Part | Part[]) => [-1, 1].flatMap((side) => make(side));

const bodyPaint = () => paint([
  { shape: cowl(), color: LIVERY },
  { shape: legShield(), color: LIVERY },
  { shape: rounded(0.46, 0.1, 0.72, 0.04), color: "#343a49", at: [0, 0.37, 0.3] }, // Floorboard.
  { shape: rounded(0.42, 0.17, 1.02, 0.08), color: DARK, at: [0, 1.14, -0.5] }, // Seat.
  { shape: rounded(0.5, 0.05, 0.62, 0.02), color: CREAM, at: [0, 0.74, -0.62] }, // Side trim.
  { shape: rounded(0.56, 0.06, 0.66, 0.02), color: DARK, at: [0, 1.2, -1.14] }, // Rack.
  ...pair((x) => limb([x * 0.2, 0.96, -1.0], [x * 0.2, 1.2, -1.3], 0.025, DARK)),
  { shape: tube(0.075, 0.62, 14), color: CHROME, at: [-0.27, 0.36, -0.82], turn: [Math.PI / 2 - 0.12, 0, 0] }, // Exhaust.
  { shape: rounded(0.2, 0.2, 0.5, 0.08), color: "#4a5060", at: [0.2, 0.4, -0.68] }, // Engine.
  { shape: rounded(0.3, 0.17, 0.02, 0.01, 1), color: "#f6f7f9", at: [0, 0.62, -1.33], turn: [0.25, 0, 0] }, // Number plate.
  { shape: rounded(0.06, 0.3, 0.07, 0.02), color: DARK, at: [0, 0.75, -1.27], turn: [0.25, 0, 0] },
  // Delivery box, with a lid, a reflective band and feet.
  { shape: rounded(0.88, 0.72, 0.74, 0.07, 3), color: LIVERY, at: [0, 1.61, -1.14] },
  { shape: rounded(0.94, 0.13, 0.8, 0.05, 3), color: "#e04600", at: [0, 1.97, -1.14] },
  { shape: rounded(0.895, 0.07, 0.755, 0.02), color: CREAM, at: [0, 1.36, -1.14] },
  { shape: rounded(0.2, 0.07, 0.05, 0.02), color: DARK, at: [0, 1.93, -1.555] },
]);

const steerParts = (): Part[] => [
  ...pair((x) => limb([x * 0.13, WHEEL_RADIUS, WHEELS[1]!], [x * 0.11, 0.96, 0.74], 0.035, CHROME)),
  { shape: new TorusGeometry(0.45, 0.1, 10, 20, Math.PI * 0.78), color: LIVERY, at: [0, WHEEL_RADIUS, WHEELS[1]!], turn: [0.28, -Math.PI / 2, 0], size: [1, 1, 1.25] }, // Mudguard.
  { shape: rounded(0.36, 0.26, 0.3, 0.11, 4), color: LIVERY, at: [0, 1.43, 0.64] },
  { shape: rounded(0.24, 0.02, 0.16, 0.01, 1), color: DARK, at: [0, 1.57, 0.6], turn: [0.35, 0, 0] }, // Dashboard.
  limb([-0.5, 1.46, 0.5], [0.5, 1.46, 0.5], 0.03, DARK),
  ...pair((x) => [
    { shape: tube(0.045, 0.15), color: "#0d0f14", at: [x * 0.46, 1.46, 0.5], turn: [0, 0, Math.PI / 2] } satisfies Part,
    limb([x * 0.28, 1.5, 0.56], [x * 0.4, 1.78, 0.56], 0.013, CHROME),
    { shape: ball(0.09, 14), color: DARK, at: [x * 0.43, 1.82, 0.56], size: [1.15, 0.85, 0.4] } satisfies Part,
  ]),
];
const steerPaint = () => paint(steerParts().map((part) => ({ ...part, at: shift(part.at) })));
const shift = ([x, y, z]: V3 = [0, 0, 0]): V3 => [x, y, z - STEER_Z];

const lampGlow = () => paint([
  { shape: rounded(0.3, 0.08, 0.05, 0.02), color: "#ff2a1a", at: [0, 0.94, -1.35], glow: 2.6 },
  ...pair((x) => ({ shape: ball(0.04, 10), color: "#ffb020", at: [x * 0.24, 0.92, -1.31] as V3, glow: 1.3 })),
]);
const headGlow = () => paint([{ shape: ball(0.12, 18), color: "#fff0cf", at: shift([0, 1.43, 0.76]), size: [1.1, 0.85, 0.5], glow: 2.4 }]);

const wheel = () => paint([
  { shape: new TorusGeometry(WHEEL_RADIUS - 0.09, 0.09, 12, 26), color: "#14161c", turn: [0, Math.PI / 2, 0] },
  { shape: tube(0.07, 0.17, 14), color: CHROME, turn: [0, 0, Math.PI / 2] },
  { shape: new TorusGeometry(0.2, 0.022, 8, 24), color: CHROME, turn: [0, Math.PI / 2, 0] },
  ...Array.from({ length: 5 }, (_, i): Part => {
    const a = (i / 5) * Math.PI * 2;
    return { shape: box(0.05, 0.19, 0.035), color: CHROME, at: [0, Math.cos(a) * 0.12, Math.sin(a) * 0.12], turn: [a, 0, 0] };
  }),
]);

const rider = () => paint([
  { shape: rounded(0.46, 0.3, 0.36, 0.14, 4), color: TROUSERS, at: [0, 1.28, -0.44] },
  { shape: rounded(0.52, 0.66, 0.34, 0.15, 4), color: JACKET, at: [0, 1.66, -0.36], turn: [0.16, 0, 0] },
  { shape: rounded(0.535, 0.07, 0.355, 0.03, 2), color: CREAM, at: [0, 1.58, -0.37], turn: [0.16, 0, 0] }, // Reflective band.
  { shape: rounded(0.34, 0.12, 0.28, 0.05, 2), color: DARK, at: [0, 1.99, -0.3], turn: [0.16, 0, 0] }, // Collar.
  ...pair((x) => [
    { shape: ball(0.14, 14), color: JACKET, at: [x * 0.28, 1.87, -0.31] } satisfies Part,
    limb([x * 0.29, 1.85, -0.3], [x * 0.41, 1.54, -0.02], 0.1, JACKET),
    limb([x * 0.41, 1.54, -0.02], [x * 0.45, 1.5, 0.4], 0.075, JACKET),
    { shape: ball(0.085, 12), color: DARK, at: [x * 0.46, 1.5, 0.48] } satisfies Part, // Gloves.
    limb([x * 0.15, 1.28, -0.38], [x * 0.23, 1.16, 0.16], 0.13, TROUSERS),
    limb([x * 0.23, 1.16, 0.16], [x * 0.2, 0.62, 0.26], 0.095, TROUSERS),
    { shape: rounded(0.15, 0.13, 0.34, 0.06, 3), color: "#f4f4f6", at: [x * 0.2, 0.49, 0.34] } satisfies Part, // Shoes.
  ]),
  { shape: tube(0.09, 0.16), color: "#b9805a", at: [0, 2.08, -0.24] },
]);
const helmet = () => paint([
  { shape: ball(0.27, 28), color: LIVERY, at: [0, 2.3, -0.2], size: [0.96, 1, 1.08] },
  { shape: ball(0.276, 28), color: CREAM, at: [0, 2.3, -0.2], size: [0.3, 1.005, 1.085] }, // Stripe over the top.
  { shape: ball(0.262, 24), color: "#161a24", at: [0, 2.28, -0.155], size: [0.93, 0.6, 1.02] }, // Visor.
  { shape: rounded(0.34, 0.1, 0.16, 0.05, 3), color: LIVERY, at: [0, 2.11, 0.02] }, // Chin bar.
]);

/** The app's own name, not Swiggy's logo. */
const boxPrint = () => drawn("delivery-box", 512, 320, (ctx) => {
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = '800 112px "Plus Jakarta Sans Variable", sans-serif';
  ctx.fillText("Swiggy", 256, 142);
  ctx.fillText("Campus", 256, 252);
});

interface Parts {
  body: BufferGeometry; steer: BufferGeometry; lamps: BufferGeometry; head: BufferGeometry; wheel: BufferGeometry; rider: BufferGeometry; helmet: BufferGeometry; print: BufferGeometry;
  gloss: Material; cloth: Material; glow: Material; decal: Material;
}
let parts: Parts | undefined;
const build = (): Parts => ({
  body: bodyPaint(), steer: steerPaint(), lamps: lampGlow(), head: headGlow(), wheel: wheel(), rider: rider(), helmet: helmet(), print: new PlaneGeometry(0.76, 0.475),
  gloss: new MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.05 }),
  cloth: new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
  glow: new MeshBasicMaterial({ vertexColors: true }),
  decal: new MeshBasicMaterial({ map: boxPrint(), transparent: true }),
});

export interface Scooter {
  root: Group;
  /** speed in world units a second; steer -1 left to 1 right. */
  animate(speed: number, steer: number, seconds: number): void;
}

/** A scooter and rider facing +z, about 2.6 units tall, standing on y = 0. Every copy shares its shapes. */
export function createScooter(): Scooter {
  const p = (parts ??= build());
  const root = new Group();
  const fork = new Group();
  fork.position.z = STEER_Z;
  const [rear, front] = WHEELS.map((z) => {
    const mesh = new Mesh(p.wheel, p.gloss);
    mesh.position.set(0, WHEEL_RADIUS, z);
    return mesh;
  }) as [Mesh, Mesh];
  front.position.z -= STEER_Z;
  fork.add(new Mesh(p.steer, p.gloss), new Mesh(p.head, p.glow), front);
  const print = new Mesh(p.print, p.decal);
  print.position.set(0, 1.63, -1.516);
  print.rotation.y = Math.PI;
  root.add(new Mesh(p.body, p.gloss), new Mesh(p.lamps, p.glow), new Mesh(p.rider, p.cloth), new Mesh(p.helmet, p.gloss), print, rear, fork);
  return {
    root,
    animate(speed, steer, seconds) {
      for (const w of [rear, front]) w.rotation.x += (speed * seconds) / WHEEL_RADIUS;
      fork.rotation.y += (-steer * 0.28 - fork.rotation.y) * (1 - Math.exp(-10 * seconds));
    },
  };
}
