// All nine shapes, dark and light, to look at.
import { mkdirSync } from 'node:fs';
import { SHOTS, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8816) });
try {
  for (const dark of [true, false]) {
    const a = await r.open(`col${dark}`, 'u1', 'Ada', { width: 900, height: 330, dark, extra: dark ? '' : '&theme=light' });
    await sleep(1500);
    await a.eval(`(() => { document.documentElement.classList.toggle('light', ${!dark}); __sf.renderer.retheme(); const c = document.createElement('canvas'); c.width = 900; c.height = 330; c.style.cssText = 'position:fixed;inset:0;z-index:99'; document.body.append(c); const x = c.getContext('2d'); x.fillStyle = __sf.renderer.theme.page; x.fillRect(0, 0, 900, 330); for (let k = 0; k < 9; k++) __sf.swatch(x, k, 40 + (k % 5) * 170, k < 5 ? 50 : 190, 110); })()`);
    await sleep(300);
    await a.shot(`${SHOTS}/colours-${dark ? 'dark' : 'light'}.png`);
    await a.close();
  }
} finally { await r.close(); }
