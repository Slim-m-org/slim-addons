// Steps the game by hand through a gigachad flex: wind-up, impact and aftermath, at tier 0 and 3, desktop and phone.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ size: '1280,720' });
const click = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
try {
  for (const [size, w, h, touch] of [['desk', 1280, 720, false], ['phone', 390, 844, true]]) {
    for (const [tier, theme] of [[0, 'light'], [3, 'dark']]) {
      const p = await r.open(`slam-${size}-${tier}`, 'u1', 'Ada', { width: w, height: h, touch, extra: `&theme=${theme}` });
      await sleep(1800);
      await p.eval('__siege.play()');
      await sleep(400);
      await click(p, '[data-act=start]');
      await sleep(1200);
      const set = await p.eval(`(() => { const s = __siege.sim(); s.players[0].money = 999999; s.buildT = 999;
        const c = __siege.bestCell(2); const r = s.place(0, 2, c[0], c[1]); const t = s.towers.find((x) => x.id === r.id);
        for (let i = 0; i < ${tier}; i++) s.upgrade(0, t.id, 0);
        let n = 0; for (let k = 0; k < 400 && n < 9; k++) { const e = s.addEnemy([0, 0, 1, 2, 4][n % 5], 0, 0.5 + k * 0.28, 1); if (Math.hypot(e.x - t.x, e.y - t.y) > t.st.rad * 0.9) { s.enemies.pop(); } else { e.hp = e.maxhp = 1e6; n++; } }
        t.cd = 0; __siege.hold(true); return n; })()`);
      check(set >= 5, `${size} tier ${tier}: ${set} enemies in range`);
      await p.eval('document.querySelector("[data-act=start-wave],[data-act=skip]")?.click()');
      await sleep(200);
      let seen = false;
      for (let i = 0; i < 90 && !seen; i++) {
        await p.eval('__siege.step(1 / 30)');
        seen = await p.eval('__siege.sim().towers[0].cd > 0.5');
      }
      if (!seen) console.log(await p.eval('JSON.stringify({ t: __siege.sim().towers.map((t) => [t.kind, t.a, t.cd]), n: __siege.sim().enemies.length, ph: __siege.sim().phase, over: __siege.sim().over, host: __siege.session.isHost, ev: __siege.fx.charges.length, tt: __siege.sim().t })'));
      check(seen, `${size} tier ${tier}: wind-up started`);
      await p.eval('__siege.step(0.1)');
      await sleep(150);
      await p.shot(`${SHOTS}/slam-${size}-t${tier}-1windup.png`);
      await p.eval('__siege.step(0.1)');
      await sleep(150);
      await p.shot(`${SHOTS}/slam-${size}-t${tier}-2impact.png`);
      await p.eval('__siege.step(0.35)');
      await sleep(150);
      await p.shot(`${SHOTS}/slam-${size}-t${tier}-3after.png`);
      check(await p.eval('__siege.fx.cracks.length > 0'), `${size} tier ${tier}: ground cracked`);
      check(errorsOf(p).length === 0, `${size} tier ${tier}: console clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
      await p.close();
      r.pages.splice(r.pages.indexOf(p), 1);
    }
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
