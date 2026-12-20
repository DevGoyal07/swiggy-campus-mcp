import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput } from "maplibre-gl";
import { Camera, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, Scene, Vector3, WebGLRenderer } from "three";
import { toLngLat, type Rider, type Travel } from "../../lib/ride/city";
import { crown, groundQuad, paint, softSpot, tube } from "../../lib/scene/geometry";
import { createScooter } from "../../lib/scene/scooter";
import { createWalker } from "../../lib/scene/walker";

/** Model units to metres. Far larger than life, so the rider reads clearly among real streets. */
const SIZE = { DRIVE: 4.4, WALK: 4.6 };
const MAX_TREES = 900;
const GREENS = ["#7fa348", "#93b453", "#6c9442", "#a5b95a"].map((c) => new Color(c));
const TREE_RANGE = 400;
/** Trees are chosen again once the rider has moved this far. */
const REPLANT = 60;
/** Model space (+y up, facing +z) to map space (x east, y south, z up), facing north. */
const FACING_NORTH = new Matrix4().set(-1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);

export interface Avatar {
  /** Goes under the map's labels. */
  trees: CustomLayerInterface;
  /** Goes on top of everything. */
  rider: CustomLayerInterface;
  pose(rider: Rider, travel: Travel, steer: number, seconds: number, calm: boolean): void;
}

/** Trees around the rider, in metres from them. */
function createGrove(trees: number[]) {
  const trunks = new InstancedMesh(paint([{ shape: tube(0.13, 1, 6), color: "#a98a6a", at: [0, 0.5, 0] }]), new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), MAX_TREES);
  const crowns = new InstancedMesh(crown(2).scale(1.15, 1.15, 1.15).translate(0, 1.5, 0), new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), MAX_TREES);
  const group = new Group();
  group.add(trunks, crowns);
  for (const m of [trunks, crowns]) m.frustumCulled = false;
  const dummy = new Object3D();
  const centre = { x: Infinity, y: Infinity };
  return {
    group,
    follow(rider: Rider) {
      if (Math.hypot(rider.x - centre.x, rider.y - centre.y) < REPLANT) return centre;
      [centre.x, centre.y] = [rider.x, rider.y];
      let n = 0;
      for (let i = 0; i < trees.length && n < MAX_TREES; i += 3) {
        const [dx, dy] = [trees[i]! - centre.x, trees[i + 1]! - centre.y];
        if (dx * dx + dy * dy > TREE_RANGE * TREE_RANGE) continue;
        const size = trees[i + 2]! * 4.2;
        dummy.position.set(-dx, 0, dy);
        dummy.rotation.y = i;
        dummy.scale.setScalar(size);
        dummy.updateMatrix();
        trunks.setMatrixAt(n, dummy.matrix);
        crowns.setColorAt(n, GREENS[i % GREENS.length]!);
        crowns.setMatrixAt(n++, dummy.matrix);
      }
      for (const m of [trunks, crowns]) {
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
      }
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      return centre;
    },
  };
}

/** The rider and the trees, drawn by three.js straight into the map's own canvas. */
export function createAvatar(trees: number[]): Avatar {
  const scene = new Scene();
  const woods = new Scene();
  const grove = createGrove(trees);
  const camera = new Camera();
  const turn = new Group();
  const lean = new Group();
  const scooter = createScooter();
  const walker = createWalker();
  const shadow = new Mesh(groundQuad(), new MeshBasicMaterial({ map: softSpot(), color: "#2a1508", transparent: true, opacity: 0.6, depthWrite: false }));
  shadow.position.y = 0.02;
  lean.add(scooter.root, walker.root);
  turn.add(shadow, lean);
  const key = new DirectionalLight("#ffd2a0", 2.6);
  key.position.set(-4, 7, -5);
  const rim = new DirectionalLight("#ff9c6b", 1.2);
  rim.position.set(5, 4, 4);
  const sky = new HemisphereLight("#fff0dc", "#b98a66", 1.9);
  scene.add(turn, key, rim, sky);
  woods.add(grove.group, key.clone(), sky.clone());

  const place = new Matrix4();
  const ground = new Matrix4();
  /** Puts a model at a spot on the map, with one model unit being this many metres. */
  const stand = (m: Matrix4, spot: { x: number; y: number }, metres: number) => {
    const at = MercatorCoordinate.fromLngLat(toLngLat(spot));
    const scale = at.meterInMercatorCoordinateUnits() * metres;
    m.makeTranslation(at.x, at.y, at.z).scale(new Vector3(scale, scale, scale)).multiply(FACING_NORTH);
  };
  let renderer: WebGLRenderer | null = null;
  const layer = (id: string, draw: (renderer: WebGLRenderer) => void, model: Matrix4): CustomLayerInterface => ({
    id,
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      if (renderer) return; // Both layers share one.
      renderer = new WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true });
      renderer.autoClear = false;
    },
    onRemove() {
      renderer = null; // The canvas and its context belong to the map.
    },
    render(_gl, { defaultProjectionData }: CustomRenderMethodInput) {
      if (!renderer) return;
      camera.projectionMatrix.fromArray(defaultProjectionData.mainMatrix as unknown as number[]).multiply(model);
      renderer.resetState();
      draw(renderer);
    },
  });
  return {
    trees: layer("trees", (r) => r.render(woods, camera), ground),
    rider: layer("rider", (r) => {
      r.clearDepth(); // Never hidden behind a building.
      r.render(scene, camera);
    }, place),
    pose(rider, travel, steer, seconds, calm) {
      const driving = travel === "DRIVE";
      scooter.root.visible = driving;
      walker.root.visible = !driving;
      shadow.scale.set(driving ? 2.1 : 1.5, 1, driving ? 4 : 1.5);
      turn.rotation.y = -rider.heading;
      lean.rotation.z = MathUtils.damp(lean.rotation.z, calm || !driving ? 0 : steer * Math.min(1, Math.abs(rider.speed) / 25) * 0.34, 8, seconds);
      if (driving) scooter.animate(rider.speed / SIZE.DRIVE, steer, seconds);
      else walker.animate(rider.speed / SIZE.WALK, seconds);
      stand(place, rider, SIZE[travel]);
      stand(ground, grove.follow(rider), 1);
    },
  };
}
