/**
 * Compare a lab screenshot with the reference render: per-region mean colors and a side-by-side image.
 *   node src/apps/tomato/lab/compare.mjs <shot.png> <reference.png> <outdir>
 * The reference is the 1536×1024 mock; its window content sits at (115, 113) and is 1288×828.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [shotPng, refPng, dir] = process.argv.slice(2);
const bmp = (png, name, crop) => {
  const out = join(dir, name + '.bmp');
  const args = ['-s', 'format', 'bmp'];
  if (crop) args.push('-c', String(crop.h), String(crop.w), '--cropOffset', String(crop.y), String(crop.x));
  execFileSync('sips', [...args, png, '--out', out], { stdio: 'ignore' });
  return out;
};
function read(path) {
  const b = readFileSync(path);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), bpp = b.readUInt16LE(28);
  const h = Math.abs(hRaw), Bpp = bpp / 8, stride = Math.ceil((w * Bpp) / 4) * 4;
  const px = (x, y) => { const row = hRaw > 0 ? h - 1 - y : y; const i = off + row * stride + x * Bpp; return [b[i + 2], b[i + 1], b[i]]; };
  return { w, h, px };
}
const ref = read(bmp(refPng, 'ref', { x: 115, y: 113, w: 1288, h: 828 }));
const shot = read(bmp(shotPng, 'shot'));
const mean = (img, [x0, y0, x1, y1]) => {
  let r = 0, g = 0, b = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = img.px(x, y); r += p[0]; g += p[1]; b += p[2]; n++; }
  return [r / n, g / n, b / n].map(Math.round);
};
// Regions in window-content coordinates (reference x - 115, y - 113).
const R = {
  'wall top-left': [400, 30, 480, 90], 'wall top-mid': [790, 30, 870, 90], 'wall top-right': [1180, 30, 1270, 90],
  'wall mid-left': [395, 290, 440, 340], 'wall behind jar': [825, 290, 865, 340], 'wall mid-right': [1225, 290, 1275, 340],
  'table back-left': [395, 527, 445, 547], 'table back-mid': [785, 527, 845, 547], 'table back-right': [1225, 527, 1275, 547],
  'table front-left': [395, 767, 485, 817], 'table front-mid': [765, 767, 845, 817], 'table front-right': [1215, 767, 1280, 817],
  'pot front': [585, 600, 640, 680], 'pot rim': [560, 500, 600, 530], 'soil': [660, 527, 690, 540],
  'stake': [583, 190, 597, 280], 'leaf top-left': [470, 175, 495, 195], 'leaf right-mid': [745, 228, 775, 258],
  'flower': [655, 152, 670, 167], 'hanging tomato': [690, 310, 770, 380],
  'cork': [1005, 172, 1075, 187], 'jar glass empty': [915, 357, 965, 427], 'jar glass right': [1155, 357, 1185, 427],
  'jar tomatoes': [940, 500, 1110, 660], 'panel top': [35, 37, 335, 137], 'panel bottom': [35, 687, 335, 787],
  'clock': [45, 270, 330, 370], 'pause button': [75, 497, 115, 537],
};
const pad = (s, n) => String(s).padEnd(n);
let total = 0, n = 0;
console.log(pad('region', 18), pad('reference', 16), pad('render', 16), 'Δ');
for (const [k, r] of Object.entries(R)) {
  const a = mean(ref, r), b = mean(shot, r);
  const d = Math.round(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
  total += d; n++;
  console.log(pad(k, 18), pad(a.join(','), 16), pad(b.join(','), 16), d);
}
console.log('mean Δ', (total / n).toFixed(1));
// Side by side for eyeballing.
execFileSync('sips', ['-s', 'format', 'png', join(dir, 'ref.bmp'), '--out', join(dir, 'ref-crop.png')], { stdio: 'ignore' });
