// A late wave with upgraded towers on both maps, in both themes (passed in the page address), at desktop and phone size.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ size: '1280,720', max: 4 });
const click = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
const KINDS = [0, 1, 2, 3, 4, 5, 6, 7, 1, 4, 0, 5, 2, 7];
try {
  for (const [size, w, h, touch] of [['desk', 1280, 720, false], ['phone', 390, 844, true]]) {
    for (const level of [0, 1]) {
      for (const theme of ['light', 'dark']) {
        const p = await r.open(`late-${size}-${level}-${theme}`, 'u1', 'Ada', { width: w, height: h, touch, extra: `&theme=${theme}` });
        await sleep(1800);
        check(await p.eval("document.documentElement.classList.contains('light')") === (theme === 'light'), `${size} L${level}: ${theme} theme applied`);
        await p.eval('__siege.play()');
        await sleep(400);
        await click(p, `[data-act=level][data-v="${level}"]`);
        await sleep(300);
        await click(p, '[data-act=start]');
        await sleep(500);
        const built = await p.eval(`(() => { const s = __siege.sim(); s.players[0].money = 999999; let n = 0;
          for (const k of ${JSON.stringify(KINDS)}) { const c = __siege.bestCell(k); if (c && s.place(0, k, c[0], c[1])) n++; }
          for (const t of s.towers) { for (let i = 0; i < 3; i++) s.upgrade(0, t.id, 0); for (let i = 0; i < 2; i++) s.upgrade(0, t.id, 1); }
          s.wave = 17; s.buildT = 0.2; return n; })()`);
        check(built >= 8, `${size} L${level} ${theme}: ${built} towers placed`);
        await sleep(9000);
        await p.shot(`${SHOTS}/late-${size}-L${level}-${theme}.png`);
        check(errorsOf(p).length === 0, `${size} L${level} ${theme}: console clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
        await p.close();
        r.pages.splice(r.pages.indexOf(p), 1);
      }
    }
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
