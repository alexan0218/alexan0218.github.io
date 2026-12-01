/**
 * Fit the camera to landmarks measured on the reference render (window-content pixels, 911×828 stage).
 *   node src/apps/tomato/lab/fit-camera.mjs
 */
import * as THREE from 'three';

const W = 911, H = 828, PANEL = 377;
const P = (x, y, z) => new THREE.Vector3(x, y, z);
// [3D point, reference pixel in window content coords]
const marks = [
  [P(-0.97, 2.78, -0.05), [589, 22]], // stake top
  [P(-0.83, 0, 0.36), [625, 712]], // pot bottom, front
  [P(-0.83, 0.84, 0.47), [625, 551]], // pot rim top, front
  [P(-0.83, 0.84, -0.47), [625, 492]], // pot rim top, back
  [P(-1.3, 0.84, 0), [507, 520]], // pot rim, left
  [P(-0.36, 0.84, 0), [743, 520]], // pot rim, right
  [P(0.84, 0, 0.645), [1041, 722]], // jar bottom, front
  [P(0.84, 2.22, 0), [1047, 177]], // cork top center
  [P(0.195, 1.0, 0), [875, 470]], // jar left side
  [P(1.485, 1.0, 0), [1203, 470]], // jar right side
];
function err([fov, el, d, tx, ty, sy = 1]) {
  const cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 100);
  const target = P(tx, ty, 0);
  cam.position.set(tx, ty + d * Math.sin(el), d * Math.cos(el));
  cam.lookAt(target);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  let e = 0;
  const out = [];
  for (const [p, [px, py]] of marks) {
    const v = p.clone().setY(p.y * sy).project(cam);
    const sx = PANEL + ((v.x + 1) / 2) * W;
    const qy = ((1 - v.y) / 2) * H;
    out.push([Math.round(sx), Math.round(qy), px, py]);
    e += (sx - px) ** 2 + (qy - py) ** 2;
  }
  return { e: Math.sqrt(e / marks.length), out };
}
const fixFov = Number(process.argv[2] ?? 28);
const fixEl = (Number(process.argv[3] ?? 14) * Math.PI) / 180;
let best = [fixFov, fixEl, 6.6, 0, 1.2, 1];
let be = err(best).e;
const steps = [2, 0.02, 0.3, 0.05, 0.05, 0.02];
for (let iter = 0; iter < 4000; iter++) {
  const k = 2 + (iter % 4);
  const s = steps[k] * (iter < 2000 ? 1 : 0.25);
  for (const dir of [1, -1]) {
    const cand = best.slice();
    cand[k] += dir * s;
    if (cand[0] < 8 || cand[0] > 60) continue;
    const ce = err(cand).e;
    if (ce < be) { best = cand; be = ce; }
  }
}
const r = err(best);
console.log('fov', best[0].toFixed(2), 'elevation°', ((best[1] * 180) / Math.PI).toFixed(2), 'distance', best[2].toFixed(3), 'target', best[3].toFixed(3), best[4].toFixed(3), 'y-scale', best[5].toFixed(3), 'rms px', be.toFixed(1));
for (const o of r.out) console.log(o.join('\t'));
// Where does the table's back edge land for a few wall depths?
const [fov, el, d, tx, ty] = best;
const cam = new THREE.PerspectiveCamera(fov, W / H, 0.1, 100);
cam.position.set(tx, ty + d * Math.sin(el), d * Math.cos(el));
cam.lookAt(P(tx, ty, 0));
cam.updateMatrixWorld();
for (const z of [-1.5, -2, -2.4, -3, -4, -6]) {
  const v = P(0, 0, z).project(cam);
  console.log('wall z', z, '→ y px', Math.round(((1 - v.y) / 2) * H), '(reference: 512)');
}
