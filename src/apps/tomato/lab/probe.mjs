// Mean color of rectangles (content coords) in the reference and a render: node probe.mjs out/rN.png x0,y0,x1,y1 ...
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
function read(path) {
  const b = readFileSync(path);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), bpp = b.readUInt16LE(28);
  const h = Math.abs(hRaw), Bpp = bpp / 8, stride = Math.ceil((w * Bpp) / 4) * 4;
  return (x, y) => { const row = hRaw > 0 ? h - 1 - y : y; const i = off + row * stride + x * Bpp; return [b[i + 2], b[i + 1], b[i]]; };
}
const [shot, ...rects] = process.argv.slice(2);
execFileSync('sips', ['-s', 'format', 'bmp', shot, '--out', 'out/probe.bmp'], { stdio: 'ignore' });
const A = read('out/ref.bmp'), B = read('out/probe.bmp');
const mean = (px, [x0, y0, x1, y1]) => { let r = 0, g = 0, b = 0, n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = px(x, y); r += p[0]; g += p[1]; b += p[2]; n++; } return [r / n, g / n, b / n].map(Math.round); };
for (const s of rects) { const r = s.split(',').map(Number); console.log(s.padEnd(20), 'ref', mean(A, r).join(',').padEnd(12), 'render', mean(B, r).join(',')); }
