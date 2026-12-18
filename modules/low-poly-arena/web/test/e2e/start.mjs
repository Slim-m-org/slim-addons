// The start screen: every mode and map as a choice, usable by keyboard, in both themes, without scrolling at 1280x720.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const radio = (group, title) => `(() => { const g = document.querySelector('[aria-label="${group}"]'); return [...g.querySelectorAll('[role=radio]')].find((b) => b.textContent.startsWith('${title}')); })()`;
const checkedIn = (group) => `(() => { const b = document.querySelector('[aria-label="${group}"] [aria-checked=true]'); return b ? b.querySelector('b').textContent : ''; })()`;
const titles = (group) => `[...document.querySelectorAll('[aria-label="${group}"] [role=radio]')].map((b) => b.querySelector('b').textContent).join(',')`;
const press = (page, key, code, vk) => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk });
try {
  const ada = await r.open('start', 'u1', 'Ada');
  const bea = await r.open('start', 'u2', 'Bea', { theme: 'light' });
  await sleep(3500);
  await ada.shot(`${SHOTS}/start-dark.png`);
  await bea.shot(`${SHOTS}/start-light.png`);
  for (const p of [ada, bea]) {
    const fit = await p.eval(`(() => { const c = document.getElementById('card'); const play = document.getElementById('play').getBoundingClientRect(); const mapsEnd = document.querySelector('[aria-label="Bots"]').getBoundingClientRect().bottom; return { scroll: c.scrollHeight - c.clientHeight, play: play.height, playTop: play.top, botsEnd: mapsEnd, h: innerHeight }; })()`);
    console.log(p.name, JSON.stringify(fit));
    check(fit.botsEnd < fit.h, `${p.name}: mode, map and bots fit without scrolling`);
  }
  check(await ada.eval(titles('Mode')) === 'Free for all,Team deathmatch,Arms race,Long Night', 'the four modes are offered');
  check(await ada.eval(titles('Map')) === 'Arena,Pine Ridge,Brine Works', 'free for all offers three maps');
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.click()`);
  await sleep(1200);
  check(await ada.eval(checkedIn('Mode')) === 'Team deathmatch', 'clicking a mode picks it');
  check(await ada.eval(titles('Map')) === 'Arena,Brine Works', 'team deathmatch does not offer the duel map');
  check(await bea.eval('__arena.session().mode') === 3, 'the other page is in team deathmatch too');
  await sleep(1000);
  await ada.eval(`${radio('Mode', 'Free for all')}.click()`);
  await sleep(2000);
  await ada.eval(`${radio('Map', 'Pine Ridge')}.click()`);
  await sleep(2000);
  check(await ada.eval('__arena.session().world.id') === 1, 'the duel map is chosen');
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.click()`);
  await sleep(2500);
  check(await ada.eval('__arena.session().mode') === 3 && await ada.eval('__arena.session().world.id') === 0, 'choosing team deathmatch on the duel map moves to the arena first');
  // Keyboard: focus the mode group and move with the arrows.
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.focus()`);
  await press(ada, 'ArrowRight', 'ArrowRight', 39);
  await sleep(1500);
  check(await ada.eval(checkedIn('Mode')) === 'Arms race', 'the arrow keys move through the modes');
  check(await ada.eval('document.activeElement.getAttribute("role")') === 'radio', 'focus stays on the group');
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.click()`);
  await sleep(2000);
  await ada.eval(`${radio('Primary weapon', 'Bulwark LMG')}.click()`);
  await ada.eval(`${radio('Secondary weapon', 'Tern Pistol')}.click()`);
  await sleep(1500);
  check(JSON.stringify(await ada.eval('[__arena.settings().primary, __arena.settings().secondary]')) === '[6,3]', 'the weapon choice is in the saved settings');
  const tab = await ada.eval(`(async () => { document.getElementById('play').focus(); return document.activeElement.id; })()`);
  check(tab === 'play', 'Play can be focused');
  await ada.eval(`document.getElementById('controlsBtn').click()`);
  await sleep(200);
  check(await ada.eval(`!document.getElementById('keysPanel').classList.contains('hidden')`), 'the controls list opens');
  await ada.shot(`${SHOTS}/start-controls.png`);
  await ada.eval(`document.getElementById('controlsBtn').click()`);
  for (const p of [ada, bea]) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
