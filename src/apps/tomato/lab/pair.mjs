// Side by side: the reference and a render, cropped to the same region (content coords), scaled up.
//   node pair.mjs shot.png x y w h out.png [zoom]
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch, sleep } from './cdp.mjs';
const [shot, x, y, w, h, out, zoom = '1.5'] = process.argv.slice(2);
const z = Number(zoom);
const img = (f) => 'file://' + resolve(f);
const cell = (src) => `<div style="width:${w * z}px;height:${h * z}px;background:url(${src}) ${-x * z}px ${-y * z}px / ${1288 * z}px ${828 * z}px no-repeat"></div>`;
const html = `<body style="margin:0;background:#000;display:flex;gap:6px">${cell(img('out/ref-crop.png'))}${cell(img(shot))}</body>`;
const W = Math.round(w * z * 2 + 6), H = Math.round(h * z);
const b = await launch({ w: W, h: H });
try {
  writeFileSync('out/_pair.html', html);
  await b.goto('file://' + resolve('out/_pair.html'));
  await sleep(800);
  await b.shot(out, { x: 0, y: 0, width: W, height: H });
} finally { b.close(); }
