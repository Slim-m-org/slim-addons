// Takes screenshots of the real page at several sizes, for looking at.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const TAG = (process.env.DARK ? 'dark-' : '') + (process.env.TAG ?? '');
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
const r = await rig({ port: Number(process.env.PORT ?? 8816), size: '1400,900' });
try {
  const sizes = (process.env.SIZES ?? 'desk,phone,land').split(',').map((n) => [n, ...{ desk: [1280, 720], phone: [390, 844], land: [844, 390], tab: [1024, 768] }[n]]);
  for (const [name, w, h] of sizes) {
    const a = await r.open(`s-${name}`, 'u1', 'Ada', { width: w, height: h, dark: !!process.env.DARK, touch: !!process.env.TOUCH || name !== 'desk' });
    await sleep(1800);
    await a.shot(`${SHOTS}/${TAG}${name}-start.png`);
    await click(a, '[data-act=play]');
    await sleep(600);
    await a.shot(`${SHOTS}/${TAG}${name}-lobby.png`);
    await a.eval(`__sf.session.command({ c: 'set', mode: ${process.env.MODE ?? 0}, bots: ${process.env.BOTS ?? 5}, botLevel: 2, rounds: 3 })`);
    await a.eval(`__sf.session.command({ c: 'start' })`);
    await sleep(1800);
    await a.shot(`${SHOTS}/${TAG}${name}-count.png`);
    await sleep(9000);
    await a.shot(`${SHOTS}/${TAG}${name}-play.png`);
    console.log(name, JSON.stringify(errorsOf(a)).slice(0, 300));
    await a.close();
  }
} finally {
  await r.close();
}
