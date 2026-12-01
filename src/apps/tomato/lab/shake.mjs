// Drag the jar in the lab (idle state) and screenshot mid-shake: node shake.mjs out.png
import { launch, sleep } from './cdp.mjs';
const [out = 'out/shake.png'] = process.argv.slice(2);
const b = await launch({ w: 1288, h: 828 });
try {
  await b.goto('http://localhost:5173/src/apps/tomato/lab/index.html?shot=idle');
  await sleep(8000);
  const move = (type, x, y) => b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await move('mouseMoved', 1040, 500);
  await move('mousePressed', 1040, 500);
  for (let i = 1; i <= 20; i++) { await move('mouseMoved', 1040 - i * 9, 500 - i * 3); await sleep(16); }
  await sleep(250);
  await b.shot(out);
  await move('mouseReleased', 860, 440);
  await sleep(2500);
  await b.shot(out.replace('.png', '-after.png'));
  if (b.logs.length) console.log([...new Set(b.logs)].join('\n'));
} finally { b.close(); }
