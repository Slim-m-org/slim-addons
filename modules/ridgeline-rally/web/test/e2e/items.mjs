// The item set in a real race: every item's icon, a launch, an incoming warning, a hit, and the item button by touch on a phone.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const PHONE = process.env.PHONE === '1';
const PORTRAIT = process.env.PORTRAIT === '1';
const r = await rig({ size: PHONE ? (PORTRAIT ? '390,844' : '844,390') : '1280,720', port: Number(process.env.PORT ?? 8823) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const W = PHONE ? (PORTRAIT ? 390 : 844) : 1280;
const H = PHONE ? (PORTRAIT ? 844 : 390) : 720;
const TAG = PHONE ? (PORTRAIT ? 'portrait' : 'phone') : 'desk';
try {
  const ada = await r.open('items', 'u1', 'Ada', { width: W, height: H });
  if (PHONE) {
    await ada.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
    await ada.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  }
  await sleep(2500);
  if (PHONE) await ada.eval('__rally.touchPad.used = true');
  await ada.eval("__rally.session.sendCmd({ c: 'set', bots: 2, laps: 3 })");
  await sleep(300);
  await ada.eval("__rally.session.sendCmd({ c: 'go' })");
  for (let i = 0; i < 30 && (await ada.eval('__rally.session.phase')) !== 2; i++) await sleep(500);
  check((await ada.eval('__rally.session.phase')) === 2, 'the race is running');
  await ada.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87, text: 'w' });
  await sleep(1500);
  const give = (n) => ada.eval(`(() => { const s = __rally.session; s.race.racerOf(s.selfId).item = ${n}; return 1; })()`);
  const mine = () => ada.eval('__rally.session.myItem()');
  const pods = () => ada.eval('__rally.session.race.pods.next');
  const tap = async (x, y) => {
    await ada.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await sleep(60);
    await ada.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const itemBox = async () => JSON.parse(await ada.eval("JSON.stringify((() => { const b = document.querySelector('.itembox').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })())"));
  const keyE = async () => {
    await ada.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69, text: 'e' });
    await ada.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyE', key: 'e', windowsVirtualKeyCode: 69 });
  };
  const fire = async () => { if (PHONE) { const b = await itemBox(); await tap(b.x, b.y); } else await keyE(); };

  for (let item = 1; item <= 8; item++) {
    await give(item);
    await sleep(450);
    check((await mine()) === item, `holding item ${item}`);
    const shown = await ada.eval("document.querySelector('.itembox small').textContent");
    console.log(`  item ${item} shows "${shown}"`);
    if ([4, 5, 6, 7, 8].includes(item) || item === 1) {
      await ada.shot(`${SHOTS}/${TAG}-hold-${item}.png`);
    }
    const before = await pods();
    await fire();
    await sleep(350);
    const after = await pods();
    check((await mine()) === 0, `item ${item} used by ${PHONE ? 'touch' : 'key'}`);
    if ([4, 5, 6, 7].includes(item)) check(after > before, `item ${item} launched something (${before} -> ${after})`);
    await ada.shot(`${SHOTS}/${TAG}-use-${item}.png`);
    await sleep(600);
  }

  // A seeker from a bot locked on this player: the warning shows.
  await ada.eval(`(() => { const s = __rally.session; const race = s.race; const me = race.racerOf(s.selfId); const bot = race.racers.find((x) => x.bot);
    const back = race.track.at(me.lastS - 40, 0); bot.k.x = back.x; bot.k.z = back.z; bot.k.yaw = back.yaw; bot.item = 5;
    race.pods.activate(race, bot, 5); race.pods.pods.at(-1).target = me.slot; race.pods.pods.at(-1).x = back.x; race.pods.pods.at(-1).z = back.z; race.pods.pods.at(-1).yaw = back.yaw; })()`);
  await sleep(700);
  const alert = await ada.eval("document.querySelector('.alert.on')?.textContent ?? ''");
  check(alert === 'Seeker locked on', `the warning says "${alert}"`);
  await ada.shot(`${SHOTS}/${TAG}-warning.png`);
  await sleep(4500);
  const hit = await ada.eval('document.querySelector(".toast").textContent');
  console.log(`  toast after the seeker: "${hit}"`);
  await ada.shot(`${SHOTS}/${TAG}-after-seeker.png`);

  // Each pod close up, held still ahead of the player's kart so the picture shows the model.
  await ada.eval(`(() => { const race = __rally.session.race; race.boxCheck = () => {}; for (const r of race.racers) r.item = 0; race.pods.pods = []; race.pods.realStep = race.pods.step; race.pods.step = () => {}; const k = __rally.session.driver.k; k.vx = k.vz = 0; k.boostT = 0; k.spinT = 0; })()`);
  await sleep(1500);
  const still = (kind, dist, age, lat = 0) => ada.eval(`(() => { const s = __rally.session; const race = s.race; const me = race.racerOf(s.selfId); const bot = race.racers.find((x) => x.bot);
    const at = race.track.at(me.lastS + ${dist}, ${lat}); race.pods.activate(race, bot, ${kind}); const p = race.pods.pods.at(-1); p.x = at.x; p.z = at.z; p.yaw = at.yaw; p.age = ${age}; p.target = ${kind === 5 ? 's.mySlot' : -1}; p.owner = bot.slot; })()`);
  const clear = () => ada.eval('__rally.session.race.pods.pods = []');
  for (const [kind, name, dist, age] of [[4, 'flare', 12, 0.2], [5, 'seeker', 12, 0.8], [6, 'mine', 12, 2], [6, 'mine-toss', 12, 0.25], [7, 'quake-charge', 0, 0.3], [7, 'quake-wave', 0, 0.8]]) {
    await clear();
    await still(kind, dist, age);
    await sleep(350);
    await ada.shot(`${SHOTS}/${TAG}-close-${name}.png`);
  }
  await clear();
  await ada.eval('(() => { const race = __rally.session.race; race.pods.step = race.pods.realStep; })()');
  // A mine and a quake in front of the player.
  await ada.eval(`(() => { const s = __rally.session; const race = s.race; const me = race.racerOf(s.selfId); const bot = race.racers.find((x) => x.bot);
    const ahead = race.track.at(me.lastS + 36, 0); bot.k.x = ahead.x; bot.k.z = ahead.z; bot.k.yaw = ahead.yaw; race.pods.activate(race, bot, 6); const m = race.pods.pods.at(-1); m.x = ahead.x; m.z = ahead.z; m.age = 3; })()`);
  await sleep(500);
  await ada.shot(`${SHOTS}/${TAG}-mine.png`);
  await ada.eval(`(() => { const s = __rally.session; const race = s.race; const me = race.racerOf(s.selfId); const bot = race.racers.find((x) => x.bot);
    const near = race.track.at(me.lastS + 6, 0); bot.k.x = near.x; bot.k.z = near.z; race.pods.activate(race, bot, 7); })()`);
  await sleep(450);
  await ada.shot(`${SHOTS}/${TAG}-quake-charge.png`);
  await sleep(300);
  await ada.shot(`${SHOTS}/${TAG}-quake-wave.png`);
  check(errorsOf(ada).length === 0, `no console errors ${JSON.stringify(errorsOf(ada).slice(0, 3))}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
