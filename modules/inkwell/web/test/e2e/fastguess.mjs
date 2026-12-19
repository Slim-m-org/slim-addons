import { rig, until, sleep, state, say, errorsOf } from './lib.mjs';
const r = await rig({ port: Number(process.env.PORT ?? 9911), max: 6 });
let bad = 0;
try {
  const a = await r.open('fg', 'u1', 'Ada'), b = await r.open('fg', 'u2', 'Bo'), c = await r.open('fg', 'u3', 'Cy');
  const all = [a, b, c];
  for (const p of all) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status==="online"'));
  await a.eval('document.querySelector(".start .ui-btn--primary").click()');
  for (const p of [b, c]) await p.eval('window.__inkwell.enter()');
  await sleep(600);
  await a.eval('window.__inkwell.session.setSettings({rounds:2,drawSec:60})');
  await a.eval('window.__inkwell.actions.start()');
  for (let t = 0; t < 6; t++) {
    await until(async () => ['choose', 'results'].includes((await state(a))?.phase), 20000).catch(() => {});
    const s = await state(a);
    if (s?.phase !== 'choose') break;
    let d; for (const p of all) if ((await state(p)).me === s.drawer) d = p;
    await d.eval('window.__inkwell.actions.pick(0)');
    const w = await d.eval('window.__inkwell.session.myWord');
    const g = all.find((p) => p !== d);
    await until(async () => (await state(g)).phase === 'draw', 5000);
    await sleep(250);
    await say(g, w);
    await sleep(900);
    const other = all.find((q) => q !== d && q !== g);
    await say(other, w);
    await sleep(900);
    const sc = (await state(a)).scores.find((x) => x[0] === g.name)[1];
    const val = await g.eval('document.querySelector(".compose input").value');
    console.log('turn', t, g.name, 'word', w, 'score', sc, 'input', JSON.stringify(val));
    if (!sc) bad++;
    await sleep(3500);
  }
  for (const p of all) for (const e of errorsOf(p)) console.log('ERR', e.text);
} finally { await r.close(); }
console.log('bad', bad);
process.exit(bad ? 1 : 0);
