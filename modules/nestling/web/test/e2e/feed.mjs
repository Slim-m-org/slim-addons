// The guide at setup, the keyboard guards, the just-now strip on a phone and the round recap, in a real page.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
const has = (p, sel) => p.eval(`!!document.querySelector(${JSON.stringify(sel)})`);
try {
  const a = await r.open('feed', 'u1', 'Ada');
  await sleep(1200);
  await a.eval('window.__nestling.enter()');
  const b = await r.open('feed', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await sleep(1200);
  await b.eval('window.__nestling.enter()');
  await until(async () => (await screen(b)) === 'lobby');
  await a.clickSel('[data-go=start]');
  await until(async () => has(b, '[data-keep="0"]'), 10000);
  check(await has(b, '.guide'), 'the setup screen explains how a game goes');
  await a.clickSel('[data-keep="0"]');
  await b.tapSel('[data-keep="0"]');
  await until(async () => (await view(a))?.phase === 'turn' && (await view(b))?.phase === 'turn');
  await sleep(600);
  const first = (await view(a)).pend.seat === 0 ? a : b;
  const other = first === a ? b : a;
  check(await has(first, '.howto'), 'the first turn says what each action does');
  // one forage by the first player, then the other sees what happened
  if (first === a) { await a.clickSel('[data-act=forage]'); await a.clickSel('.tok.pick', 0); await a.clickSel('.tok.pick', 1); await a.clickSel('[data-go=confirm]'); }
  else { await b.tapSel('[data-act=forage]'); await b.tapSel('.tok.pick', 0); await b.tapSel('.tok.pick', 1); await b.tapSel('[data-go=confirm]'); }
  await until(async () => (await view(a))?.pend?.seat === (first === a ? 1 : 0), 8000);
  await sleep(1500);
  const text = await other.eval("(document.querySelector('.recent') ?? document.querySelector('.log'))?.textContent ?? ''");
  check(/foraged/.test(text), `the other player sees what just happened: ${text.slice(0, 80)}`);
  await other.shot(`${SHOTS}/feed-other.png`);
  check(errorsOf(a).length === 0 && errorsOf(b).length === 0, 'consoles are clean');
  // keyboard guards on a desktop page at a table of one with a bot
  const k = await r.open('feed-keys', 'u4', 'Di');
  await sleep(1000);
  await k.eval('window.__nestling.enter()');
  await until(async () => (await screen(k)) === 'lobby');
  await k.clickSel('[data-go=start]');
  await until(async () => has(k, '[data-keep="0"]'), 10000);
  await k.clickSel('[data-keep="0"]');
  await until(async () => { const v = await view(k); return v?.pend?.kind === 'act' && v.pend.seat === v.me; }, 15000);
  await sleep(400);
  await k.key('Digit1'); await sleep(200);
  check(await has(k, '.tok.pick'), 'key 1 starts Forage');
  await k.key('Escape'); await sleep(200);
  check(!(await has(k, '.tok.pick')), 'Escape backs out');
  await k.clickSel('.menubtn'); await sleep(300);
  await k.key('Digit1'); await sleep(200);
  check(!(await has(k, '.tok.pick')), 'a digit does nothing while the menu is open');
  await k.key('Escape'); await sleep(300);
  check(!(await has(k, '.ui-overlay.on')), 'Escape closes the menu');
  await k.key('Digit1'); await sleep(200);
  check(await has(k, '.tok.pick'), 'a digit works again after the menu closes');
  check(errorsOf(k).length === 0, 'keyboard page console is clean');
  // a round ends on a table of one: the recap card appears and closes
  const s = await r.open('feed-solo', 'u3', 'Cy', { width: 390, height: 844, mobile: true });
  await sleep(1000);
  await s.eval('window.__nestling.enter()');
  await until(async () => (await screen(s)) === 'lobby');
  await s.tapSel('[data-go=start]');
  await until(async () => has(s, '[data-keep="0"]'), 10000);
  await s.tapSel('[data-keep="0"]');
  await sleep(400);
  await s.eval('window.__nestling.play.steps.motion = false; window.__nestling.drive(1)');
  await until(async () => has(s, '.recap'), 10000);
  await sleep(300);
  await s.shot(`${SHOTS}/recap-phone.png`);
  check(/Round 1 is over/.test(await s.eval("document.querySelector('.recap').textContent")), 'the recap names the round');
  await s.tapSel('.recap .ui-btn');
  check(!(await has(s, '.recap')), 'Got it closes the recap');
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
