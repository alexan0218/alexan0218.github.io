import { Canvas, useThree } from '@react-three/fiber';
import { Environment, Lightformer, MeshReflectorMaterial } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useWindowVisible } from '@/os/windows/visibility';
import * as THREE from 'three';
import { TONE_MAPPING } from './grade';
import type { Growth, Session } from '../model';
import { Jar, type HarvestJob } from './Jar';
import { tomatoShape } from './lowpoly';
import { blobMat, wallMaterial, woodTexture } from './materials';
import { awake } from './pace';
import { ATTACH, Plant } from './Plant';

/** The back of the desk, where the wall starts. */
export const WALL_Z = -2.7;
/** Camera fitted to the reference render (lab/fit-camera.mjs): lens, and how far it looks down. */
const FOV = 26;
const ELEVATION = THREE.MathUtils.degToRad(12);

export interface Layout {
  plant: THREE.Vector3 | null;
  jar: THREE.Vector3;
  /** Point the camera looks at, and the width × height (scene units, at that depth) it has to show. */
  target: THREE.Vector3;
  view: [number, number];
}

export function layoutFor(aspect: number, withPlant: boolean): Layout {
  if (!withPlant) return { plant: null, jar: new THREE.Vector3(0, 0, 0), target: new THREE.Vector3(0, 1.0, 0), view: [2.4, 2.85] };
  // Side by side, as in the reference render; in a tall window the jar steps forward to make room.
  if (aspect >= 0.95) return { plant: new THREE.Vector3(-0.83, 0, 0), jar: new THREE.Vector3(0.84, 0, 0), target: new THREE.Vector3(0.013, 1.19, 0), view: [3.7, 3.36] };
  return { plant: new THREE.Vector3(-0.6, 0, -0.4), jar: new THREE.Vector3(0.62, 0, 0.32), target: new THREE.Vector3(0, 1.22, 0), view: [3.2, 3.45] };
}

function CameraRig({ layout }: { layout: Layout }) {
  const { camera, size, invalidate } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = Math.max(1, size.width) / Math.max(1, size.height);
    const [vw, vh] = layout.view;
    const t = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const d = Math.max(vh / (2 * t), vw / (2 * t * aspect));
    const target = layout.target;
    cam.fov = FOV;
    cam.position.set(target.x, target.y + d * Math.sin(ELEVATION), target.z + d * Math.cos(ELEVATION));
    cam.lookAt(target);
    cam.updateProjectionMatrix();
    invalidate();
  }, [camera, size, layout, invalidate]);
  return null;
}

/** Draws at half rate while idle and at full rate while something moves (see pace.ts). Nothing while hidden. */
function Pace({ visible }: { visible: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!visible) return;
    let raf = 0;
    let n = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (awake() || n++ % 2 === 0) invalidate();
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [visible, invalidate]);
  return null;
}

/** A dark studio: a walnut desk that reflects softly, and a wall that falls off into shadow. */
export function Room({ reflect = true }: { reflect?: boolean }) {
  const wood = useMemo(() => {
    const t = woodTexture();
    t.repeat.set(2.2, 1.4);
    return t;
  }, []);
  const wall = useMemo(() => wallMaterial(), []);
  useEffect(() => () => wood.dispose(), [wood]);
  const depth = 9;
  return (
    <>
      <mesh material={wall} position={[0, 5, WALL_Z]}>
        <planeGeometry args={[30, 12]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, WALL_Z + depth / 2]} receiveShadow>
        <planeGeometry args={[30, depth]} />
        {reflect ? (
          <MeshReflectorMaterial
            map={wood}
            color="#b8aaa0"
            roughness={0.55}
            metalness={0}
            blur={[260, 90]}
            resolution={512}
            mixBlur={0.85}
            mixStrength={2.4}
            mixContrast={1}
            depthScale={1.1}
            minDepthThreshold={0.35}
            maxDepthThreshold={1.3}
            mirror={0}
          />
        ) : (
          <meshStandardMaterial map={wood} color="#b9a596" roughness={0.62} />
        )}
      </mesh>
    </>
  );
}

function SpotLight() {
  const [target] = useState(() => {
    const o = new THREE.Object3D();
    o.position.set(1.2, 0, 0.8);
    return o;
  });
  return (
    <>
      <primitive object={target} />
      <spotLight position={[3.6, 5, 2.6]} target={target} angle={0.55} penumbra={1} intensity={30} decay={1.6} distance={0} color="#ffe9d2" />
    </>
  );
}

export function Lights({ shadows = true }: { shadows?: boolean }) {
  return (
    <>
      <hemisphereLight args={['#d9dde3', '#3a2416', 0.14]} />
      {/* Warm key from the upper right, as in the reference: lit facets bright, the left sides in deep shade. */}
      <directionalLight position={[5, 4.2, 1.7]} intensity={2.3} color="#fff2e2" castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.02}>
        <orthographicCamera attach="shadow-camera" args={[-2.8, 2.8, 3.2, -1, 0.5, 14]} />
      </directionalLight>
      {/* A soft pool of light on the desk around the objects, brighter toward the right. */}
      <SpotLight />
      {/* A dim fill from the left, and a warm rim from behind for the leaf edges and the glass. */}
      <directionalLight position={[-3.5, 2.2, 2.6]} intensity={0.16} color="#e8ecf2" />
      <directionalLight position={[-1.5, 3.5, -3]} intensity={0.9} color="#ffd9b0" />
      {/* Reflections only need a few bright shapes: a softbox overhead, a window strip on each side, a card in front. */}
      <Environment resolution={256} frames={1} environmentIntensity={0.38}>
        <Lightformer form="rect" intensity={2.2} position={[0, 5, 2]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.6} color="#fff3e6" position={[-5, 2, 1]} scale={[3, 2.4, 1]} />
        <Lightformer form="rect" intensity={4} position={[5, 2.5, 0.5]} scale={[0.7, 4, 1]} />
        <Lightformer form="rect" intensity={3.2} position={[4.4, 3.8, 1.4]} scale={[2, 1.5, 1]} />
        <Lightformer form="rect" intensity={3} position={[4, 3.5, -2.5]} scale={[1.4, 1.2, 1]} />
        <Lightformer form="rect" intensity={1.2} position={[-3, 4, -3]} scale={[2, 1, 1]} />
        <Lightformer form="rect" intensity={0.8} position={[-2, 0.8, 4]} scale={[1.5, 0.8, 1]} />
        <Lightformer form="rect" intensity={0.5} position={[0, 1, 6]} scale={[6, 1, 1]} />
        {/* Warm bounce off the desk, so undersides aren't black. */}
        <Lightformer form="rect" intensity={0.7} color="#8a5a38" position={[0, -3, 1]} scale={[8, 8, 1]} />
      </Environment>
    </>
  );
}

export interface SceneProps {
  aspect: number;
  showPlant: boolean;
  fruit: { growth: Growth | null; seed: number };
  jarSessions: Session[];
  harvest: Session | null;
  interactive: boolean;
  tilt: { beta: number; gamma: number } | null;
  onHarvested?: (id: string) => void;
  onInteract?: () => void;
  children?: ReactNode;
}

export function Scene({ aspect, showPlant, fruit, jarSessions, harvest, interactive, tilt, onHarvested, onInteract }: SceneProps) {
  // Stop drawing and simulating while the window is in the background.
  const visible = useWindowVisible();
  const layout = useMemo(() => layoutFor(aspect, showPlant), [aspect, showPlant]);
  const job = useMemo<HarvestJob | null>(() => {
    if (!harvest) return null;
    const plant = layout.plant ?? new THREE.Vector3(-1.2, 0, 0);
    const from = plant.clone().add(ATTACH).add(new THREE.Vector3(0, -tomatoShape(harvest.seed).top * harvest.radius, 0));
    return { session: harvest, from };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harvest?.id]);
  const [flying, setFlying] = useState<string | null>(null);
  const potShadow = useMemo(() => blobMat(0.18), []);
  const dpr = Math.min(1.5, typeof window === 'undefined' ? 1 : window.devicePixelRatio);

  return (
    <Canvas
      frameloop="demand"
      shadows="percentage"
      dpr={dpr}
      camera={{ fov: FOV, near: 0.1, far: 60, position: [0, 2, 8] }}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: TONE_MAPPING, toneMappingExposure: 1 }}
    >
      <Pace visible={visible} />
      <CameraRig layout={layout} />
      <Lights />
      <Room />
      <Suspense fallback={null}>
        <Physics gravity={[0, -22, 0]} timeStep={1 / 90} paused={!visible}>
          <Jar
            base={layout.jar}
            sessions={jarSessions}
            harvest={job}
            interactive={interactive}
            tilt={tilt}
            onHarvested={onHarvested}
            onHarvestStart={() => setFlying(harvest?.id ?? null)}
            onInteract={onInteract}
          />
        </Physics>
      </Suspense>
      {layout.plant && (
        <group position={layout.plant}>
          <mesh material={potShadow} rotation={[-Math.PI / 2, 0, 0]} position={[0.05, 0.004, -0.02]} scale={[1.15, 1.0, 1]}>
            <planeGeometry />
          </mesh>
          <Plant growth={fruit.growth} seed={fruit.seed} hideFruit={!!harvest && flying === harvest.id} />
        </group>
      )}
    </Canvas>
  );
}
