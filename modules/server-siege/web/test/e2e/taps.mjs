// Real mouse clicks and real touch taps through the whole flow, on a desktop window and on a phone held both ways.
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ size: '1280,720' });

// Centre of a visible element, as the page sees it.
const centre = (page, sel) => page.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((n) => n.offsetParent); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`);
const press = async (page, touch, sel) => {
  await page.eval(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(sel)})].find((n) => n.offsetParent); if (e) e.scrollIntoView({ block: 'center' }); })()`);
  const c = await centre(page, sel);
  if (!c) throw new Error(`nothing to press for ${sel}`);
  if (touch) await page.tap(c[0], c[1]);
  else await page.click(c[0], c[1]);
  await sleep(250);
};
// Every visible button must be what the finger lands on.
const tappable = (page) => page.eval(`[...document.querySelectorAll('button')].filter((b) => b.offsetParent && !b.disabled).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; }).filter((b) => { const r = b.getBoundingClientRect(); const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(hit === b || b.contains(hit)); }).map((b) => b.textContent.trim().slice(0, 20))`);
const cellPoint = (page, cx, cy) => page.eval(`(() => { const p = __siege.toScreen(${cx} + 0.5, ${cy} + 0.5); return p; })()`);
const mapTap = async (page, touch, cx, cy) => {
  const [x, y] = await cellPoint(page, cx, cy);
  if (touch) await page.tap(x, y);
  else await page.click(x, y);
  await sleep(300);
};

async function flow(label, width, height, touch) {
  const a = await r.open(`taps-${label}`, 'u1', 'Ada', { width, height, touch });
  await sleep(2200);
  check((await tappable(a)).length === 0, `${label}: start screen buttons all hit ${JSON.stringify(await tappable(a))}`);
  await press(a, touch, '[data-act="play"]');
  check(await a.eval('__siege.screen()') === 'play', `${label}: Play opens the lobby`);
  check((await tappable(a)).length === 0, `${label}: lobby buttons all hit ${JSON.stringify(await tappable(a))}`);
  await press(a, touch, '[data-act="level"][data-v="1"]');
  check(await a.eval('__siege.state().settings.level') === 1, `${label}: the second map can be picked`);
  await press(a, touch, '[data-act="level"][data-v="0"]');
  await press(a, touch, '[data-act="start"]');
  await sleep(500);
  check(await a.eval('__siege.state().ph') === 1, `${label}: Start begins the game`);
  check((await tappable(a)).length === 0, `${label}: game buttons all hit ${JSON.stringify(await tappable(a))}`);
  await a.eval('__siege.sim().players[0].money = 3000');
  await sleep(300);
  // Pick the gamer, place on a free cell next to the road.
  await press(a, touch, '[data-act="shop"][data-v="0"]');
  check(await a.eval('__siege.shopKind()') === 0, `${label}: the shop picks a tower`);
  await mapTap(a, touch, 4, 2);
  if (touch) {
    check(await a.eval('__siege.sim().towers.length') === 0, `${label}: the first tap only marks the spot`);
    await a.shot(`${SHOTS}/${label}-pending.png`);
    await press(a, true, '[data-act="place"]');
  }
  check(await a.eval('__siege.sim().towers.length') === 1, `${label}: a tower is placed`);
  await mapTap(a, touch, 6, 2);
  if (touch) await mapTap(a, touch, 6, 2);
  check(await a.eval('__siege.sim().towers.length') === 2, `${label}: a second tower is placed`);
  await press(a, touch, '[data-act="cancel"]');
  await mapTap(a, touch, 4, 2);
  check(await a.eval('__siege.selected()') > 0, `${label}: tapping a tower selects it`);
  await a.shot(`${SHOTS}/${label}-tower.png`);
  check((await tappable(a)).length === 0, `${label}: tower panel buttons all hit ${JSON.stringify(await tappable(a))}`);
  await press(a, touch, '[data-act="up"][data-v="0"]');
  check(await a.eval('__siege.sim().towers[0].a') === 1, `${label}: an upgrade is bought`);
  await press(a, touch, '[data-act="speed"]');
  check(await a.eval('__siege.sim().players.length') >= 1 && await a.eval('__siege.frame().speed') === 2, `${label}: the speed button works`);
  await press(a, touch, '[data-act="sell"]');
  check(await a.eval('__siege.sim().towers.length') === 1, `${label}: selling removes the tower`);
  await press(a, touch, '[data-act="ready"]');
  check(await a.eval('__siege.sim().wave') === 1, `${label}: Start wave starts the wave`);
  await sleep(6000);
  await a.shot(`${SHOTS}/${label}-wave.png`);
  check(await a.eval('document.documentElement.scrollWidth <= innerWidth'), `${label}: nothing runs off the side`);
  check(errorsOf(a).length === 0, `${label}: console clean ${JSON.stringify(errorsOf(a)).slice(0, 300)}`);
}

try {
  await flow('desk', 1280, 720, false);
  await flow('phone', 390, 844, true);
  await flow('land', 844, 390, true);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
