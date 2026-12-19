// Screenshots of the start screen, lobby and a running game at desktop and phone sizes.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const r = await rig({ size: '1280,720' });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  for (const [label, width, height] of [['desk', 1280, 720], ['phone', 390, 844], ['wide', 844, 390]]) {
    const a = await r.open(`looks-${label}`, 'u1', 'Ada', { width, height });
    await sleep(2500);
    await a.shot(`${SHOTS}/${label}-start.png`);
    await a.eval('__siege.play()');
    await sleep(700);
    await a.shot(`${SHOTS}/${label}-lobby.png`);
    await a.eval("[...document.querySelectorAll('[data-act=\"start\"]')][0].click()");
    await sleep(1500);
    await a.eval('__siege.sim().players[0].money = 5000; __siege.sim().buildT = 1');
    await a.shot(`${SHOTS}/${label}-build.png`);
    check(errorsOf(a).length === 0, `${label}: console clean ${JSON.stringify(errorsOf(a)).slice(0, 300)}`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
