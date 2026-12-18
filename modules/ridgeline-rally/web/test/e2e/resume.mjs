// A player drops mid race and comes back to their own kart; a phone sized page shows the touch pad and a clean HUD.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ size: '800,450', extra: ['--window-size=800,450'] });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const until = async (fn, ms, step = 250) => {
  const t = Date.now();
  while (Date.now() - t < ms) { try { if (await fn()) return true; } catch { /* page still loading */ } await sleep(step); }
  return false;
};
try {
  const size = { width: 800, height: 450 };
  const ada = await r.open('res', 'u1', 'Ada', size);
  const bea = await r.open('res', 'u2', 'Bea', size);
  const cy = await r.open('res', 'u3', 'Cy', { width: 390, height: 844 });
  await sleep(3000);
  for (const p of [ada, bea, cy]) await p.eval("__rally.settings.quality = 0; __rally.scene.setQuality(0)");
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 1, laps: 5 })");
  await sleep(800);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  for (const p of [ada, bea, cy]) await p.eval('__rally.session.autopilot = true');
  check(await until(async () => (await ada.eval('__rally.session.phase')) === 2, 15000), 'the race starts');
  await cy.eval('__rally.touchPad.used = true');
  await sleep(9000);
  await cy.shot(`${SHOTS}/r2-phone-hud.png`);
  const padOn = await cy.eval("getComputedStyle(document.querySelector('.touchpad')).display !== 'none'");
  check(padOn, 'the phone page shows the touch pad');
  const host = await ada.eval('__rally.session.isHost');
  const victim = host ? bea : ada;
  const survivor = host ? ada : bea;
  const uid = victim.user;
  const vname = victim.name;
  await victim.close();
  await sleep(6000);
  const back = await r.open('res', uid, vname, size);
  await until(async () => (await back.eval('__rally.session.mySlot')) >= 0, 12000);
  const slot = await back.eval('__rally.session.mySlot');
  const spec = await back.eval('__rally.session.spectating');
  check(slot >= 0 && spec === false, `the returning player has their kart back (slot ${slot}, spectating ${spec})`);
  await back.eval('__rally.session.autopilot = true');
  await sleep(2500);
  await back.shot(`${SHOTS}/r2-resumed.png`);
  const sent = await survivor.eval('__rally.session.meta.racers.filter(r => !r.bot).length');
  check(await survivor.eval('__rally.session.meta.racers.filter(r => !r.bot && r.present).length') === 3, 'all three are marked present');
  check(sent === 3, `three people are still on the grid (${sent})`);
  const p0 = await back.eval('__rally.session.driver.prog');
  await sleep(4000);
  const p1 = await back.eval('__rally.session.driver.prog');
  check(p1 > p0 + 50, `the returned kart keeps racing (${Math.round(p0)} to ${Math.round(p1)})`);
  for (const p of r.pages) {
    const errs = errorsOf(p);
    if (errs.length) check(false, `${p.name} console is clean ${JSON.stringify(errs).slice(0, 300)}`);
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
