/**
 * Scripted check of the Tomato app inside alexOS (dev server on :5173):
 *   node src/apps/tomato/lab/e2e.mjs
 * Covers the duration wheel, the debug clock, the foreground rule (background and close end the session),
 * the harvest, log deletion with undo, and the shelf. Screenshots land in lab/out/e2e-*.png.
 */
import { launch, sleep } from './cdp.mjs';

const b = await launch({ w: 1440, h: 900 });
const ok = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };
// Import the very module instances the app loaded (Vite adds ?t= to edited files, and a different URL is a
// different module with its own state).
const mod = (path) => `(await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('${path}')) ?? '${path}'))`;
const os = `const W = ${mod('/src/os/store/windows.ts')}.useWindows; const T = ${mod('/src/apps/tomato/store.ts')}; const F = T.useFocus; const J = T.useJars;`;
const tomatoId = `W.getState().windows.find((w) => w.appId === 'tomato')?.id`;
/** Wait until a harvest in progress has landed (Start is disabled until then). */
const harvested = async () => {
  for (let i = 0; i < 40; i++) {
    if (!(await b.evaluate(`(async () => { ${os} return F.getState().pendingHarvest; })()`))) return;
    await sleep(250);
  }
};
try {
  await b.goto('http://localhost:5173/?open=tomato&debug=1');
  await sleep(5000);
  await b.evaluate(`(async () => { ${os} const w = W.getState(); w.windows.filter((x) => x.appId !== 'tomato').forEach((x) => w.close(x.id)); const id = ${tomatoId}; w.setBounds(id, { x: 60, y: 50, w: 1288, h: 780 }); })()`);
  await sleep(2500);
  await b.shot('out/e2e-1-idle.png');

  // Wheel: arrow down on the minutes wheel adds a minute; the seconds wheel takes 30.
  await b.click('.picker .wheel:first-child .wheel-drum');
  await b.key('ArrowDown');
  await sleep(300);
  let setMs = await b.evaluate(`(async () => { ${os} return F.getState().setMs; })()`);
  ok(setMs === 26 * 60000, `minutes wheel: 26 min (got ${setMs / 60000})`);
  await b.evaluate(`(async () => { const d = document.querySelectorAll('.wheel-drum')[1]; d.scrollTop = 30 * 34; d.dispatchEvent(new Event('scroll')); })()`);
  await sleep(600);
  setMs = await b.evaluate(`(async () => { ${os} return F.getState().setMs; })()`);
  ok(setMs === 26 * 60000 + 30000, `seconds wheel: 26:30 (got ${setMs / 1000}s)`);

  // Start, then speed up with the debug clock.
  await b.click('.t-btn.fill');
  await sleep(400);
  await b.click('.tomato-debug .seg button:nth-child(4)'); // 300×
  await sleep(2600);
  const run = await b.evaluate(`(async () => { ${os} const s = F.getState(); return { status: s.status, clock: document.querySelector('.tomato-clock')?.textContent, stage: document.querySelector('.tomato-status')?.textContent }; })()`);
  ok(run.status === 'running', `running at 300× (${run.clock}, ${run.stage})`);
  await b.shot('out/e2e-2-running.png');

  // Sent to the background: the session ends and is logged.
  await b.evaluate(`(async () => { ${os} W.getState().minimize(${tomatoId}); })()`);
  await sleep(500);
  let st = await b.evaluate(`(async () => { ${os} const days = Object.values(J.getState().days).flat(); return { status: F.getState().status, n: days.length, last: days[days.length - 1] }; })()`);
  ok(st.status === 'idle' && st.n === 1 && st.last.reason === 'background', `background ends the session (${st.status}, ${st.n} logged, ${st.last?.reason}, ${Math.round(st.last?.focusMs / 60000)} min)`);
  await b.evaluate(`(async () => { ${os} W.getState().open('tomato'); })()`);
  await sleep(1500);
  const note = await b.evaluate(`document.querySelector('.tomato-note')?.textContent ?? ''`);
  ok(/background/.test(note), `notice shown: "${note}"`);

  // Closed: the same.
  await harvested();
  await b.click('.t-btn.fill');
  await sleep(2600);
  await b.evaluate(`(async () => { ${os} W.getState().close(${tomatoId}); })()`);
  await sleep(600);
  st = await b.evaluate(`(async () => { ${os} const days = Object.values(J.getState().days).flat(); return { status: F.getState().status, n: days.length, last: days[days.length - 1] }; })()`);
  ok(st.status === 'idle' && st.n === 2 && st.last.reason === 'closed', `closing ends the session (${st.status}, ${st.n} logged, ${st.last?.reason})`);

  // A full session: Finish, then watch the harvest.
  await b.evaluate(`(async () => { ${os} const id = W.getState().open('tomato'); await new Promise((r) => setTimeout(r, 50)); W.getState().setBounds(id, { x: 60, y: 50, w: 1288, h: 780 }); })()`);
  await sleep(3500);
  await harvested();
  await b.click('.t-btn.fill');
  await sleep(300);
  await b.click('.tomato-debug .chip:nth-of-type(2)'); // Finish
  await sleep(1500);
  await b.shot('out/e2e-3-harvest.png');
  await sleep(3500);
  st = await b.evaluate(`(async () => { ${os} const days = Object.values(J.getState().days).flat(); return { status: F.getState().status, n: days.length, last: days[days.length - 1], pending: F.getState().pendingHarvest }; })()`);
  ok(st.n === 3 && st.last.reason === 'done' && st.last.completed && !st.pending, `finish harvests a ripe tomato (${st.last?.reason}, pending ${st.pending})`);
  await b.shot('out/e2e-4-after.png');

  // Log: delete one, undo.
  await b.click('.t-tabs button:nth-child(3)');
  await sleep(600);
  await b.shot('out/e2e-5-log.png');
  const rows = await b.evaluate(`document.querySelectorAll('.session-list li').length`);
  ok(rows === 3, `log lists 3 sessions (${rows})`);
  await b.click('.session-list li .del');
  await sleep(300);
  const after = await b.evaluate(`document.querySelectorAll('.session-list li').length`);
  ok(after === 2, `delete removes a row (${after})`);
  await b.click('.tomato-toast button');
  await sleep(300);
  ok((await b.evaluate(`document.querySelectorAll('.session-list li').length`)) === 3, 'undo restores it');

  // Shelf.
  await b.click('.t-tabs button:nth-child(2)');
  await sleep(3000);
  await b.shot('out/e2e-6-shelf.png');

  // Narrow window: the panel moves under the scene.
  await b.click('.t-tabs button:nth-child(1)');
  await b.evaluate(`(async () => { ${os} W.getState().setBounds(${tomatoId}, { x: 400, y: 50, w: 420, h: 780 }); })()`);
  await sleep(3000);
  await b.shot('out/e2e-7-narrow.png');
  if (b.logs.length) console.log('console:\n' + [...new Set(b.logs)].slice(0, 15).join('\n'));
} finally {
  b.close();
}
