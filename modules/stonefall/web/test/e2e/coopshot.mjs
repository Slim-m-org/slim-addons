// A co-op board with a stack near the top, to see the lanes and the warning.
import { SHOTS, hostFirst, rig, sleep } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  const a0 = await r.open('cs', 'u1', 'Ada', { width: 1280, height: 720, dark: true });
  const b0 = await r.open('cs', 'u2', 'Bo', { width: 700, height: 500, dark: true });
  await sleep(1500);
  const [a, b] = await hostFirst(a0, b0);
  await a.eval(`document.querySelector('[data-act=play]').click()`);
  await b.eval(`document.querySelector('[data-act=play]').click()`);
  await sleep(500);
  await a.eval(`__sf.session.command({ c: 'set', mode: 1, bots: 1, botLevel: 2, rounds: 3 }); __sf.session.command({ c: 'start' })`);
  await sleep(6000);
  await a.eval(`(() => { const g = __sf.session.host.coop; for (let y = 8; y < g.h; y++) for (let x = 0; x < g.w; x++) if ((x + y) % 7 !== 0) g.cells[y * g.w + x] = 1 + ((x * 3 + y) % 9); __sf.session.local.engine.settle(); })()`);
  await sleep(1500);
  await a.shot(`${SHOTS}/coop-danger.png`);
  await b.shot(`${SHOTS}/coop-guest.png`);
} finally { await r.close(); }
