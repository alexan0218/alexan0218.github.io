import { useMemo } from 'react';
import * as THREE from 'three';
import { skinColor } from './model';
import { calyxGeometry, tomatoGeometry } from './three/lowpoly';

interface Poly {
  d: string;
  z: number;
  fill: string;
}

/**
 * The same faceted tomato as in the 3D scene, flattened into SVG polygons: each face is projected, lit with
 * one warm key light and drawn back to front. No WebGL needed for a small icon.
 */
function build(seed: number, ripeness: number): Poly[] {
  const view = new THREE.Matrix4().makeRotationX(0.5).multiply(new THREE.Matrix4().makeRotationY(0.6));
  const light = new THREE.Vector3(-0.45, 0.75, 0.55).normalize();
  const half = new THREE.Vector3(0, 0, 1).add(light).normalize();
  const [r, g, b] = skinColor(ripeness);
  const skin = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
  const parts: [THREE.BufferGeometry, THREE.Color, number][] = [
    [tomatoGeometry(seed, 2), skin, 0.5],
    [calyxGeometry(seed), new THREE.Color(1, 1, 1), 0.15],
  ];
  const out: Poly[] = [];
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();
  const c = new THREE.Color();
  for (const [geo, base, gloss] of parts) {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const col = geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 3) {
      for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(pos, i + k).applyMatrix4(view);
      n.crossVectors(e1.subVectors(p[1], p[0]), e2.subVectors(p[2], p[0])).normalize();
      if (n.z <= 0) continue;
      const diffuse = 0.28 + 0.85 * Math.max(0, n.dot(light));
      const spec = gloss * Math.pow(Math.max(0, n.dot(half)), 24);
      c.setRGB(col.getX(i), col.getY(i), col.getZ(i)).multiply(base).multiplyScalar(diffuse).addScalar(spec);
      out.push({
        d: `M${p[0].x.toFixed(3)} ${(-p[0].y).toFixed(3)}L${p[1].x.toFixed(3)} ${(-p[1].y).toFixed(3)}L${p[2].x.toFixed(3)} ${(-p[2].y).toFixed(3)}Z`,
        z: (p[0].z + p[1].z + p[2].z) / 3,
        fill: c.getStyle(),
      });
    }
  }
  return out.sort((a, b) => a.z - b.z);
}

/** A small low-poly tomato, drawn from the scene's own model. */
export function TomatoIcon({ size = 56, ripeness = 1, seed = 4242 }: { size?: number; ripeness?: number; seed?: number }) {
  const polys = useMemo(() => build(seed, ripeness), [seed, ripeness]);
  return (
    <svg width={size} height={size} viewBox="-1.25 -1.3 2.5 2.5" aria-hidden="true" style={{ display: 'block', filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.45))' }}>
      {polys.map((q, i) => (
        <path key={i} d={q.d} fill={q.fill} stroke={q.fill} strokeWidth={0.012} strokeLinejoin="round" />
      ))}
    </svg>
  );
}
