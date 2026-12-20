import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { BackSide, Color, HalfFloatType, NeutralToneMapping, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget } from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export const HAZE = "#eaa27c";
const SUN = new Vector3(-0.42, 0.13, -1).normalize();

/** Dusk sky: drawn around the camera, so it never needs to fit inside the view distance. */
function Sky() {
  const material = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { haze: { value: new Color(HAZE) }, glow: { value: new Color("#ffb45e") }, mid: { value: new Color("#c5748b") }, top: { value: new Color("#39407c") }, sun: { value: SUN } },
    vertexShader: "varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }",
    fragmentShader: `varying vec3 d; uniform vec3 haze, glow, mid, top, sun;
      void main() {
        vec3 v = normalize(d);
        float h = max(v.y, 0.0), s = max(dot(v, sun), 0.0);
        vec3 c = mix(haze, mid, smoothstep(0.02, 0.3, h));
        c = mix(c, top, smoothstep(0.18, 0.75, h));
        float bands = sin(v.y * 46.0 + sin(v.x * 5.0 + v.z * 3.0) * 1.6) * sin(v.x * 7.0 - v.z * 4.0);
        c += glow * 0.10 * smoothstep(0.45, 1.0, bands) * smoothstep(0.05, 0.16, h) * (1.0 - smoothstep(0.3, 0.55, h));
        c += glow * (0.55 * pow(s, 7.0) + 0.5 * pow(s, 60.0)) + vec3(1.7, 1.25, 0.8) * smoothstep(0.9975, 0.9988, s);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh material={material} frustumCulled={false} renderOrder={-1}><sphereGeometry args={[1, 32, 20]} /></mesh>;
}

/** Bright lamps and the sun bleed a little light. Also keeps the render statistics for the whole frame, not only the last pass. */
function Grade() {
  const { gl, scene, camera, size } = useThree();
  const composer = useMemo(() => {
    const made = new EffectComposer(gl, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
    made.addPass(new RenderPass(scene, camera));
    made.addPass(new UnrealBloomPass(new Vector2(1, 1), 0.32, 0.55, 1.15));
    made.addPass(new OutputPass());
    return made;
  }, [gl, scene, camera]);
  useEffect(() => {
    const before = { toneMapping: gl.toneMapping, exposure: gl.toneMappingExposure, autoReset: gl.info.autoReset };
    gl.toneMapping = NeutralToneMapping;
    gl.toneMappingExposure = 1.04;
    gl.info.autoReset = false;
    return () => {
      gl.toneMapping = before.toneMapping;
      gl.toneMappingExposure = before.exposure;
      gl.info.autoReset = before.autoReset;
      composer.passes.forEach((pass) => pass.dispose());
      composer.dispose();
    };
  }, [composer, gl]);
  useEffect(() => {
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size]);
  useFrame((_, delta) => {
    gl.info.reset();
    composer.render(delta);
  }, 1); // Above 0, this replaces the default render.
  return null;
}

/** Warm dusk light, haze and grade for RIDE. No shadow maps: contact shadows are painted on the ground. */
export function Atmosphere() {
  return (
    <>
      <fog attach="fog" args={[HAZE, 45, 225]} />
      <Sky />
      <hemisphereLight args={["#ffd9c4", "#6b6f86", 1.75]} />
      <directionalLight position={[-34, 46, 60]} color="#ffdcb4" intensity={2.1} />
      <directionalLight position={[-42, 16, -90]} color="#ff9a5c" intensity={0.95} />
      {/* Soft panels reflected in the scooter's paint. Rendered once. */}
      <Environment frames={1} resolution={64} environmentIntensity={0.55}>
        <color attach="background" args={["#7c6a80"]} />
        <Lightformer position={[0, 6, 2]} rotation-x={Math.PI / 2} scale={[9, 9, 1]} color="#ffe6d0" intensity={1.6} />
        <Lightformer position={[-5, 1.5, -5]} scale={[9, 2, 1]} color="#ff9b52" intensity={3} />
        <Lightformer position={[4, 2, 6]} rotation-y={Math.PI} scale={[6, 3, 1]} color="#b9c4ff" intensity={0.9} />
      </Environment>
      <Grade />
    </>
  );
}
