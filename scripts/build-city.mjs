// Prepares City Ride's offline files in public/city from a Protomaps extract.
// 1. pmtiles extract https://build.protomaps.com/<date>.pmtiles area.pmtiles --bbox=80.19,12.93,80.29,13.035 --maxzoom=15
// 2. node scripts/build-city.mjs area.pmtiles
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import { PMTiles } from "pmtiles";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/build-city.mjs <area.pmtiles>");
const root = resolve(import.meta.dirname, "..");
const out = join(root, "public/city");
const city = JSON.parse(readFileSync(join(root, "data/seed/city-ride.json"), "utf8"));
mkdirSync(out, { recursive: true });

const file = readFileSync(source);
const archive = new PMTiles({ getKey: () => "area", getBytes: async (at, length) => ({ data: new Uint8Array(file.subarray(at, at + length)).buffer }) });

const Z = 15;
const N = 2 ** Z;
const tileX = (lng) => Math.floor(((lng + 180) / 360) * N);
const tileY = (lat) => Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * N);
const { west, south, east, north } = city.bounds;
const [lng0, lat0] = city.origin;
const perLng = 111_320 * Math.cos((lat0 * Math.PI) / 180);
const meters = ([lng, lat]) => [Math.round((lng - lng0) * perLng * 10) / 10, Math.round((lat - lat0) * 110_574 * 10) / 10];

/** How far a vehicle may stray from the centre line, in metres. Paths and railways are left out: scooters stay on streets. */
const HALF_WIDTH = { primary: 9, trunk: 9, secondary: 8, tertiary: 6 };
const lines = [];
/** Decorative trees: thick where the map says campus, park or forest, thin elsewhere, never on a street, building or water. */
const trees = [];
const GREEN = new Set(["university", "park", "national_park", "nature_reserve", "forest", "wood", "garden", "protected_area", "golf_course"]);
const TREE_GAP = 66; // Tile units, about 19 metres.
const inside = ([x, y], rings) => {
  let odd = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i].y > y !== ring[j].y > y && x < ((ring[j].x - ring[i].x) * (y - ring[i].y)) / (ring[j].y - ring[i].y) + ring[i].x) odd = !odd;
  return odd;
};
const toSegment = ([x, y], a, b) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
};
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // The same trees on every build.
function plant(layers, x, y) {
  const shapes = (name, keep = () => true) => Array.from({ length: layers[name]?.length ?? 0 }, (_, i) => layers[name].feature(i)).filter(keep).map((f) => {
    const rings = f.loadGeometry();
    const all = rings.flat();
    return { rings, x0: Math.min(...all.map((p) => p.x)) - 40, x1: Math.max(...all.map((p) => p.x)) + 40, y0: Math.min(...all.map((p) => p.y)) - 40, y1: Math.max(...all.map((p) => p.y)) + 40 };
  });
  const near = (list, p) => list.filter((s) => p[0] > s.x0 && p[0] < s.x1 && p[1] > s.y0 && p[1] < s.y1);
  const green = shapes("landuse", (f) => GREEN.has(f.properties.kind));
  const blocked = [...shapes("buildings"), ...shapes("water", (f) => f.type === 3), ...shapes("landuse", (f) => ["pitch", "beach", "sand"].includes(f.properties.kind))];
  const roads = shapes("roads");
  for (let gx = 0; gx < 4096; gx += TREE_GAP) {
    for (let gy = 0; gy < 4096; gy += TREE_GAP) {
      const p = [gx + random() * TREE_GAP, gy + random() * TREE_GAP];
      const [luck, size] = [random(), random()];
      if (p[0] >= 4096 || p[1] >= 4096) continue;
      if (luck > (near(green, p).some((s) => inside(p, s.rings)) ? 0.8 : 0.12)) continue;
      if (near(blocked, p).some((s) => inside(p, s.rings))) continue;
      if (near(roads, p).some((s) => s.rings.some((r) => r.slice(1).some((b, i) => toSegment(p, r[i], b) < 46)))) continue;
      const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + p[1] / 4096)) / N))) * 180) / Math.PI;
      const at = meters([((x + p[0] / 4096) / N) * 360 - 180, lat]);
      trees.push(Math.round(at[0]), Math.round(at[1]), Math.round((0.75 + size * 0.6) * 100) / 100);
    }
  }
}
for (let x = tileX(west); x <= tileX(east); x++) {
  for (let y = tileY(north); y <= tileY(south); y++) {
    const tile = await archive.getZxy(Z, x, y);
    if (!tile) continue;
    const { layers } = new VectorTile(new PbfReader(new Uint8Array(tile.data)));
    plant(layers, x, y);
    const { roads } = layers;
    for (let i = 0; i < (roads?.length ?? 0); i++) {
      const feature = roads.feature(i);
      const { kind, kind_detail: detail } = feature.properties;
      if (!["highway", "major_road", "minor_road"].includes(kind) && detail !== "living_street") continue;
      const { type, coordinates } = feature.toGeoJSON(x, y, Z).geometry;
      for (const line of type === "LineString" ? [coordinates] : coordinates) lines.push([HALF_WIDTH[detail] ?? 4.5, ...line.flatMap(meters)]);
    }
  }
}

writeFileSync(join(out, "roads.json"), JSON.stringify({ lines, trees }));
// Main streets only, for the small overview. y is flipped because SVG counts downwards.
const [x0, y0] = meters([west, south]);
const [x1, y1] = meters([east, north]);
const main = lines.filter(([half]) => half >= 6).map(([, ...p]) => "M" + p.map((v, i) => Math.round(i % 2 ? -v : v)).join(" ")).join("");
writeFileSync(join(out, "overview.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${-y1} ${x1 - x0} ${y1 - y0}"><path d="${main}" fill="none" stroke="#fff8ec" stroke-width="48" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
copyFileSync(source, join(out, "chennai.pmtiles"));
// Must match the installed maplibre-gl; run this again after updating it.
copyFileSync(join(root, "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs"), join(out, "maplibre-gl-worker.mjs"));
console.log(`${lines.length} streets, ${trees.length / 3} trees, ${(file.length / 1e6).toFixed(1)} MB of map`);
