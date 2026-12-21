// The newer guns: each can be picked on the start screen (by touch too), is taken by the host, and draws without errors.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, frames, rig, seated, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const shots = [];
const SIDEARMS = [1, 12, 13];
const NEW = [[11, '5.56 Burst Carbine'], [12, '.50 Hand Cannon'], [13, 'Crossbow'], [14, 'Rotary Chaingun'], [1, '12-Gauge Pump']];
const accepted = (p) => p.eval('__arena.session().host?.stats.shotsAccepted ?? 0');
const setup = (p) => p.eval(`[...document.querySelectorAll('#overlay button')].find((x) => x.textContent.trim() === 'Match setup' && x.offsetParent)?.click()`);
const tap = async (p, x, y) => {
  await p.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await p.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
try {
  const ada = await r.open('feel', 'u1', 'Ada');
  await seated(ada);
  await ada.eval('__arena.start()');
  await waitFor(ada, '__arena.session().me.alive', 10000, 50);
  for (const [w, name] of NEW.filter(([, n]) => !process.env.ONLY || process.env.ONLY.split(',').includes(n))) {
    const kit = JSON.stringify(SIDEARMS.includes(w) ? [0, w] : [w, 1]);
    await ada.eval(`(() => { const a = __arena; if (!a.session().playing) a.start(); const s = a.session(); const me = s.me; me.loadout = ${kit}; s.setKit(${kit}); me.weapon = ${w}; me.mag[${w}] = 99; s.host.ents.get(s.mySlot).mag[${w}] = 99; a.setInput({ fire: false, aim: false, weapon: ${w} }); })()`);
    // The host judges a shot only from a gun in the loadout it was told of.
    await waitFor(ada, `(() => { const h = __arena.session().host; return h.loadoutOf(h.ents.get(__arena.session().mySlot)).includes(${w}); })()`, 8000, 50);
    await frames(ada, 20);
    const base = await accepted(ada);
    // A held press fires a semi automatic gun once and the spindle needs a long hold, so each round holds, lets go, and asks the host again.
    for (let i = 0; i < 8 && (await accepted(ada)) < base + 2; i++) {
      const had = await accepted(ada);
      await ada.eval(`__arena.setInput({ fire: true, weapon: ${w} })`);
      await waitFor(ada, `__arena.session().host.stats.shotsAccepted > ${had}`, 2000, 50);
      await ada.eval(`__arena.setInput({ fire: false, weapon: ${w} })`);
      // The next press is only heard once the gun's own wait between shots (the slowest is 0.7 s) is over.
      await frames(ada, 50);
    }
    shots.push([name, (await accepted(ada)) - base]);
    await ada.eval(`__arena.setInput({ fire: true, weapon: ${w} })`);
    await frames(ada, 10);
    await ada.shot(`${SHOTS}/${name.replace(' ', '-')}-fire.png`);
    await ada.eval('__arena.setInput({ fire: false })');
    await frames(ada, 20);
    await ada.eval(`__arena.setInput({ aim: true, weapon: ${w} })`);
    await frames(ada, 30);
    await ada.shot(`${SHOTS}/${name.replace(' ', '-')}-aim.png`);
    await ada.eval('__arena.setInput({ aim: false })');
    await frames(ada, 8);
  }
  if (process.env.STATES) {
    await ada.eval(`(() => { const s = __arena.session(); const me = s.me; me.loadout = [0, 1]; me.weapon = 0; me.mag[0] = 0; me.reserve[0] = 0; for (const e of s.host.ents.values()) if (e.kind === 0) e.hp = 22; })()`);
    await frames(ada, 30);
    await ada.shot(`${SHOTS}/states-empty-lowhp.png`);
    await ada.eval(`(() => { const s = __arena.session(); const me = s.me; me.mag[0] = 5; me.reserve[0] = 99; })()`);
    await frames(ada, 12);
    await ada.shot(`${SHOTS}/states-lowammo.png`);
  }
  const host = await ada.eval('__arena.session().isHost');
  const stats = JSON.parse(await ada.eval('JSON.stringify(__arena.session().host?.stats ?? {})'));
  console.log(JSON.stringify(stats));
  check(host && shots.length > 0 && shots.every(([, n]) => n >= 2) && stats.shotsRejected <= 3, `the host took the shots of every new gun ${JSON.stringify(shots)}`);
  check(errorsOf(ada).length === 0, 'console is clean');
  if (errorsOf(ada).length) console.log(errorsOf(ada));

  for (const [w, h, tag] of process.env.ONLY ? [] : [[390, 844, 'phone'], [844, 390, 'phone-wide']]) {
    const t = await r.open('touch' + tag, 'u' + tag, 'Tess', { width: w, height: h });
    await t.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await seated(t);
    await setup(t);
    await waitFor(t, `!!document.querySelector('[aria-label="Secondary weapon"]')`, 8000, 50);
    // On a phone each section of the start screen is folded until its title is tapped.
    await t.eval(`(() => { const s = document.querySelector('[aria-label="Secondary weapon"]').closest('.pick'); if (s.classList.contains('shut')) s.querySelector('h3').click(); })()`);
    await waitFor(t, `document.querySelector('[aria-label="Secondary weapon"] [role=radio]').getBoundingClientRect().width > 0`, 5000, 50);
    await t.shot(`${SHOTS}/start-${tag}.png`);
    const rect = await t.eval(`(() => { const b = [...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('.50 Hand Cannon')); b.scrollIntoView({ block: 'center' }); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2, q.width, q.height]; })()`);
    await frames(t, 8);
    const again = await t.eval(`(() => { const b = [...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('.50 Hand Cannon')); const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`);
    await tap(t, again[0], again[1]);
    await waitFor(t, `[...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('.50 Hand Cannon')).getAttribute('aria-checked') === 'true'`, 5000, 50);
    check(await t.eval(`[...document.querySelector('[aria-label="Secondary weapon"]').querySelectorAll('[role=radio]')].find((x) => x.textContent.startsWith('.50 Hand Cannon')).getAttribute('aria-checked') === 'true'`), `${tag}: a real touch on Anvil picks it (${Math.round(rect[2])}x${Math.round(rect[3])} px)`);
    await t.shot(`${SHOTS}/start-${tag}-picked.png`);
    check(errorsOf(t).length === 0, `${tag} console is clean`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
