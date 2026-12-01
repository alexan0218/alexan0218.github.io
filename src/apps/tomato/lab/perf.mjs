/**
 * Render cost of the Today scene: draw calls and triangles per frame, and how many frames it draws per second
 * while idle (it should pace itself to about half the display rate).
 *   node src/apps/tomato/lab/perf.mjs [query]
 */
import { launch, sleep } from './cdp.mjs';
const query = process.argv[2] ?? 'shot=ref';
const b = await launch({ w: 1288, h: 828 });
try {
  await b.send('Page.enable');
  await b.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const s = (window.__gl = { draws: 0, tris: 0, frames: 0, passes: 0 });
      const P = WebGL2RenderingContext.prototype;
      const prim = (mode, count) => (mode === 4 ? count / 3 : 0);
      for (const [name, idx] of [['drawElements', 1], ['drawArrays', 2]]) {
        const orig = P[name];
        P[name] = function (mode, ...rest) { s.draws++; s.tris += prim(mode, rest[idx - 1]); return orig.call(this, mode, ...rest); };
      }
      for (const name of ['drawElementsInstanced', 'drawArraysInstanced']) {
        const orig = P[name];
        P[name] = function (mode, a, b, c, n) { s.draws++; s.tris += prim(mode, name === 'drawArraysInstanced' ? b : a) * (n ?? 1); return orig.apply(this, arguments); };
      }
      const raf = window.requestAnimationFrame;
      let last = 0;
      window.requestAnimationFrame = (cb) => raf((t) => { const before = s.draws; cb(t); if (s.draws > before && t !== last) { s.frames++; last = t; } });
    })();`,
  });
  await b.goto(`http://localhost:5173/src/apps/tomato/lab/index.html?${query}`);
  await sleep(9000); // load and settle
  await b.evaluate(`(() => { const s = window.__gl; s.draws = 0; s.tris = 0; s.frames = 0; })()`);
  await sleep(3000);
  const s = await b.evaluate(`window.__gl`);
  const canvas = await b.evaluate(`(() => { const c = document.querySelector('canvas'); return c.width + '×' + c.height; })()`);
  console.log(`canvas ${canvas} | idle frames drawn ${(s.frames / 3).toFixed(1)}/s | per frame: ${Math.round(s.draws / s.frames)} draw calls, ${Math.round(s.tris / s.frames / 1000)}k triangles (all passes: shadow, reflection, main)`);
} finally {
  b.close();
}
