// A reloaded page keeps its seat and score, spam is cut, and a full room reads as a sentence.
import { errorsOf, rig, say, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 9447), max: 3 });
let failed = false;
const check = (ok, m) => { if (!ok) { failed = true; console.log('FAIL', m); } else console.log('ok  ', m); };
try {
  const names = ['Ada', 'Bo', 'Cy'];
  const all = [];
  for (const [i, n] of names.entries()) all.push(await r.open('rl', `u${i + 1}`, n));
  for (const p of all) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of all) await p.eval('window.__inkwell.enter()');
  await sleep(500);
  await all[0].eval('window.__inkwell.actions.start()');
  await until(async () => (await state(all[1]))?.phase === 'choose');
  const st = await state(all[0]);
  let d = null;
  for (const p of all) if ((await state(p)).me === st.drawer) d = p;
  await d.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(d))?.phase === 'draw');
  const word = await d.eval('window.__inkwell.session.myWord');
  const guesser = all.find((p) => p !== d && p.user !== 'u1') ?? all[1];
  const other = all.find((p) => p !== d && p !== guesser);
  await sleep(700);
  await say(guesser, word);
  await sleep(500);
  const score = await guesser.eval('window.__inkwell.session.me.score');
  check(score > 0, `guesser scored ${score}`);

  for (let i = 0; i < 12; i++) await other.eval('window.__inkwell.session.guess("zzz spam")');
  await sleep(500);
  const heard = await d.eval('window.__inkwell.session.chat.filter(l => l.text === "zzz spam").length');
  check(heard <= 1, `spam was cut to ${heard}`);

  const again = await (await fetch(`${r.base}/sessions?room=rl&user=${guesser.user}&name=${guesser.name}`)).json();
  await guesser.send('Page.navigate', { url: `${again.url}&test=1` });
  await sleep(1500);
  await until(() => guesser.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'), 15000);
  await sleep(2500);
  const rows = await d.eval(`window.__inkwell.session.state.players.filter(p => p.name === ${JSON.stringify(guesser.name)}).map(p => [p.score, p.here])`);
  check(rows.length === 1 && rows[0][0] === score && rows[0][1], `the reloaded player kept one seat and ${score} points: ${JSON.stringify(rows)}`);
  check(await guesser.eval('!document.querySelector(".screen.start.on")'), 'the reloaded page lands back at the table');
  await guesser.shot(`${process.env.SHOTS ?? '/tmp'}/r2-reload.png`);

  const full = await r.open('rl', 'u9', 'Ed');
  await sleep(1500);
  const text = await full.eval('document.querySelector(".start .status").textContent');
  check(/full/i.test(text) && !/room_full/.test(text), `full room says: ${text}`);
  for (const p of r.pages) for (const e of errorsOf(p)) if (!/room_full|closed|WebSocket/i.test(e.text)) { failed = true; console.log('FAIL', p.name, e.text); }
} catch (e) {
  failed = true;
  console.log('FAIL', e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
