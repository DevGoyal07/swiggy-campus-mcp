import { BoxGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute, IcosahedronGeometry, Matrix4, PlaneGeometry, Quaternion, SphereGeometry, SRGBColorSpace, Vector3, type BufferGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type V3 = [number, number, number];
export interface Part {
  shape: BufferGeometry;
  color: string;
  at?: V3;
  turn?: V3;
  size?: V3 | number;
  /** Above 1 glows once bloom is applied. */
  glow?: number;
}

/** Joins coloured shapes into one geometry, so a detailed object is a single draw call. */
export function paint(parts: Part[]): BufferGeometry {
  const tint = new Color();
  const ready = parts.map(({ shape, color, at = [0, 0, 0], turn = [0, 0, 0], size = 1, glow = 1 }) => {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    const scale = typeof size === "number" ? new Vector3(size, size, size) : new Vector3(...size);
    g.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), scale));
    tint.set(color).multiplyScalar(glow);
    const count = g.getAttribute("position").count;
    g.setAttribute("color", new Float32BufferAttribute(Array.from({ length: count }, () => [tint.r, tint.g, tint.b]).flat(), 3));
    return g;
  });
  return mergeGeometries(ready);
}

/** Darkens a geometry toward its base: a baked stand-in for ambient shadow. */
export function shadeBase(g: BufferGeometry, from: number, to: number, darkest = 0.62): BufferGeometry {
  const position = g.getAttribute("position");
  const had = g.getAttribute("color");
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, Math.max(0, (position.getY(i) - from) / (to - from)));
    const k = darkest + (1 - darkest) * Math.sqrt(t);
    for (let c = 0; c < 3; c++) colors[i * 3 + c] = (had ? had.getComponent(i, c) : 1) * k;
  }
  g.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return g;
}

export const rounded = (w: number, h: number, d: number, r: number, segments = 2) => new RoundedBoxGeometry(w, h, d, segments, r);
export const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
export const ball = (r: number, detail = 16) => new SphereGeometry(r, detail, Math.round(detail * 0.75));
export const tube = (r: number, length: number, sides = 12, top = r) => new CylinderGeometry(top, r, length, sides);
export const cone = (r: number, h: number, sides = 20) => new ConeGeometry(r, h, sides);

/** A rounded limb between two points. */
export function limb(from: V3, to: V3, r: number, color: string): Part {
  const a = new Vector3(...from);
  const along = new Vector3(...to).sub(a);
  const length = along.length();
  const turn = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize()));
  const mid = a.addScaledVector(along, 0.5);
  return { shape: new CapsuleGeometry(r, length, 4, 10), color, at: [mid.x, mid.y, mid.z], turn: [turn.x, turn.y, turn.z] };
}

/** A leafy crown of two or three overlapping lumps, lit from above. One unit tall and wide, centred at 0. */
export function crown(lumps: 2 | 3): BufferGeometry {
  const lump = new IcosahedronGeometry(0.62, 1);
  const parts: Part[] = [
    { shape: lump, color: "#ffffff", at: [0, 0.2, 0] },
    { shape: lump, color: "#ffffff", at: [0.46, -0.16, 0.2], size: 0.78 },
    { shape: lump, color: "#ffffff", at: [-0.38, -0.12, -0.32], size: 0.84 },
  ];
  return shadeBase(paint(parts.slice(0, lumps)), -0.8, 0.8, 0.5);
}

/** A building block with softened edges and a darker foot. One unit in every direction, centred at 0. */
export const block = () => shadeBase(rounded(1, 1, 1, 0.03, 1), -0.5, 0.15, 0.55);

/** Flat on the ground, one unit wide. */
export function groundQuad(): BufferGeometry {
  return new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
}
export const groundDisc = (r: number) => new CircleGeometry(r, 40).rotateX(-Math.PI / 2);

const textures = new Map<string, CanvasTexture>();
/** Textures are drawn in code, so there is nothing to download. Each is made once. */
export function drawn(key: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  let texture = textures.get(key);
  if (!texture) {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [width, height];
    draw(canvas.getContext("2d")!);
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    textures.set(key, texture);
  }
  return texture;
}

/** A soft round spot: a contact shadow when tinted black, a pool of light when tinted warm. */
export const softSpot = () => drawn("spot", 128, 128, (ctx) => {
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [stop, alpha] of [[0, 1], [0.35, 0.72], [0.7, 0.22], [1, 0]] as const) fade.addColorStop(stop, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
});

const FONT = '"Plus Jakarta Sans Variable", sans-serif';
/** Bold sign lettering, shrunk to fit. */
export function sign(text: string, background: string, color = "#ffffff"): CanvasTexture {
  return drawn(`sign:${text}:${background}`, 1024, 208, (ctx) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 1024, 208);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 132;
    do ctx.font = `800 ${size}px ${FONT}`;
    while (ctx.measureText(text).width > 930 && (size -= 4) > 40);
    ctx.fillText(text, 512, 112);
  });
}
