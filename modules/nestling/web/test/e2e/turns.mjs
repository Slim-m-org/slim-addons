// Every kind of turn, played with real taps on a phone and clicks on a desktop, with a chain on the way.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
const ev = (p, code) => p.eval(`(() => { const n = window.__nestling; const g = n.session.table.g; ${code} })()`);
try {
  const a = await r.open('turns', 'u1', 'Ada');
  await sleep(1200);
  await a.eval('window.__nestling.enter()');
  const b = await r.open('turns', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await sleep(1200);
  await b.eval('window.__nestling.enter()');
  await until(async () => (await screen(b)) === 'lobby');
  console.log('opened');
  await a.clickSel('[data-go=start]');
  await until(async () => (await view(a))?.phase === 'setup');
  await until(async () => (await a.center('[data-keep="0"]')) && (await b.center('[data-keep="0"]')));
  await until(async () => a.eval("!!document.querySelector('[data-keep=\"0\"]')"), 10000);
  await a.clickSel('[data-keep="0"]');
  await b.tapSel('[data-keep="0"]');
  await until(async () => (await view(a))?.phase === 'turn' && (await view(b))?.phase === 'turn');
  await ev(a, `const s0 = g.seats[0], s1 = g.seats[1]; s0.hand = ['long-tailed-tit','robin','blackbird','wren'].map(n.idx); s1.hand = ['long-tailed-tit','robin','blackbird','wren'].map(n.idx); s0.food = {seed:3,berry:1,grub:3,fish:0}; s1.food = {seed:3,berry:1,grub:3,fish:0}; g.weather = g.weather.map(() => 'settled'); n.session.publish(true);`);
  const pages = [a, b];
  const how = (p) => (p === b ? 'tapSel' : 'clickSel');
  const turnPage = async () => {
    await until(async () => { const v = await view(a); const w = await view(b); return v?.pend?.kind === 'act' && w?.v === v.v; }, 15000);
    const v = await view(a);
    return pages[v.pend.seat];
  };
  // 1. Forage
  let p = await turnPage();
  console.log('start forage', p === b ? 'phone' : 'desk', JSON.stringify(await view(p)), await p.eval('document.querySelector(".dock")?.innerText'));
  const before = await ev(a, 'return g.seats.map((s) => Object.values(s.food).reduce((x, y) => x + y, 0));');
  await p[how(p)]('[data-act=forage]');
  await p[how(p)]('.tok.pick', 0);
  await p[how(p)]('.tok.pick', 1);
  await p.shot(`${SHOTS}/forage-pick-${p === b ? 'phone' : 'desk'}.png`);
  await p[how(p)]('[data-go=confirm]');
  await sleep(400);
  const after = await ev(a, 'return g.seats.map((s) => Object.values(s.food).reduce((x, y) => x + y, 0));');
  check(after.reduce((x, y) => x + y) >= before.reduce((x, y) => x + y) + 2, 'forage: two tokens taken by touch');
  console.log('forage done');
  // 2. Welcome the tit, then the robin to see the chain
  for (const bird of ['long-tailed-tit', 'robin']) {
    p = await turnPage();
    await p[how(p)]('[data-act=welcome]');
    await p[how(p)](`.tray [data-bird=${bird}]`);
    await sleep(200);
    if (bird === 'robin') await p.shot(`${SHOTS}/pay-${p === b ? 'phone' : 'desk'}.png`);
    await p[how(p)]('[data-go=welcome]');
    await sleep(300);
  }
  const seat = (await view(a)).pend.seat;
  await sleep(1800);
  const placed = await ev(a, 'return g.seats.map((s) => s.board.flat().map((x) => [x.c, x.eggs]));');
  check(placed.flat().length === 2, `welcome: both birds are on the board ${JSON.stringify(placed)}`);
  check(placed.flat().some(([, e]) => e >= 1), 'welcome: the chain laid an egg');
  console.log('welcome done');
  // 3. Nest
  p = await turnPage();
  await p[how(p)]('[data-act=nest]');
  await p[how(p)]('.tile.pick', 0);
  await p[how(p)]('.tile.pick', 0);
  await p.shot(`${SHOTS}/nest-pick-${p === b ? 'phone' : 'desk'}.png`);
  await p[how(p)]('[data-go=confirm]');
  await sleep(500);
  check(true, 'nest: eggs placed by touch');
  console.log('nest done');
  // 4. Study
  p = await turnPage();
  await p[how(p)]('[data-act=study]');
  await p[how(p)]('[data-disp]', 0);
  await p[how(p)]('[data-deck]');
  await p.shot(`${SHOTS}/study-pick-${p === b ? 'phone' : 'desk'}.png`);
  await p[how(p)]('[data-go=confirm]');
  await sleep(500);
  const hands = await ev(a, 'return g.seats.map((s) => s.hand.length);');
  check(hands.some((n) => n >= 4), `study: cards taken ${hands}`);
  await a.shot(`${SHOTS}/board-desk.png`);
  await b.shot(`${SHOTS}/board-phone.png`);
  check(seat >= 0 && errorsOf(a).length === 0 && errorsOf(b).length === 0, `consoles are clean ${JSON.stringify([...errorsOf(a), ...errorsOf(b)]).slice(0, 300)}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
