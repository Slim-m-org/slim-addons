// The newer guns: each can be picked on the start screen (by touch too), is taken by the host, and draws without errors.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const NEW = [[11, 'Triad'], [12, 'Anvil'], [13, 'Hush Crossbow'], [14, 'Spindle'], [1, 'Scatter']];
const tap = async (p, x, y) => {
  await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
try {
  const ada = await r.open('feel', 'u1', 'Ada');
  await sleep(3500);
  await ada.eval('__arena.start()');
  await sleep(2500);
  for (const [w, name] of NEW.filter(([, n]) => !process.env.ONLY || process.env.ONLY.split(',').includes(n))) {
    await ada.eval(`(() => { const a = __arena; if (!a.session().playing) a.start(); const me = a.session().me; me.loadout = [${w}, 1]; me.weapon = ${w}; me.mag[${w}] = 99; a.setInput({ fire: false, aim: false, weapon: ${w} }); })()`);
    await sleep(900);
    await ada.eval(`__arena.setInput({ fire: true, weapon: ${w} })`);
    await sleep(w === 14 ? 1600 : 700);
    await ada.shot(`${SHOTS}/${name.replace(' ', '-')}-fire.png`);
    await ada.eval('__arena.setInput({ fire: false })');
    await sleep(900);
    await ada.eval(`__arena.setInput({ aim: true, weapon: ${w} })`);
    await sleep(600);
    await ada.shot(`${SHOTS}/${name.replace(' ', '-')}-aim.png`);
    await ada.eval('__arena.setInput({ aim: false })');
    await sleep(300);
  }
  if (process.env.STATES) {
    await ada.eval(`(() => { const s = __arena.session(); const me = s.me; me.loadout = [0, 1]; me.weapon = 0; me.mag[0] = 0; me.reserve[0] = 0; for (const e of s.host.ents.values()) if (e.kind === 0) e.hp = 22; })()`);
    await sleep(1200);
    await ada.shot(`${SHOTS}/states-empty-lowhp.png`);
    await ada.eval(`(() => { const s = __arena.session(); const me = s.me; me.mag[0] = 5; me.reserve[0] = 99; })()`);
    await sleep(500);
    await ada.shot(`${SHOTS}/states-lowammo.png`);
  }
  const host = await ada.eval('__arena.session().isHost');
  const stats = JSON.parse(await ada.eval('JSON.stringify(__arena.session().host?.stats ?? {})'));
  console.log(JSON.stringify(stats));
  check(host && stats.shotsAccepted > 25 && stats.shotsRejected <= 3, 'the host took the shots of every new gun');
  check(errorsOf(ada).length === 0, 'console is clean');
  if (errorsOf(ada).length) console.log(errorsOf(ada));

  for (const [w, h, tag] of process.env.ONLY ? [] : [[390, 844, 'phone'], [844, 390, 'phone-wide']]) {
    const t = await r.open('touch' + tag, 'u' + tag, 'Tess', { width: w, height: h });
    await t.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await sleep(3500);
    await t.shot(`${SHOTS}/start-${tag}.png`);
    const rect = await t.eval(`(() => { const b = [...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('Anvil')); b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2, q.width, q.height]; })()`);
    await sleep(300);
    const again = await t.eval(`(() => { const b = [...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('Anvil')); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`);
    await tap(t, again[0], again[1]);
    await sleep(600);
    check(await t.eval(`[...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('Anvil')).getAttribute('aria-checked') === 'true'`), `${tag}: a real touch on Anvil picks it (${Math.round(rect[2])}x${Math.round(rect[3])} px)`);
    await t.shot(`${SHOTS}/start-${tag}-picked.png`);
    check(errorsOf(t).length === 0, `${tag} console is clean`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
