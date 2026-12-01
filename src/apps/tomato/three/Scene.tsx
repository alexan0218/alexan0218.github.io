import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useWindowVisible } from '@/os/windows/visibility';
import * as THREE from 'three';
import type { Growth, Session } from '../model';
import { Jar, type HarvestJob } from './Jar';
import { ATTACH, Vine } from './Vine';
import { topOf } from './geometry';

export interface Layout {
  vine: THREE.Vector3 | null;
  jar: THREE.Vector3;
  /** Width and height (scene units) the camera must fit. */
  fitW: number;
  fitH: number;
  lookY: number;
}

export function layoutFor(aspect: number, withVine: boolean): Layout {
  if (!withVine) return { vine: null, jar: new THREE.Vector3(0, 0, 0), fitW: 2.3, fitH: 2.2, lookY: 0.78 };
  if (aspect >= 1.15) return { vine: new THREE.Vector3(-1.35, 0, -0.1), jar: new THREE.Vector3(0.85, 0, 0), fitW: 3.7, fitH: 3.0, lookY: 1.1 };
  return { vine: new THREE.Vector3(-0.95, 0, -0.25), jar: new THREE.Vector3(0.55, 0, 0.1), fitW: 2.8, fitH: 3.0, lookY: 1.1 };
}

export interface Insets {
  left: number;
  right: number;
  bottom: number;
}

/** Frame the scene inside the part of the canvas not covered by UI panels (insets, in px). */
function CameraRig({ layout, insets }: { layout: Layout; insets: Insets }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const w = Math.max(1, size.width);
    const h = Math.max(1, size.height);
    const ew = Math.max(120, w - insets.left - insets.right);
    const eh = Math.max(120, h - insets.bottom);
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    // Visible height at distance d is 2·d·t for the full canvas; the content must fit the free part.
    const d = Math.max((layout.fitH * h) / eh / (2 * t), (layout.fitW * h) / ew / (2 * t)) + 0.6;
    const cx = layout.vine ? (layout.vine.x + layout.jar.x) / 2 + 0.1 : layout.jar.x;
    cam.position.set(cx, layout.lookY + d * 0.16, d);
    cam.lookAt(cx, layout.lookY, 0);
    cam.setViewOffset(w, h, (insets.right - insets.left) / 2, insets.bottom / 2, w, h);
    cam.updateProjectionMatrix();
  }, [camera, size, layout, insets]);
  return null;
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[-3, 5, 3]} intensity={2.2} color="#fff3e2" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005}>
        <orthographicCamera attach="shadow-camera" args={[-3, 3, 3, -3, 0.5, 15]} />
      </directionalLight>
      <pointLight position={[2.5, 1.5, -2]} intensity={6} color="#ffb23e" distance={8} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.5} position={[0, 4, 2]} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#ffcf8a" position={[-4, 1.5, 0]} rotation-y={Math.PI / 2} scale={[4, 1.2, 1]} />
        <Lightformer form="rect" intensity={1} color="#9ec5ff" position={[4, 1, -1]} rotation-y={-Math.PI / 2} scale={[4, 1, 1]} />
        <Lightformer form="ring" intensity={1.2} position={[0, 1, -5]} scale={2} />
      </Environment>
    </>
  );
}

export interface SceneProps {
  aspect: number;
  insets: Insets;
  showVine: boolean;
  fruit: { growth: Growth; seed: number } | null;
  jarSessions: Session[];
  harvest: Session | null;
  interactive: boolean;
  tilt: { beta: number; gamma: number } | null;
  onHarvested?: (id: string) => void;
  onInteract?: () => void;
  children?: ReactNode;
}

export function Scene({ aspect, insets, showVine, fruit, jarSessions, harvest, interactive, tilt, onHarvested, onInteract }: SceneProps) {
  // Pause rendering and physics while the window is in the background.
  const visible = useWindowVisible();
  const layout = useMemo(() => layoutFor(aspect, showVine), [aspect, showVine]);
  const job = useMemo<HarvestJob | null>(() => {
    if (!harvest) return null;
    const vine = layout.vine ?? new THREE.Vector3(-1.2, 0, 0);
    const from = vine.clone().add(ATTACH).add(new THREE.Vector3(0, -topOf(harvest.seed) * harvest.radius - 0.02, 0));
    return { session: harvest, from };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [harvest?.id]);
  const [flying, setFlying] = useState<string | null>(null);

  return (
    <Canvas frameloop={visible ? 'always' : 'never'} shadows dpr={[1, 1.5]} camera={{ fov: 32, near: 0.1, far: 50, position: [0, 1.5, 7] }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}>
      <CameraRig layout={layout} insets={insets} />
      <Lights />
      <Suspense fallback={null}>
        <Physics gravity={[0, -22, 0]} timeStep={1 / 90}>
          <Jar base={layout.jar} sessions={jarSessions} harvest={job} interactive={interactive} tilt={tilt} onHarvested={onHarvested} onHarvestStart={() => setFlying(harvest?.id ?? null)} onInteract={onInteract} />
        </Physics>
      </Suspense>
      {layout.vine && (
        <group position={layout.vine}>
          <Vine growth={fruit?.growth ?? null} seed={fruit?.seed ?? 1} hideFruit={!!harvest && flying === harvest.id} />
        </group>
      )}
      <ContactShadows position={[0, -0.001, 0]} opacity={0.55} scale={9} blur={2.4} far={3} resolution={512} color="#000000" />
    </Canvas>
  );
}
