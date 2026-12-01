import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { Growth } from '../model';
import { color, facet, flowerGeometry, leafGeometry, merge, polyTube, potGeometry, soilGeometry, stakeGeometry, tieGeometry, tomatoShape, vary, type LeafSpec, type Rand } from './lowpoly';
import { flowerMat, plantMat, potMat, soilMat, woodMat } from './materials';
import { TomatoMesh } from './TomatoMesh';

type P = [number, number, number];
const v = (p: P) => new THREE.Vector3(...p);

/** The plant, in pot space (origin at the bottom center of the pot). Traced from the reference render. */
const STEM: P[] = [
  [0.04, 0.7, 0.02],
  [0.05, 0.85, 0.03],
  [0.08, 1.03, 0.04],
  [0.05, 1.27, 0.03],
  [-0.01, 1.46, 0.02],
  [0.07, 1.71, 0.04],
  [0.17, 1.88, 0.06],
  [0.11, 2.0, 0.03],
  [-0.01, 2.15, 0.01],
  [0.01, 2.32, 0.0],
  [0.08, 2.45, 0.02],
  [0.05, 2.6, 0.0],
];
const STEM_R = [0.056, 0.054, 0.051, 0.048, 0.045, 0.041, 0.037, 0.033, 0.03, 0.026, 0.022, 0.017];

/** Side branches: a short run of stem from a node to where a leaf (or the fruit) starts. */
const BRANCHES: P[][] = [
  [[0.08, 1.03, 0.04], [0.15, 1.1, 0.06], [0.2, 1.14, 0.07]],
  [[-0.01, 1.46, 0.02], [-0.1, 1.4, 0.07], [-0.2, 1.34, 0.1], [-0.3, 1.29, 0.11]],
  [[-0.01, 1.46, 0.02], [-0.12, 1.5, -0.06], [-0.26, 1.48, -0.12]],
  [[-0.01, 1.46, 0.02], [-0.08, 1.38, 0.0], [-0.12, 1.32, 0.02]],
  [[0.17, 1.88, 0.06], [0.24, 1.94, 0.05], [0.3, 1.97, 0.04]],
  [[-0.01, 2.15, 0.01], [-0.12, 2.15, 0.06], [-0.22, 2.13, 0.08]],
  [[-0.01, 2.15, 0.01], [0.06, 2.2, 0.06], [0.14, 2.22, 0.1]],
  [[0.08, 2.45, 0.02], [0.11, 2.49, 0.03]],
];

/** Where the fruit's stalk ends (the top of the calyx). */
export const ATTACH = new THREE.Vector3(0.37, 1.72, 0.09);
const PEDICEL: P[] = [[0.17, 1.88, 0.06], [0.25, 1.86, 0.07], [0.32, 1.81, 0.08], [0.37, 1.72, 0.09]];

const LEAVES: LeafSpec[] = [
  { base: [0.2, 1.14, 0.07], tip: [0.55, 0.98, 0.16], roll: 0.85, size: 1.0, seed: 11 },
  { base: [-0.3, 1.29, 0.11], tip: [-0.76, 0.85, 0.2], roll: -0.8, size: 1.21, seed: 23 },
  { base: [-0.26, 1.48, -0.12], tip: [-0.69, 1.5, -0.05], roll: -0.9, size: 1.0, seed: 37 },
  { base: [-0.12, 1.32, 0.02], tip: [-0.22, 1.02, 0.12], roll: 1.0, size: 0.63, pairs: 1, seed: 43 },
  { base: [0.3, 1.97, 0.04], tip: [0.79, 1.75, 0.12], roll: 0.85, size: 1.11, seed: 53 },
  { base: [-0.22, 2.13, 0.08], tip: [-0.72, 1.99, 0.14], roll: -0.85, size: 1.11, seed: 61 },
  { base: [0.11, 2.49, 0.03], tip: [0.57, 2.51, 0.08], roll: 0.9, size: 1.06, seed: 71 },
  { base: [0.05, 2.6, 0.0], tip: [-0.08, 2.74, 0.05], roll: 0.5, size: 0.48, pairs: 1, seed: 83 },
];

const STAKE_X = -0.14;
const STAKE_Z = -0.05;
const STAKE_H = 2.7;
const TIES = [1.97, 2.42];

const GREEN = color('#6a9a3e');

function useStatic() {
  return useMemo(() => {
    const stemPaint = ({ r }: { r: Rand }) => vary(GREEN, r, 0.1, color('#93ba55'), 0.35);
    const stem = facet(polyTube(STEM.map(v), STEM_R, 6, 5), stemPaint, 6);
    const branches = merge([
      ...BRANCHES.map((b, i) => facet(polyTube(b.map(v), [0.034, 0.029, 0.025, 0.021], 5, 100 + i), stemPaint, 200 + i)),
      facet(polyTube(PEDICEL.map(v), [0.03, 0.028, 0.026, 0.024], 5, 300), stemPaint, 301),
      // Twine from the stake to the stem at each tie.
      ...TIES.map((y, i) => {
        const s = STEM.reduce((best, p) => (Math.abs(p[1] - y) < Math.abs(best[1] - y) ? p : best));
        return facet(polyTube([v([STAKE_X + 0.05, y, STAKE_Z + 0.02]), v([(STAKE_X + s[0]) / 2, y + 0.015, 0.03]), v([s[0] - 0.02, y, s[2]])], 0.011, 4, 400 + i), stemPaint, 410 + i);
      }),
      // Knuckles where branches leave the stem.
      ...[2, 4, 6, 8, 10].map((i) => facet(new THREE.IcosahedronGeometry(STEM_R[i] * 1.35, 0).translate(...STEM[i]), stemPaint, 500 + i)),
    ]);
    const leaves = LEAVES.map((l) => ({ geo: leafGeometry(l), base: v(l.base) }));
    return { stem, branches, leaves };
  }, []);
}

/** A leaf that flutters a little about its base. */
function Leaf({ geo, base, i }: { geo: THREE.BufferGeometry; base: THREE.Vector3; i: number }) {
  const g = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const t = clock.elapsedTime;
    g.current.rotation.set(Math.sin(t * 1.1 + i * 1.7) * 0.025, 0, Math.sin(t * 0.8 + i) * 0.02);
  });
  return (
    <group position={base} ref={g}>
      <mesh geometry={geo} material={plantMat} position={base.clone().negate()} receiveShadow />
    </group>
  );
}

/** The growing tomato's flower: a closed bud that opens over the blossom stage, hanging face down. */
function Blossom({ bloom }: { bloom: number }) {
  const step = Math.round(bloom * 10) / 10;
  return (
    <group rotation={[Math.PI / 2 + 0.5, 0, 0]} position={[0, -0.03, 0]} scale={0.75 + bloom * 0.45}>
      <mesh geometry={flowerGeometry(5, step)} material={flowerMat} castShadow />
    </group>
  );
}

export interface PlantProps {
  /** The current session's tomato, or null when idle (a bud waits on the stalk). */
  growth: Growth | null;
  seed: number;
  /** The harvest animation owns the fruit. */
  hideFruit: boolean;
  fruitRef?: RefObject<THREE.Group | null>;
}

/** Terracotta pot, soil, a bamboo stake and the tomato plant tied to it, with today's fruit. */
export function Plant({ growth, seed, hideFruit, fruitRef }: PlantProps) {
  const { stem, branches, leaves } = useStatic();
  const sway = useRef<THREE.Group>(null);
  const fruit = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (sway.current) sway.current.rotation.z = Math.sin(t * 0.55) * 0.006;
    if (fruit.current) {
      fruit.current.rotation.z = Math.sin(t * 1.05) * 0.04;
      fruit.current.rotation.x = Math.cos(t * 0.85) * 0.03;
    }
  });
  const r = growth?.radius ?? 0;
  const top = tomatoShape(seed).top;
  return (
    // Tipped a few degrees toward the camera (a product-shot trick) so the soil shows, as in the reference.
    <group rotation={[0.07, 0, 0]}>
      <mesh geometry={potGeometry()} material={potMat} castShadow receiveShadow />
      <mesh geometry={soilGeometry()} material={soilMat} receiveShadow />
      <mesh geometry={stakeGeometry(STAKE_H - 0.42)} material={woodMat} position={[STAKE_X, 0.42, STAKE_Z]} castShadow receiveShadow />
      {TIES.map((y, i) => (
        <mesh key={y} geometry={tieGeometry(i + 1)} material={plantMat} position={[STAKE_X, y, STAKE_Z]} castShadow />
      ))}
      <group ref={sway} position={[0, 0.7, 0]}>
        <group position={[0, -0.7, 0]}>
          <mesh geometry={stem} material={plantMat} castShadow receiveShadow />
          <mesh geometry={branches} material={plantMat} castShadow />
          {leaves.map((l, i) => (
            <Leaf key={i} geo={l.geo} base={l.base} i={i} />
          ))}
          {/* An open flower near the top, facing the room. */}
          <mesh geometry={flowerGeometry(9, 1)} material={flowerMat} position={[0.17, 2.225, 0.11]} rotation={[-0.25, 0.25, 0.3]} scale={1.15} castShadow />
          <group position={ATTACH} ref={fruit}>
            {!growth && <Blossom bloom={0} />}
            {growth?.stage === 'blossom' && <Blossom bloom={growth.bloom} />}
            {growth && growth.stage !== 'blossom' && !hideFruit && <TomatoMesh ref={fruitRef} seed={seed} radius={r} ripeness={growth.ripeness} position={[0, -(top + 0.24) * r, 0]} />}
          </group>
        </group>
      </group>
    </group>
  );
}
