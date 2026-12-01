import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from '../model';

/**
 * Low-poly building blocks. Every model in the scene is generated here from code: faceted surfaces (flat
 * normals, one color per face, small vertex offsets so neighboring facets catch the light differently).
 * Colors are written in the linear working space as per-face vertex colors.
 */

export type Rand = () => number;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const color = (hex: string) => new THREE.Color(hex);

const cache = new Map<string, THREE.BufferGeometry>();
export function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
}

/** Keep only positions (so vertices can be welded). */
function positionsOnly(g: THREE.BufferGeometry) {
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.attributes.position.clone());
  if (g.index) out.setIndex(g.index.clone());
  return out;
}

export interface Face {
  /** Centroid and normal of the face. */
  c: THREE.Vector3;
  n: THREE.Vector3;
  i: number;
  r: Rand;
}
export type Paint = (f: Face) => THREE.Color;

/** Flat-shaded, non-indexed copy of `src`, painted one color per face. */
export function facet(src: THREE.BufferGeometry, paint: Paint, seed = 1): THREE.BufferGeometry {
  const base = positionsOnly(src);
  const g = base.index ? base.toNonIndexed() : base;
  g.computeVertexNormals();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const r = rng(seed);
  const a = V();
  const b = V();
  const d = V();
  const face: Face = { c: V(), n: V(), i: 0, r };
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    d.fromBufferAttribute(pos, i + 2);
    face.c.copy(a).add(b).add(d).divideScalar(3);
    face.n.fromBufferAttribute(nrm, i);
    face.i = i / 3;
    const c = paint(face);
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** A base color, brightened or darkened by up to ±amount and nudged toward `tint` by up to `tintMax`. */
export function vary(base: THREE.Color, r: Rand, amount = 0.1, tint?: THREE.Color, tintMax = 0): THREE.Color {
  const c = base.clone().multiplyScalar(1 + (r() * 2 - 1) * amount);
  if (tint && tintMax) c.lerp(tint, r() * tintMax);
  return c;
}

/** Weld vertices, then move each by `fn` (shared vertices move together, so the surface stays closed). */
export function displace(src: THREE.BufferGeometry, fn: (p: THREE.Vector3, r: Rand) => void, seed = 1): THREE.BufferGeometry {
  const g = mergeVertices(positionsOnly(src), 1e-4);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const r = rng(seed);
  const p = V();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    fn(p, r);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}

/** Geometry from a flat list of triangles. */
export function fromTriangles(tris: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  return g;
}

const pushTri = (out: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);

export const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!;

// ---------------- tomato ----------------

export interface TomatoShape {
  radial: (d: THREE.Vector3) => number;
  squash: number;
  /** Height of the stem dimple above the center, for a unit tomato. */
  top: number;
}

/** Shape of a unit tomato: a squashed sphere with shallow lobes from the stem and a dimple on top. */
export function tomatoShape(seed: number): TomatoShape {
  const r = rng(seed);
  const lobes = 5 + Math.floor(r() * 2);
  const phase = r() * Math.PI * 2;
  const lobeAmp = 0.035 + r() * 0.03;
  const squash = 0.86 + r() * 0.07;
  const lean = (r() - 0.5) * 0.06;
  const radial = (d: THREE.Vector3) => {
    const theta = Math.atan2(d.z, d.x);
    const lat = d.y;
    const side = Math.pow(Math.max(0, 1 - lat * lat), 0.5);
    const rib = Math.cos(lobes * theta + phase) * lobeAmp * side * (0.4 + 0.6 * Math.max(0, lat + 0.4));
    const dimple = lat > 0.8 ? -Math.pow((lat - 0.8) / 0.2, 1.5) * 0.2 : 0;
    const bottom = lat < -0.85 ? ((lat + 0.85) / 0.15) * 0.05 : 0;
    return 1 + rib + dimple + bottom + lean * d.x;
  };
  return { radial, squash, top: squash * 0.84 };
}

/** Faceted tomato, unit radius. Face colors are near white: they shade the skin color set on the material. */
export function tomatoGeometry(seed: number, detail = 2): THREE.BufferGeometry {
  return cached(`tomato:${seed}:${detail}`, () => {
    const { radial, squash } = tomatoShape(seed);
    const g = displace(
      new THREE.IcosahedronGeometry(1, detail),
      (p, r) => {
        const d = p.clone().normalize();
        const k = radial(d) * (1 + (r() - 0.5) * 0.05);
        p.set(d.x * k, d.y * k * squash, d.z * k);
      },
      seed,
    );
    const warm = color('#ffe7b0');
    const deep = color('#b07068');
    return facet(
      g,
      ({ n, c, r }) => {
        const out = new THREE.Color(1, 1, 1).multiplyScalar(0.9 + r() * 0.16);
        // Shoulders a little warmer, the underside a little deeper, like sun-ripened fruit.
        if (c.y > 0.25) out.lerp(warm, r() * 0.25 * (c.y - 0.25));
        if (n.y < -0.3) out.lerp(deep, r() * 0.25);
        return out;
      },
      seed ^ 0x51,
    );
  });
}

/** Physics hull points for a tomato of `radius`. */
export function tomatoHull(seed: number, radius: number): Float32Array {
  const { radial, squash } = tomatoShape(seed);
  const g = new THREE.IcosahedronGeometry(1, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const out = new Float32Array(pos.count * 3);
  const d = V();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const k = radial(d) * radius;
    out.set([d.x * k, d.y * k * squash, d.z * k], i * 3);
  }
  return out;
}

const GREEN = color('#62903a');
const GREEN_LIGHT = color('#93b452');
const GREEN_DARK = color('#33521c');

/**
 * Star-shaped calyx with a short stem: pointed sepals radiating from the top of a unit tomato, lying over the
 * shoulder and lifting at the tips, so it reads as a crown from the side.
 */
export function calyxGeometry(seed: number): THREE.BufferGeometry {
  return cached(`calyx:${seed}`, () => {
    const r = rng(seed ^ 0x9e37);
    const { top, radial, squash } = tomatoShape(seed);
    const count = 5 + Math.floor(r() * 2);
    const tris: number[] = [];
    // Height of the skin under a point at horizontal distance d from the stem, in direction theta.
    const skinY = (d: number, theta: number) => {
      const polar = Math.asin(Math.min(0.999, d));
      const dir = V(Math.sin(polar) * Math.cos(theta), Math.cos(polar), Math.sin(polar) * Math.sin(theta));
      return dir.y * radial(dir) * squash;
    };
    for (let i = 0; i < count; i++) {
      const theta = (i / count) * Math.PI * 2 + r() * 0.35;
      const len = 0.5 + r() * 0.14;
      const w = 0.12 + r() * 0.03;
      // Sepals open like a crown: outward and a little upward, creased down the middle, tips curling up.
      const rise = 0.32 + r() * 0.16;
      const steps = 4;
      const mids: THREE.Vector3[] = [];
      const lefts: THREE.Vector3[] = [];
      const rights: THREE.Vector3[] = [];
      const out = V(Math.cos(theta), 0, Math.sin(theta));
      const side = V(-Math.sin(theta), 0, Math.cos(theta));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const d = 0.05 + t * len;
        const y = Math.max(skinY(Math.min(0.95, d), theta) + 0.02, top - 0.02 + d * rise * (0.4 + t * 0.6)) + t * t * 0.06;
        const half = w * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (1 - t * 0.45);
        const c = out.clone().multiplyScalar(d).setY(y);
        mids.push(c.clone().setY(y + 0.03));
        lefts.push(c.clone().addScaledVector(side, half).setY(y - half * 0.2));
        rights.push(c.clone().addScaledVector(side, -half).setY(y - half * 0.2));
      }
      for (let s = 0; s < steps; s++) {
        pushTri(tris, mids[s], lefts[s + 1], lefts[s]);
        pushTri(tris, mids[s], mids[s + 1], lefts[s + 1]);
        pushTri(tris, mids[s], rights[s], rights[s + 1]);
        pushTri(tris, mids[s], rights[s + 1], mids[s + 1]);
      }
    }
    const sepals = fromTriangles(tris);
    // Stem: a five-sided stub with a slight bend.
    const stem = polyTube([V(0, top - 0.02, 0), V(0.01, top + 0.13, 0.0), V(0.05, top + 0.28, 0.02)], [0.085, 0.075, 0.065], 5, seed);
    const paint: Paint = ({ n, r }) => vary(GREEN, r, 0.12, n.y > 0.4 ? GREEN_LIGHT : GREEN_DARK, 0.45);
    return merge([facet(sepals, paint, seed + 3), facet(stem, paint, seed + 5)]);
  });
}

// ---------------- tubes ----------------

/**
 * An angular tube through `points` (a stem or a branch): `sides` flat faces, one ring per point, so every
 * joint reads as a node. Ends are capped.
 */
export function polyTube(points: THREE.Vector3[], radii: number[] | number, sides = 5, seed = 1): THREE.BufferGeometry {
  const r = rng(seed);
  const rad = (i: number) => (typeof radii === 'number' ? radii : radii[Math.min(i, radii.length - 1)]);
  const rings: THREE.Vector3[][] = [];
  let u = V(1, 0, 0);
  const twist = r() * Math.PI * 2;
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dir = next.clone().sub(prev).normalize();
    if (i === 0) {
      u = Math.abs(dir.y) < 0.9 ? V(0, 1, 0).cross(dir).normalize() : V(1, 0, 0).cross(dir).normalize();
    } else u = u.clone().sub(dir.clone().multiplyScalar(u.dot(dir))).normalize();
    const w = dir.clone().cross(u).normalize();
    const ring: THREE.Vector3[] = [];
    for (let s = 0; s < sides; s++) {
      const a = twist + (s / sides) * Math.PI * 2;
      const k = rad(i) * (1 + (r() - 0.5) * 0.12);
      ring.push(points[i].clone().addScaledVector(u, Math.cos(a) * k).addScaledVector(w, Math.sin(a) * k));
    }
    rings.push(ring);
  }
  const tris: number[] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = rings[i][s];
      const b = rings[i][(s + 1) % sides];
      const c = rings[i + 1][s];
      const d = rings[i + 1][(s + 1) % sides];
      pushTri(tris, a, c, b);
      pushTri(tris, b, c, d);
    }
  }
  const cap = (ring: THREE.Vector3[], center: THREE.Vector3, flip: boolean) => {
    for (let s = 0; s < sides; s++) {
      const a = ring[s];
      const b = ring[(s + 1) % sides];
      if (flip) pushTri(tris, center, b, a);
      else pushTri(tris, center, a, b);
    }
  };
  cap(rings[0], points[0], false);
  const lastDir = points[points.length - 1].clone().sub(points[points.length - 2]).normalize();
  cap(rings[rings.length - 1], points[points.length - 1].clone().addScaledVector(lastDir, rad(points.length - 1) * 0.6), true);
  return fromTriangles(tris);
}

// ---------------- leaves ----------------

/**
 * One serrated leaflet along +x, facing up (+y): a broad ovate blade with a gentle V fold along the midrib (so
 * its two halves catch the light differently), big pointed teeth along the edges and a slightly drooping tip.
 * Written into `tris` through the transform `m`.
 */
function leaflet(tris: number[], m: THREE.Matrix4, len: number, w: number, r: Rand) {
  const N = 4;
  const fold = 0.24 + r() * 0.08;
  const droop = 0.1 + r() * 0.15;
  const twist = (r() - 0.5) * 0.08;
  const pt = (x: number, z: number, raise = 0) => {
    const t = x / len;
    const y = Math.abs(z) * fold - droop * t * t * len * 0.5 + raise + z * twist * t;
    return V(x, y, z).applyMatrix4(m);
  };
  // Ovate: widest a third of the way out, tapering to a long point.
  const half = (t: number) => w * Math.pow(Math.sin(Math.PI * Math.min(1, t)), 0.8) * (1 - 0.42 * t);
  const mid = Array.from({ length: N + 1 }, (_, k) => pt((k / N) * len, 0, 0.003));
  for (const side of [1, -1]) {
    const edge = Array.from({ length: N + 1 }, (_, k) => pt((k / N) * len, side * half(k / N) * 0.9));
    for (let k = 0; k < N; k++) {
      // A tooth between stations, pointing forward along the blade.
      const t = (k + 0.68) / N;
      const toothy = k > 0 && k < N - 1;
      const tooth = pt(Math.min(len, t * len + (toothy ? len * 0.07 : 0)), side * half(t) * (toothy ? 1.15 + r() * 0.08 : 1.0));
      const [a, b] = side > 0 ? [edge[k], tooth] : [tooth, edge[k]];
      pushTri(tris, mid[k], b, a);
      const [c, d] = side > 0 ? [edge[k + 1], tooth] : [tooth, edge[k + 1]];
      pushTri(tris, mid[k + 1], c, d);
      if (side > 0) pushTri(tris, mid[k], mid[k + 1], tooth);
      else pushTri(tris, mid[k], tooth, mid[k + 1]);
    }
  }
}

export interface LeafSpec {
  /** Where the leaf joins its branch, and where its tip points (both in plant space). */
  base: [number, number, number];
  tip: [number, number, number];
  /** Leaflet pairs along the stalk (the tip leaflet is extra). */
  pairs?: number;
  /** Roll around the stalk (radians): how much the leaf faces the camera. */
  roll?: number;
  size?: number;
  seed: number;
}

const LEAF = color('#689236');
const LEAF_LIGHT = color('#a9c65c');
const LEAF_DARK = color('#3e6427');

/** A compound tomato leaf: a stalk with pairs of serrated leaflets and one at the tip. Plant-space geometry. */
export function leafGeometry(spec: LeafSpec): THREE.BufferGeometry {
  const r = rng(spec.seed);
  const base = V(...spec.base);
  const tip = V(...spec.tip);
  const along = tip.clone().sub(base);
  const L = along.length();
  const dir = along.clone().normalize();
  const size = spec.size ?? 1;
  // Leaf frame: x along the stalk, y the leaf's "up" (rolled toward the camera), z across.
  const upHint = V(0, 1, 0).applyAxisAngle(dir, spec.roll ?? 0);
  const across = dir.clone().cross(upHint).normalize();
  const up = across.clone().cross(dir).normalize();
  const frame = new THREE.Matrix4().makeBasis(dir, up, across);
  const tris: number[] = [];
  const at = (t: number) => base.clone().addScaledVector(dir, L * t).addScaledVector(up, -Math.sin(t * Math.PI) * L * 0.07);
  const place = (origin: THREE.Vector3, yaw: number, pitch: number) =>
    new THREE.Matrix4().setPosition(origin).multiply(frame).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeRotationZ(pitch));
  // Leaflets sized to the leaf: a long one at the tip, a pair halfway, a smaller pair near the base.
  const pairs = spec.pairs ?? 2;
  const slots = pairs >= 2 ? [[0.4, 0.66, 0.56], [0.08, 1.08, 0.44]] : [[0.3, 0.8, 0.5]];
  for (const [t, spread, share] of slots) {
    for (const side of [1, -1]) {
      const yaw = side * (spread + (r() - 0.5) * 0.25);
      const len = L * share * size * (0.92 + r() * 0.16);
      leaflet(tris, place(at(t), yaw, (r() - 0.5) * 0.12), len, len * 0.25, r);
    }
  }
  const tipLen = L * 0.66 * size;
  leaflet(tris, place(at(0.46), (r() - 0.5) * 0.2, -0.05), tipLen, tipLen * 0.24, r);
  const blades = fromTriangles(tris);
  const stalk = polyTube([base, at(0.25), at(0.5), at(0.62)], [0.017, 0.015, 0.013, 0.01], 4, spec.seed);
  const paint: Paint = ({ r }) => vary(LEAF, r, 0.08, r() > 0.5 ? LEAF_LIGHT : LEAF_DARK, 0.35);
  return merge([facet(blades, paint, spec.seed + 1), facet(stalk, ({ r }) => vary(color('#5f8a35'), r, 0.1), spec.seed + 2)]);
}

// ---------------- flower ----------------

/** A six-pointed yellow tomato flower facing +z, center at the origin. `open` 0 (bud) .. 1 (open). */
export function flowerGeometry(seed: number, open = 1): THREE.BufferGeometry {
  return cached(`flower:${seed}:${open.toFixed(2)}`, () => {
    const r = rng(seed);
    const tris: number[] = [];
    const n = 6;
    const back = (1 - open) * 1.25;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.15;
      const len = (0.1 + r() * 0.02) * (0.55 + open * 0.45);
      const w = 0.032;
      const dirOut = V(Math.cos(a), Math.sin(a), 0);
      const side = V(-Math.sin(a), Math.cos(a), 0);
      // Petals fold forward when closed, and arch back a little when open.
      const tilt = (d: number) => V(0, 0, (back - open * 0.25) * d);
      const p0 = V(0, 0, 0.01);
      const p1 = dirOut.clone().multiplyScalar(len * 0.45).addScaledVector(side, w).add(tilt(len * 0.45));
      const p2 = dirOut.clone().multiplyScalar(len * 0.45).addScaledVector(side, -w).add(tilt(len * 0.45));
      const mid = dirOut.clone().multiplyScalar(len * 0.5).add(tilt(len * 0.5)).add(V(0, 0, 0.012));
      const tip = dirOut.clone().multiplyScalar(len).add(tilt(len)).add(V(0, 0, -0.01 * open));
      pushTri(tris, p0, p1, mid);
      pushTri(tris, p0, mid, p2);
      pushTri(tris, mid, p1, tip);
      pushTri(tris, mid, tip, p2);
    }
    const petals = facet(fromTriangles(tris), ({ r }) => vary(color('#ffb80f'), r, 0.08, color('#ffd040'), 0.3), seed);
    // The cone of stamens in the middle.
    const cone = new THREE.ConeGeometry(0.018, 0.045, 5).rotateX(Math.PI / 2).translate(0, 0, 0.026);
    const sepals = new THREE.ConeGeometry(0.03, 0.03, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.02);
    return merge([
      petals,
      facet(cone, ({ r }) => vary(color('#e89a12'), r, 0.1), seed + 1),
      facet(sepals, ({ r }) => vary(GREEN, r, 0.1), seed + 2),
    ]);
  });
}

// ---------------- lathe models ----------------

/**
 * A faceted solid of revolution. Every other ring is turned by half a step, so the surface breaks into
 * triangles (the low-poly look) rather than quads; each vertex is then nudged by `wobble` (fraction of radius).
 * Faces point out of the solid, assuming the profile runs up the outside and back down the inside.
 */
function latheFacets(profile: [number, number][], segments: number, wobble: number, seed: number, phase = 0) {
  const verts: number[] = [];
  const rings: number[][] = [];
  profile.forEach(([rad, y], i) => {
    if (rad < 1e-3) {
      rings.push([verts.length / 3]);
      verts.push(0, y, 0);
      return;
    }
    const off = i % 2 ? 0.5 : 0;
    const ring: number[] = [];
    for (let j = 0; j < segments; j++) {
      const a = phase + ((j + off) / segments) * Math.PI * 2;
      ring.push(verts.length / 3);
      verts.push(Math.sin(a) * rad, y, Math.cos(a) * rad);
    }
    rings.push(ring);
  });
  const P = (k: number) => V(verts[k * 3], verts[k * 3 + 1], verts[k * 3 + 2]);
  const index: number[] = [];
  const tri = (a: number, b: number, c: number, expect: THREE.Vector3) => {
    const n = P(b).sub(P(a)).cross(P(c).sub(P(a)));
    if (n.dot(expect) < 0) index.push(a, c, b);
    else index.push(a, b, c);
  };
  for (let i = 0; i < rings.length - 1; i++) {
    const A = rings[i];
    const B = rings[i + 1];
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    // Expected outward direction of this band, from the profile's own direction.
    const out = (ang: number) => V(Math.sin(ang) * (y1 - y0), -(r1 - r0), Math.cos(ang) * (y1 - y0));
    const angOf = (k: number) => Math.atan2(verts[k * 3], verts[k * 3 + 2]);
    if (A.length === 1 || B.length === 1) {
      const [hub, ring] = A.length === 1 ? [A[0], B] : [B[0], A];
      for (let j = 0; j < segments; j++) tri(hub, ring[j], ring[(j + 1) % segments], out(angOf(ring[j])));
      continue;
    }
    // A is turned by `offA`, B by the other half step: zig-zag between them.
    const aFirst = i % 2 === 0;
    for (let j = 0; j < segments; j++) {
      const j1 = (j + 1) % segments;
      if (aFirst) {
        tri(A[j], B[j], A[j1], out(angOf(B[j])));
        tri(A[j1], B[j], B[j1], out(angOf(A[j1])));
      } else {
        tri(B[j], A[j], B[j1], out(angOf(A[j])));
        tri(B[j1], A[j], A[j1], out(angOf(B[j1])));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(index);
  return displace(
    g,
    (p, r) => {
      const rad = Math.hypot(p.x, p.z);
      if (rad < 1e-3) return;
      const k = 1 + (r() - 0.5) * 2 * wobble;
      p.x *= k;
      p.z *= k;
      p.y += (r() - 0.5) * wobble * 0.6 * rad;
    },
    seed,
  );
}

/** Terracotta pot, origin at the bottom center. */
export const POT = { height: 0.78, rimR: 0.475, bottomR: 0.355, soilY: 0.71, innerR: 0.405, bandY: 0.53 };

const TERRACOTTA = color('#b0603a');
const TERRACOTTA_LIGHT = color('#d68657');
const TERRACOTTA_DARK = color('#7c3c22');

export function potGeometry(): THREE.BufferGeometry {
  return cached('pot', () => {
    const { height: h, rimR, bottomR, soilY, innerR, bandY } = POT;
    const bodyTop = rimR - 0.06;
    const profile: [number, number][] = [
      [0, 0],
      [bottomR - 0.03, 0],
      [bottomR, 0.025],
      [bottomR + (bodyTop - bottomR) * 0.25, bandY * 0.25],
      [bottomR + (bodyTop - bottomR) * 0.5, bandY * 0.5],
      [bottomR + (bodyTop - bottomR) * 0.75, bandY * 0.75],
      [bodyTop, bandY],
      // The rim band: a step out, then straight up.
      [rimR - 0.008, bandY + 0.006],
      [rimR, bandY + 0.03],
      [rimR + 0.004, bandY + (h - bandY) * 0.55],
      [rimR + 0.006, h - 0.014],
      [rimR - 0.01, h],
      [innerR + 0.012, h],
      [innerR, h - 0.025],
      [innerR - 0.01, soilY - 0.02],
      [0, soilY - 0.02],
    ];
    const g = latheFacets(profile, 14, 0.011, 7, Math.PI / 14);
    return facet(
      g,
      ({ c, r }) => {
        const lighter = c.y > bandY + 0.01 ? 1.06 : 1;
        return vary(TERRACOTTA, r, 0.06, r() > 0.5 ? TERRACOTTA_LIGHT : TERRACOTTA_DARK, 0.18).multiplyScalar(lighter);
      },
      8,
    );
  });
}

/** Lumpy soil filling the pot. */
export function soilGeometry(): THREE.BufferGeometry {
  return cached('soil', () => {
    const r = rng(19);
    const rings = [0, 0.11, 0.22, 0.32, POT.innerR - 0.005];
    const n = 14;
    const pts: THREE.Vector3[][] = rings.map((rad, i) =>
      Array.from({ length: i === 0 ? 1 : n }, (_, k) => {
        const a = ((k + (i % 2) * 0.5) / n) * Math.PI * 2 + (r() - 0.5) * 0.15;
        const rr = i === rings.length - 1 ? rad : rad + (r() - 0.5) * 0.04;
        const y = POT.soilY + (i === rings.length - 1 ? -0.01 : (r() - 0.5) * 0.035);
        return V(Math.cos(a) * rr, y, Math.sin(a) * rr);
      }),
    );
    const tris: number[] = [];
    for (let k = 0; k < n; k++) pushTri(tris, pts[0][0], pts[1][(k + 1) % n], pts[1][k]);
    for (let i = 1; i < rings.length - 1; i++) {
      for (let k = 0; k < n; k++) {
        const a = pts[i][k];
        const b = pts[i][(k + 1) % n];
        const c = pts[i + 1][k];
        const d = pts[i + 1][(k + 1) % n];
        if (i % 2) {
          pushTri(tris, a, b, d);
          pushTri(tris, a, d, c);
        } else {
          pushTri(tris, a, b, c);
          pushTri(tris, b, d, c);
        }
      }
    }
    const soil = color('#4a3322');
    return facet(fromTriangles(tris), ({ r }) => vary(soil, r, 0.3, r() > 0.6 ? color('#6d4c33') : color('#2a1a10'), 0.5), 20);
  });
}

/** A bamboo-like garden stake: six sides with nodes. Origin at its foot. */
export function stakeGeometry(height: number): THREE.BufferGeometry {
  return cached(`stake:${height}`, () => {
    const R = 0.05;
    const profile: [number, number][] = [[0, 0], [R, 0]];
    const gap = 0.31;
    for (let y = gap; y < height - 0.08; y += gap) {
      profile.push([R, y - 0.03], [R * 1.07, y], [R, y + 0.03]);
    }
    profile.push([R * 0.98, height - 0.01], [R * 0.85, height], [0, height]);
    const g = latheFacets(profile, 6, 0.03, 31);
    const wood = color('#d59d60');
    return facet(
      g,
      ({ c, r }) => {
        const nearNode = Math.abs(((c.y + gap / 2) % gap) - gap / 2) < 0.03;
        return vary(wood, r, 0.08, nearNode ? color('#94602f') : color('#e2ad6e'), nearNode ? 0.45 : 0.3);
      },
      32,
    );
  });
}

/** A twist of green tie holding the stem to the stake. */
export function tieGeometry(seed: number): THREE.BufferGeometry {
  return cached(`tie:${seed}`, () => {
    const g = new THREE.TorusGeometry(0.068, 0.014, 4, 9).rotateX(Math.PI / 2 + 0.25);
    return facet(g, ({ r }) => vary(GREEN, r, 0.15, GREEN_LIGHT, 0.3), seed);
  });
}

// ---------------- jar ----------------

/** Inner and outer profile of the jar, bottom to lip (scene units, origin at the bottom center). */
export const JAR = {
  bodyR: 0.648,
  innerR: 0.603,
  floor: 0.1,
  shoulderStart: 1.38,
  neckY: 1.64,
  neckR: 0.33,
  neckInner: 0.285,
  lipR: 0.392,
  lipY: 2.03,
  center: 0.92,
};

/** Radius of the free space inside the jar at height y. */
export function jarInnerRadius(y: number): number {
  if (y < JAR.floor) return 0;
  if (y <= JAR.shoulderStart) return JAR.innerR;
  if (y <= JAR.neckY) {
    const t = (y - JAR.shoulderStart) / (JAR.neckY - JAR.shoulderStart);
    const e = Math.sin((t * Math.PI) / 2);
    return JAR.innerR + (JAR.neckInner - JAR.innerR) * e;
  }
  return JAR.neckInner;
}

/** The glass: a thick-walled solid of revolution, cut into small triangular facets like the reference. */
export function jarGeometry(segments = 18): THREE.BufferGeometry {
  return cached(`jar:${segments}`, () => {
    const { bodyR, innerR, floor, shoulderStart: s0, neckY, neckR, neckInner, lipR, lipY } = JAR;
    const rows = 11;
    const outer: [number, number][] = [[0, 0], [bodyR - 0.06, 0], [bodyR - 0.01, 0.04]];
    for (let i = 1; i <= rows; i++) outer.push([bodyR, 0.04 + ((s0 - 0.04) * i) / rows]);
    // A sloped shoulder with a soft crease at each end.
    for (let i = 1; i <= 3; i++) {
      const t = i / 3;
      outer.push([bodyR + (neckR - bodyR) * (t * 0.85 + 0.15 * t * t), s0 + (neckY - s0) * t]);
    }
    outer.push([neckR, neckY + 0.1], [neckR + 0.006, lipY - 0.17]);
    // The lip: a heavy rolled ring.
    outer.push([lipR - 0.02, lipY - 0.16], [lipR, lipY - 0.12], [lipR + 0.004, lipY - 0.05], [lipR - 0.012, lipY - 0.01], [lipR - 0.05, lipY]);
    const inner: [number, number][] = [[neckInner + 0.025, lipY], [neckInner, lipY - 0.04], [neckInner, neckY + 0.04]];
    for (let i = 3; i >= 1; i--) {
      const t = i / 3;
      inner.push([innerR + (neckInner - innerR) * (t * 0.85 + 0.15 * t * t), s0 + (neckY - s0) * t - 0.03]);
    }
    for (let i = rows; i >= 1; i--) inner.push([innerR, floor + 0.04 + ((s0 - floor - 0.07) * i) / rows]);
    inner.push([innerR - 0.05, floor], [0, floor]);
    const g = latheFacets([...outer, ...inner], segments, 0.016, 61, Math.PI / segments);
    // Faces a touch apart in tone, like real glass catching the room.
    return facet(g, ({ r }) => new THREE.Color(1, 1, 1).multiplyScalar(0.6 + r() * 0.4), 62);
  });
}

/** Cork stopper, origin at its bottom (sits inside the neck). */
export function corkGeometry(): THREE.BufferGeometry {
  return cached('cork', () => {
    const b = JAR.neckInner - 0.006;
    const top = JAR.neckInner + 0.008;
    const h = 0.32;
    const profile: [number, number][] = [
      [0, 0],
      [b, 0],
      [b + (top - b) * 0.5, h * 0.5],
      [top, h - 0.05],
      [top - 0.01, h - 0.015],
      [top - 0.045, h],
      [0, h],
    ];
    const g = latheFacets(profile, 11, 0.025, 73);
    const cork = color('#c9935c');
    return facet(g, ({ n, r }) => vary(cork, r, 0.12, n.y > 0.5 ? color('#e2b27a') : color('#a06b3a'), 0.4), 74);
  });
}
