import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../model';

/**
 * Procedural tomato: a squashed sphere with shallow lobes running from the stem, a dimple at the top,
 * a flatter bottom and a little noise. Each seed gives a different, repeatable tomato. Unit radius.
 */
export function tomatoProfile(seed: number) {
  const r = rng(seed);
  const lobes = 5 + Math.floor(r() * 3);
  const phase = r() * Math.PI * 2;
  const lobeAmp = 0.03 + r() * 0.035;
  const squash = 0.78 + r() * 0.1;
  const tilt = (r() - 0.5) * 0.08;
  const n = Array.from({ length: 6 }, () => r() * Math.PI * 2);
  const radial = (x: number, y: number, z: number) => {
    const theta = Math.atan2(z, x);
    const lat = y;
    const side = Math.pow(Math.max(0, 1 - lat * lat), 0.6);
    const rib = Math.cos(lobes * theta + phase + Math.sin(theta * 2 + n[0]) * 0.4) * lobeAmp * side * (0.55 + 0.45 * Math.max(0, lat + 0.3));
    const dimple = lat > 0.78 ? -Math.pow((lat - 0.78) / 0.22, 1.6) * 0.2 : 0;
    const bottom = lat < -0.82 ? ((lat + 0.82) / 0.18) * 0.05 : 0;
    const noise =
      0.022 * (Math.sin(3.1 * x + n[1]) * Math.sin(2.3 * y + n[2]) + Math.sin(4.3 * z + n[3]) * Math.cos(3.7 * x + n[4]) + Math.sin(5.1 * y + n[5]) * 0.5) +
      tilt * x;
    return 1 + rib + dimple + bottom + noise;
  };
  return { radial, squash, lobes };
}

function displacedSphere(seed: number, detail: number) {
  const { radial, squash } = tomatoProfile(seed);
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const k = radial(v.x, v.y, v.z);
    pos.setXYZ(i, v.x * k, v.y * k * squash, v.z * k);
  }
  return { g, squash };
}

const cache = new Map<string, THREE.BufferGeometry>();

/** Smooth render mesh with vertex colors (lighter shoulders, darker bottom). */
export function tomatoGeometry(seed: number, detail = 5): THREE.BufferGeometry {
  const key = `t${seed}-${detail}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const { g } = displacedSphere(seed, detail);
  g.computeVertexNormals();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const r = rng(seed ^ 0x5bd1);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const shoulder = y > 0.35 ? 1 + (y - 0.35) * 0.18 : 1 - Math.max(0, -y - 0.4) * 0.12;
    const speck = 1 - r() * 0.035;
    colors.set([shoulder * speck, shoulder * speck * (y > 0.5 ? 1.05 : 1), shoulder * speck], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  cache.set(key, g);
  return g;
}

/** Low-poly points of the same shape, for the physics convex hull. */
export function tomatoHull(seed: number, radius: number): Float32Array {
  const { g } = displacedSphere(seed, 1);
  const pos = g.attributes.position.array as Float32Array;
  return Float32Array.from(pos, (v) => v * radius);
}

export function topOf(seed: number) {
  return tomatoProfile(seed).squash * 0.84;
}

/** Star-shaped green calyx with a short stem, sitting at the top of a unit tomato. */
export function calyxGeometry(seed: number): THREE.BufferGeometry {
  const key = `c${seed}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const r = rng(seed ^ 0x9e37);
  const count = 5 + Math.floor(r() * 2);
  const parts: THREE.BufferGeometry[] = [];
  const top = topOf(seed);
  for (let i = 0; i < count; i++) {
    const len = 0.42 + r() * 0.18;
    const w = 0.07 + r() * 0.03;
    const s = new THREE.Shape();
    s.moveTo(0, -w * 0.6);
    s.quadraticCurveTo(len * 0.45, -w * 1.2, len, 0);
    s.quadraticCurveTo(len * 0.45, w * 1.2, 0, w * 0.6);
    s.lineTo(0, -w * 0.6);
    const leaf = new THREE.ShapeGeometry(s, 6);
    leaf.rotateX(-Math.PI / 2);
    // Curl down over the shoulder of the tomato.
    const p = leaf.attributes.position as THREE.BufferAttribute;
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j);
      p.setY(j, -x * x * (0.55 + r() * 0.05) + 0.02 + Math.sin(x * 9) * 0.01);
    }
    leaf.rotateY((i / count) * Math.PI * 2 + r() * 0.3);
    leaf.translate(0, top, 0);
    parts.push(leaf);
  }
  const stem = new THREE.CylinderGeometry(0.035, 0.05, 0.22, 8);
  stem.translate(0, top + 0.1, 0);
  parts.push(stem.toNonIndexed());
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => {
    p.deleteAttribute('uv');
    return p;
  }))!;
  merged.computeVertexNormals();
  cache.set(key, merged);
  return merged;
}

// ---------------- jar ----------------

/** Outer profile of the jar (radius, height), bottom to lip. */
export const JAR = {
  bodyR: 0.58,
  innerR: 0.535,
  floor: 0.06,
  shoulderStart: 1.05,
  neckY: 1.3,
  neckR: 0.19,
  neckInner: 0.15,
  lipY: 1.5,
  center: 0.72,
};

export function jarInnerRadius(y: number): number {
  if (y < JAR.floor) return 0;
  if (y <= JAR.shoulderStart) return JAR.innerR;
  if (y <= JAR.neckY) {
    const t = (y - JAR.shoulderStart) / (JAR.neckY - JAR.shoulderStart);
    const e = 1 - Math.cos((t * Math.PI) / 2);
    return JAR.innerR + (JAR.neckInner - JAR.innerR) * e;
  }
  return JAR.neckInner;
}

export function jarGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const add = (x: number, y: number) => pts.push(new THREE.Vector2(x, y));
  add(0.0001, 0);
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * (Math.PI / 2);
    add(JAR.bodyR - 0.06 + Math.sin(a) * 0.06, 0.06 - Math.cos(a) * 0.06);
  }
  add(JAR.bodyR, JAR.shoulderStart);
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    const e = 1 - Math.cos((t * Math.PI) / 2);
    add(JAR.bodyR + (JAR.neckR - JAR.bodyR) * e, JAR.shoulderStart + (JAR.neckY - JAR.shoulderStart) * t);
  }
  add(JAR.neckR, JAR.lipY - 0.05);
  add(JAR.neckR + 0.035, JAR.lipY - 0.03);
  add(JAR.neckR + 0.035, JAR.lipY);
  add(JAR.neckInner + 0.005, JAR.lipY + 0.005);
  add(JAR.neckInner, JAR.lipY - 0.05);
  return new THREE.LatheGeometry(pts, 64);
}

/** Speckled cork texture drawn on a canvas (no image files). */
export function corkTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b9884f';
  ctx.fillRect(0, 0, 128, 128);
  const r = rng(42);
  for (let i = 0; i < 900; i++) {
    const shade = 90 + r() * 90;
    ctx.fillStyle = `rgba(${shade + 40},${shade},${shade * 0.6},${0.25 + r() * 0.5})`;
    ctx.beginPath();
    ctx.arc(r() * 128, r() * 128, r() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
