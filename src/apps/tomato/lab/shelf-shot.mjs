import { launch, sleep } from './cdp.mjs';
const [out = 'out/shelf.png', w = '1288', h = '828'] = process.argv.slice(2);
const b = await launch({ w: +w, h: +h });
try {
  await b.goto(`http://localhost:5173/src/apps/tomato/lab/index.html?shot=shelf&w=${w}&h=${h}`);
  await sleep(4000);
  await b.click('.t-tabs button:nth-child(2)');
  await sleep(4000);
  await b.shot(out);
  if (b.logs.length) console.log([...new Set(b.logs)].join('\n'));
} finally { b.close(); }
