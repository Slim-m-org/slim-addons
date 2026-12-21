// The start screen: every mode and map as a choice, usable by keyboard, in both themes, without scrolling at 1280x720.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, frames, rig, seated, together, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const radio = (group, title) => `(() => { const g = document.querySelector('[aria-label="${group}"]'); return [...g.querySelectorAll('[role=radio]')].find((b) => b.textContent.startsWith('${title}')); })()`;
const checkedIn = (group) => `(() => { const b = document.querySelector('[aria-label="${group}"] [aria-checked=true]'); return b ? b.querySelector('b').textContent : ''; })()`;
const titles = (group) => `[...document.querySelectorAll('[aria-label="${group}"] [role=radio]')].map((b) => b.querySelector('b').textContent).join(',')`;
const picked = (page, group, title) => waitFor(page, checkedIn(group) + ` === '${title}'`, 8000, 50);
const go = (page, text) => page.eval(`[...document.querySelectorAll('#overlay button')].find((x) => x.textContent.trim() === '${text}' && x.offsetParent)?.click()`);
const press = (page, key, code, vk) => page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk });
try {
  const ada = await r.open('start', 'u1', 'Ada');
  const bea = await r.open('alone', 'u2', 'Bea', { theme: 'light' });
  await Promise.all([seated(ada), seated(bea)]);
  await ada.shot(`${SHOTS}/start-dark.png`);
  await bea.shot(`${SHOTS}/start-light.png`);
  for (const p of [ada, bea]) {
    const fit = await p.eval(`(() => { const c = document.getElementById('card'); const play = document.getElementById('play').getBoundingClientRect(); const mapsEnd = document.querySelector('[aria-label="Map"]').getBoundingClientRect().bottom; return { scroll: c.scrollHeight - c.clientHeight, play: play.height, playTop: play.top, botsEnd: mapsEnd, h: innerHeight }; })()`);
    console.log(p.name, JSON.stringify(fit));
    check(fit.botsEnd < fit.h, `${p.name}: mode and map fit without scrolling`);
  }
  check(await ada.eval(titles('Mode')) === 'Free for all,Team deathmatch,Arms race,Long Night,Bomb 5v5', 'the five modes are offered');
  check(await ada.eval(titles('Map')) === 'Arena,Pine Ridge,Brine Works', 'free for all offers three maps');
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.click()`);
  await picked(ada, 'Mode', 'Team deathmatch');
  check(await ada.eval(checkedIn('Mode')) === 'Team deathmatch', 'clicking a mode picks it');
  await waitFor(ada, `${titles('Map')} === 'Arena,Brine Works'`, 8000, 50);
  check(await ada.eval(titles('Map')) === 'Arena,Brine Works', 'team deathmatch does not offer the duel map');
  await ada.eval(`${radio('Mode', 'Free for all')}.click()`);
  await waitFor(ada, `!!${radio('Map', 'Pine Ridge')}`, 30000, 50);
  await ada.eval(`${radio('Map', 'Pine Ridge')}.click()`);
  await waitFor(ada, '__arena.session().world.id === 1', 8000, 50);
  check(await ada.eval('__arena.session().world.id') === 1, 'the duel map is chosen');
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.click()`);
  await waitFor(ada, '__arena.session().mode === 3 && __arena.session().world.id === 0', 8000, 50);
  check(await ada.eval('__arena.session().mode') === 3 && await ada.eval('__arena.session().world.id') === 0, 'choosing team deathmatch on the duel map moves to the arena first');
  // Keyboard: focus the mode group and move with the arrows.
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.focus()`);
  await press(ada, 'ArrowRight', 'ArrowRight', 39);
  await picked(ada, 'Mode', 'Arms race');
  check(await ada.eval(checkedIn('Mode')) === 'Arms race', 'the arrow keys move through the modes');
  check(await ada.eval('document.activeElement.getAttribute("role")') === 'radio', 'focus stays on the group');
  await ada.eval(`${radio('Mode', 'Team deathmatch')}.click()`);
  await waitFor(ada, '__arena.session().mode === 3', 8000, 50);
  await go(ada, 'Match setup');
  await ada.shot(`${SHOTS}/start-setup.png`);
  check(await ada.eval(`!!document.querySelector('[aria-label="Bots"]')`), 'weapons and bots are set before a match');
  await ada.eval(`${radio('Primary weapon', 'Belt-fed LMG')}.click()`);
  await ada.eval(`${radio('Secondary weapon', '9mm Pistol')}.click()`);
  await waitFor(ada, 'JSON.stringify([__arena.settings().primary, __arena.settings().secondary]) === "[6,3]"', 8000, 50);
  check(JSON.stringify(await ada.eval('[__arena.settings().primary, __arena.settings().secondary]')) === '[6,3]', 'the weapon choice is in the saved settings');
  await go(ada, 'Back');
  const tab = await ada.eval(`(async () => { document.getElementById('play').focus(); return document.activeElement.id; })()`);
  check(tab === 'play', 'Play can be focused');
  await go(ada, 'Controls');
  await waitFor(ada, `!!document.getElementById('keysPanel')?.offsetParent`, 5000, 50);
  check(await ada.eval(`!!document.getElementById('keysPanel')?.offsetParent`), 'the controls list opens');
  await ada.shot(`${SHOTS}/start-controls.png`);
  await go(ada, 'Back');
  // With company a pick is only a draft, then a vote, and everybody sees who asked for what.
  const cy = await r.open('start', 'u3', 'Cy');
  await together(ada, 2, 30000);
  await seated(cy);
  const voteOn = (p) => p.eval(`document.getElementById('vote').classList.contains('hidden') ? '' : document.getElementById('vote').textContent`);
  await ada.eval(`${radio('Map', 'Brine Works')}.click()`);
  await picked(ada, 'Map', 'Brine Works');
  check(await ada.eval(checkedIn('Map')) === 'Brine Works' && await ada.eval('__arena.session().world.id') === 0, 'a pick with company is only a draft');
  check(await cy.eval(checkedIn('Map')) === 'Arena', 'the other page does not see the draft');
  await ada.shot(`${SHOTS}/start-draft.png`);
  await ada.eval(`[...document.querySelectorAll('.askrow button')].find((b) => b.textContent.startsWith('Suggest')).click()`);
  await waitFor(cy, `document.getElementById('vote').textContent.includes('Ada suggests')`, 8000, 50);
  check((await voteOn(cy)).includes('Ada suggests') && (await voteOn(cy)).includes('Brine Works'), `the other page is asked: ${await voteOn(cy)}`);
  check((await voteOn(ada)).includes('You suggested'), 'the one who asked sees it is open');
  await cy.shot(`${SHOTS}/vote-menu.png`);
  await cy.eval('__arena.start()');
  await frames(cy, 10);
  await cy.shot(`${SHOTS}/vote-playing.png`);
  await press(cy, 'y', 'KeyY', 89);
  await waitFor(ada, '__arena.session().world.id === 2', 8000, 50);
  await waitFor(cy, '__arena.session().world.id === 2', 8000, 50);
  check(await ada.eval('__arena.session().world.id') === 2 && await cy.eval('__arena.session().world.id') === 2, 'Y passes the vote and both pages move');
  check(await voteOn(ada) === '' && await voteOn(cy) === '', 'the vote closes');
  await ada.eval(`window.__left = []; window.close = () => window.__left.push('close'); document.getElementById('leaveBtn').click()`);
  await waitFor(ada, `document.getElementById('warn').textContent.startsWith('To leave')`, 8000, 50);
  check(await ada.eval('__left.join()') === 'close', 'Quit game closes a page of its own');
  check((await ada.eval(`document.getElementById('warn').textContent`)).startsWith('To leave'), 'and says where the way out is if the page is still here');
  await ada.shot(`${SHOTS}/leave-stuck.png`);
  for (const p of [ada, bea, cy]) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
