import { useFrame, type ThreeElements } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { rng, type Growth } from '../model';
import { topOf } from './geometry';
import { TomatoMesh } from './TomatoMesh';

/** Where the fruit hangs, in the vine's local space. */
export const ATTACH = new THREE.Vector3(0.52, 1.62, 0.12);

const stemMat = new THREE.MeshStandardMaterial({ color: '#527d32', roughness: 0.75 });
const leafMat = new THREE.MeshStandardMaterial({ color: '#3d7531', roughness: 0.6, side: THREE.DoubleSide });
const petalMat = new THREE.MeshStandardMaterial({ color: '#f6c62b', roughness: 0.5, side: THREE.DoubleSide, emissive: '#5a3c00', emissiveIntensity: 0.25 });
const sepalMat = new THREE.MeshStandardMaterial({ color: '#4f8a2f', roughness: 0.7, side: THREE.DoubleSide });

function leaflet(len: number, w: number, seed: number) {
  const r = rng(seed);
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  const teeth = 6;
  for (let i = 1; i <= teeth; i++) {
    const t = i / teeth;
    const width = Math.sin(t * Math.PI) * w * (1 + (i % 2) * 0.18 + r() * 0.05);
    s.lineTo(t * len, width);
  }
  for (let i = teeth - 1; i >= 0; i--) {
    const t = i / teeth;
    const width = Math.sin(t * Math.PI) * w * (1 + (i % 2) * 0.18 + r() * 0.05);
    s.lineTo(t * len, -width);
  }
  const g = new THREE.ShapeGeometry(s, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j);
    const y = p.getY(j);
    p.setZ(j, -x * x * 0.35 + Math.abs(y) * 0.25);
  }
  g.computeVertexNormals();
  return g;
}

/** A compound tomato leaf: a stalk with pairs of serrated leaflets. */
function Leaf({ seed, ...rest }: { seed: number } & ThreeElements['group']) {
  const parts = useMemo(() => {
    const r = rng(seed);
    const out: { g: THREE.BufferGeometry; pos: [number, number, number]; rot: [number, number, number] }[] = [];
    const pairs = 2;
    for (let i = 0; i <= pairs; i++) {
      const x = 0.12 + i * 0.16;
      const tip = i === pairs;
      const len = tip ? 0.3 : 0.22 + r() * 0.05;
      if (tip) out.push({ g: leaflet(len, 0.09, seed + i), pos: [x, 0, 0], rot: [0, 0, 0] });
      else {
        out.push({ g: leaflet(len, 0.07, seed + i * 7), pos: [x, 0, 0.01], rot: [0, -0.9 - r() * 0.2, 0.1] });
        out.push({ g: leaflet(len, 0.07, seed + i * 13), pos: [x, 0, -0.01], rot: [0, 0.9 + r() * 0.2, -0.1] });
      }
    }
    return out;
  }, [seed]);
  const stalk = useMemo(() => new THREE.CylinderGeometry(0.012, 0.018, 0.5, 6).rotateZ(Math.PI / 2).translate(0.25, 0, 0), []);
  return (
    <group {...rest}>
      <mesh geometry={stalk} material={stemMat} castShadow />
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.g} material={leafMat} position={p.pos} rotation={p.rot} castShadow />
      ))}
    </group>
  );
}

/** Tomato flower hanging downward; petals open with `bloom`. */
function Blossom({ bloom }: { bloom: number }) {
  const petal = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -0.02);
    s.quadraticCurveTo(0.07, 0.07, 0, 0.2);
    s.quadraticCurveTo(-0.07, 0.07, 0, -0.02);
    return new THREE.ShapeGeometry(s, 6);
  }, []);
  const sepal = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(0.03, 0.06, 0, 0.13);
    s.quadraticCurveTo(-0.03, 0.06, 0, 0);
    return new THREE.ShapeGeometry(s, 4);
  }, []);
  const cone = useMemo(() => new THREE.ConeGeometry(0.035, 0.11, 10).rotateX(Math.PI), []);
  const bud = Math.min(1, bloom * 3);
  const open = Math.max(0, (bloom - 0.25) / 0.75);
  // Closed: petals wrap around the cone. Open: they spread and fold back.
  const angle = 0.12 + open * 1.9;
  const s = 0.6 + bud * 0.5;
  return (
    <group scale={s}>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={`s${i}`} rotation={[0, (i / 5) * Math.PI * 2 + 0.3, 0]}>
          <mesh geometry={sepal} material={sepalMat} rotation={[Math.PI - 0.5 - open * 0.6, 0, 0]} />
        </group>
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <group key={`p${i}`} rotation={[0, (i / 5) * Math.PI * 2, 0]}>
          <mesh geometry={petal} material={petalMat} rotation={[Math.PI - angle, 0, 0]} scale={0.5 + bud * 0.5} />
        </group>
      ))}
      <mesh geometry={cone} material={petalMat} position={[0, -0.06, 0]} />
    </group>
  );
}

/** The vine with today's fruit hanging from it. `hideFruit` while the harvest animation owns it. */
export function Vine({ growth, seed, hideFruit, fruitRef }: { growth: Growth | null; seed: number; hideFruit: boolean; fruitRef?: React.RefObject<THREE.Group | null> }) {
  const sway = useRef<THREE.Group>(null);
  const fruit = useRef<THREE.Group>(null);
  const stem = useMemo(() => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.3, 0),
      new THREE.Vector3(0.12, 0.5, 0.05),
      new THREE.Vector3(-0.06, 1.25, 0),
      new THREE.Vector3(0.05, 1.95, -0.04),
      new THREE.Vector3(-0.02, 2.45, 0),
    ]);
    return new THREE.TubeGeometry(c, 48, 0.045, 8, false);
  }, []);
  const pedicel = useMemo(() => {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0.0, 1.88, 0), new THREE.Vector3(0.28, 1.92, 0.06), new THREE.Vector3(0.48, 1.8, 0.1), ATTACH.clone()]);
    return new THREE.TubeGeometry(c, 20, 0.018, 6, false);
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (sway.current) sway.current.rotation.z = Math.sin(t * 0.6) * 0.015;
    if (fruit.current) {
      fruit.current.rotation.z = Math.sin(t * 1.1) * 0.05;
      fruit.current.rotation.x = Math.cos(t * 0.9) * 0.04;
    }
  });

  const r = growth?.radius ?? 0;
  const ripe = growth?.ripeness ?? 0;
  return (
    <group ref={sway}>
      <mesh geometry={stem} material={stemMat} castShadow />
      <mesh geometry={pedicel} material={stemMat} castShadow />
      <Leaf seed={11} position={[0.02, 0.55, 0]} rotation={[0.2, 0.3, 0.45]} />
      <Leaf seed={23} position={[-0.04, 0.95, 0]} rotation={[-0.1, Math.PI - 0.2, 0.35]} />
      <Leaf seed={37} position={[-0.02, 1.45, 0.02]} rotation={[0.3, Math.PI + 0.5, 0.25]} />
      <Leaf seed={41} position={[0.03, 2.1, 0]} rotation={[-0.2, -0.6, 0.3]} scale={0.85} />
      <Leaf seed={53} position={[0.0, 2.35, 0]} rotation={[0.1, 2.4, 0.5]} scale={0.7} />
      <group position={ATTACH.toArray()} ref={fruit}>
        {growth && growth.stage === 'blossom' && <Blossom bloom={growth.bloom} />}
        {growth && growth.stage !== 'blossom' && !hideFruit && (
          <TomatoMesh ref={fruitRef} seed={seed} radius={r} ripeness={ripe} position={[0, -topOf(seed) * r - 0.02, 0]} />
        )}
      </group>
    </group>
  );
}
