// A weapon chosen on the start screen is the one in hand, the host takes its shots, and the choice is kept for the next visit.
import { errorsOf, rig, sleep } from './lib.mjs';

const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const radio = (group, title) => `[...document.querySelector('[aria-label="${group}"]').querySelectorAll('[role=radio]')].find((b) => b.textContent.startsWith('${title}')).click()`;
const go = (page, text) => page.eval(`[...document.querySelectorAll('#overlay button')].find((x) => x.textContent.trim() === '${text}' && x.offsetParent)?.click()`);
try {
  const ada = await r.open('kit', 'u1', 'Ada');
  const bea = await r.open('kit', 'u2', 'Bea');
  await sleep(3000);
  await go(ada, 'Match setup');
  await sleep(500);
  await ada.eval(radio('Primary weapon', '9mm SMG'));
  await ada.eval(radio('Secondary weapon', '9mm Pistol'));
  await sleep(1500);
  await ada.close();
  await sleep(500);
  const again = await r.open('kit', 'u1', 'Ada');
  await sleep(3000);
  check(JSON.stringify(await again.eval('[__arena.settings().primary, __arena.settings().secondary]')) === '[4,3]', 'the choice came back with the saved settings');
  await go(again, 'Match setup');
  await sleep(500);
  check(await again.eval(`document.querySelector('[aria-label="Primary weapon"] [aria-checked=true]').textContent.startsWith('9mm SMG')`), 'and the screen shows it');
  await again.eval('__arena.start()');
  await bea.eval('__arena.start()');
  await sleep(5000);
  check(await again.eval('__arena.session().me.weapon') === 4, 'the SMG is in hand');
  check(JSON.stringify(await again.eval('__arena.session().me.loadout')) === '[4,3]', 'with the pistol on the other key');
  await again.eval('__arena.setInput({ fire: true, fwd: 0, side: 0, weapon: -1 })');
  await sleep(1500);
  await again.eval('__arena.setInput({ fire: false })');
  const host = (await again.eval('__arena.session().isHost')) ? again : bea;
  const stats = JSON.parse(await host.eval('JSON.stringify(__arena.session().host.stats)'));
  console.log(JSON.stringify(stats));
  check(stats.shotsAccepted > 15 && stats.shotsRejected <= 2, 'the host took nearly every shot');
  for (const p of [again, bea]) check(errorsOf(p).length === 0, `${p.name} console is clean`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
