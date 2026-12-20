// Pictures of a phone held sideways in each state: game, tower selected, shop scrolled, lobby, help, settings, end.
import { errorsOf, rig, sleep } from './lib.mjs';

const W = Number(process.env.W ?? 740), H = Number(process.env.H ?? 340);
const OUT = process.env.OUT ?? '/home/npc/.slimm-scratch/tmp/siege';
const r = await rig({ size: '1280,720' });
const click = (p, sel) => p.eval(`document.querySelector(${JSON.stringify(sel)}).click()`);
try {
  const a = await r.open('land', 'u1', 'Ada', { width: W, height: H, touch: true, mobile: true, dpr: 2 });
  await sleep(2200);
  await a.shot(`${OUT}/land-${W}-start.png`);
  await click(a, '[data-act="help"]'); await sleep(300);
  await a.shot(`${OUT}/land-${W}-help.png`);
  await click(a, '#help [data-act="close"]'); await sleep(200);
  await click(a, '[data-act="settings"]'); await sleep(300);
  await a.shot(`${OUT}/land-${W}-settings.png`);
  await click(a, '#settings [data-act="close"]'); await sleep(200);
  await click(a, '[data-act="play"]'); await sleep(600);
  await a.shot(`${OUT}/land-${W}-lobby.png`);
  await click(a, '[data-act="start"]'); await sleep(800);
  await a.eval('__siege.sim().players[0].money = 3000');
  await sleep(300);
  await a.eval("document.querySelector('#side').scrollTop = 9999"); await sleep(200);
  await a.shot(`${OUT}/land-${W}-shop-scrolled.png`);
  await a.eval("document.querySelector('#side').scrollTop = 0");
  await click(a, '[data-act="shop"][data-v="0"]'); await sleep(300);
  const [x, y] = await a.eval('__siege.toScreen(4.5, 2.5)');
  await a.tap(x, y); await sleep(300);
  console.log('place', JSON.stringify(await a.eval("(() => { const e = document.querySelector('[data-act=place]'); const b = e.getBoundingClientRect(); return [document.querySelector('#side').scrollTop, b.top, b.bottom, document.querySelector('#side').scrollHeight]; })()")));
  await a.shot(`${OUT}/land-${W}-placing.png`);
  await click(a, '[data-act="place"]'); await sleep(300);
  await click(a, '[data-act="cancel"]').catch(() => {}); await sleep(200);
  await a.tap(x, y); await sleep(400);
  await a.shot(`${OUT}/land-${W}-tower.png`);
  await a.eval("document.querySelector('[data-act=deselect]').click()"); await sleep(200);
  await a.eval('__siege.sim().lives = 0'); await sleep(1500);
  await a.shot(`${OUT}/land-${W}-end.png`);
  console.log('errors', JSON.stringify(errorsOf(a)).slice(0, 300));
} finally { await r.close(); }
process.exit(0);
