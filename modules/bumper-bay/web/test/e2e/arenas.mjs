// Every arena, mode and twist in a real page: the lobby, a round in play, and a clean console.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const click = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e || e.disabled) return false; e.click(); return true; })()`);
const set = (p, c) => p.eval(`__bay.session.command(${JSON.stringify({ c: 'set', ...c })})`);

const sizes = { desk: [1280, 720], phone: [390, 844], land: [844, 390] };
const only = process.env.SIZES ? process.env.SIZES.split(',') : Object.keys(sizes);
const r = await rig({ port: Number(process.env.PORT ?? 8815) });
try {
  for (const label of only) {
    const [w, h] = sizes[label];
    const a = await r.open(`arenas-${label}`, 'u1', 'Ada', { width: w, height: h });
    await sleep(2200);
    await click(a, '[data-act=play]');
    await sleep(600);
    await set(a, { bots: 2, fill: 5, mod: 0 });
    const names = ['pond', 'whirlpool', 'crossroads', 'rapids', 'twin'];
    const ids = [0, 1, 6, 7, 8];
    for (let i = 0; i < names.length; i++) {
      await set(a, { arena: ids[i], mode: 0 });
      await sleep(500);
      if (label !== 'land' || i === 0) await a.shot(`${SHOTS}/${label}-lobby-${names[i]}.png`);
      await click(a, '[data-act=start]');
      await sleep(3600);
      await a.eval('__bay.warp(7)');
      await sleep(900);
      await a.shot(`${SHOTS}/${label}-play-${names[i]}.png`);
      check(await a.eval('__bay.state().ar') === ids[i], `${label}: ${names[i]} is the arena in play`);
      await a.eval('__bay.session.host.toLobby()');
      await sleep(300);
    }
    for (const [mode, name] of [[1, 'teams'], [2, 'hill']]) {
      await set(a, { arena: 0, mode, mod: 0 });
      await click(a, '[data-act=start]');
      await sleep(1500);
      await a.shot(`${SHOTS}/${label}-count-${name}.png`);
      await sleep(3500);
      await a.shot(`${SHOTS}/${label}-play-${name}.png`);
      await a.eval('__bay.session.host.toLobby()');
      await sleep(300);
    }
    await set(a, { arena: 8, mode: 2, mod: 0 });
    await click(a, '[data-act=start]');
    await sleep(5000);
    await a.shot(`${SHOTS}/${label}-play-hill-twin.png`);
    await a.eval('__bay.session.host.toLobby()');
    await sleep(300);
    await set(a, { arena: 7, mode: 0, mod: 2 });
    await click(a, '[data-act=start]');
    await sleep(5000);
    await a.shot(`${SHOTS}/${label}-play-gale.png`);
    check(errorsOf(a).length === 0, `${label}: console is clean ${JSON.stringify(errorsOf(a)).slice(0, 300)}`);
  }
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
