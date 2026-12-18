import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';
mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '1280,720' });
try {
  const ada = await r.open('r1', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(6000);
  await ada.shot(`${SHOTS}/start.png`);
  console.log(JSON.stringify(errorsOf(ada)));
  console.log(JSON.stringify(ada.logs.slice(0, 10)));
} finally { await r.close(); }
process.exit(0);
