// Team deathmatch with three people and bots: teams, colours and marks, names, the scoreboard by team, the end screen.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig();
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const ENEMY_AUTOPLAY = `(() => {
  const a = window.__arena; const s = a.session();
  if (window.__ap) clearInterval(window.__ap);
  window.__ap = setInterval(() => {
    const me = s.me;
    if (!me.alive) { a.setInput({ fire: false, fwd: 0, side: 0 }); return; }
    let best = null, bd = 1e9;
    for (const v of s.views()) { if (!v.alive || s.teams.allied(s.mySlot, v.slot)) continue; const d = Math.hypot(v.x - me.body.x, v.z - me.body.z); if (d < bd) { bd = d; best = v; } }
    if (!best) { a.setInput({ fwd: 1, side: 0, fire: false }); return; }
    const dx = best.x - me.body.x, dz = best.z - me.body.z, ey = me.body.y + 1.62;
    me.yaw = Math.atan2(-dx, -dz); me.pitch = Math.atan2(best.y + 1.3 - ey, Math.hypot(dx, dz));
    a.setInput({ fire: bd < 40, fwd: bd > 9 ? 1 : 0, side: Math.sin(Date.now() / 700), jump: false, sprint: false, weapon: -1 });
  }, 33);
})()`;
try {
  const ada = await r.open('teams', 'u1', 'Ada');
  const bea = await r.open('teams', 'u2', 'Bea', { theme: 'light' });
  const cy = await r.open('teams', 'u3', 'Cy');
  await sleep(3500);
  await ada.eval("__arena.session().setOption('mode', 3)");
  await ada.eval("__arena.session().setOption('bots', 2)");
  await sleep(2500);
  for (const p of [ada, bea, cy]) { await p.eval('__arena.start()'); await p.eval(ENEMY_AUTOPLAY); }
  await sleep(12000);
  const rows = JSON.parse(await bea.eval('JSON.stringify(__arena.session().scoreboard())'));
  const sides = [0, 1].map((t) => rows.filter((x) => x.team === t).length);
  console.log(JSON.stringify(sides), rows.map((x) => `${x.name}:${x.team}`).join(' '));
  check(sides[0] === 3 && sides[1] === 3, 'six players, three on each team');
  check(rows.every((x) => x.team >= 0), 'everybody is on a team on a page that is not the host');
  const hurtMate = await bea.eval('JSON.stringify(__arena.session().host ? "host" : "peer")');
  console.log('bea is', hurtMate);
  await bea.eval('__arena.showScore(true)');
  await sleep(400);
  await bea.shot(`${SHOTS}/teams-scoreboard.png`);
  await bea.eval('__arena.showScore(false)');
  await sleep(300);
  await ada.shot(`${SHOTS}/teams-ingame-ada.png`);
  await cy.shot(`${SHOTS}/teams-ingame-cy.png`);
  const hostPage = [ada, bea, cy].find(async () => true);
  const scores = await ada.eval('JSON.stringify(__arena.session().teams.scores)');
  console.log('scores', scores);
  // Force the end of the round from whoever hosts.
  for (const p of [ada, bea, cy]) if (await p.eval('__arena.session().isHost')) await p.eval('__arena.session().host.clockMs = 50');
  await sleep(1500);
  await bea.shot(`${SHOTS}/teams-end.png`);
  const headline = await bea.eval("document.querySelector('#end h2').textContent");
  console.log('end screen:', headline);
  check(/team wins|Draw/.test(headline), 'the end screen names a team or a draw');
  for (const p of [ada, bea, cy]) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
  void hostPage;
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
