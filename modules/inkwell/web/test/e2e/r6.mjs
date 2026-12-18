// Round 6 looks: 800x500 lobby, 5-player phone strip, reveal card.
import { errorsOf, rig, SHOTS, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 9447) });
let failed = false;
try {
  const names = ['Ada', 'Bo', 'Cy', 'Di', 'Phoebe'];
  const pages = [];
  for (let i = 0; i < 5; i++) pages.push(await r.open('r6', `u${i}`, names[i], i === 1 ? { width: 390, height: 844, mobile: true } : i === 0 ? { width: 800, height: 500 } : { width: 1100, height: 700 }));
  for (const p of pages) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of pages) await p.eval('window.__inkwell.enter()');
  await sleep(500);
  await pages[0].shot(`${SHOTS}/r6-lobby-800x500.png`);
  const vis = await pages[0].eval('(() => { const b = document.querySelector(".startrow button, .startrow"); const r = b.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; })()');
  console.log('startrow', JSON.stringify(vis));
  if (vis[1] > vis[2] + 1) { failed = true; console.log('FAIL start not in view'); }
  const host = pages.find(async () => true);
  for (const p of pages) if (await p.eval('window.__inkwell.session.isHost')) await p.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(pages[2]))?.phase === 'choose');
  const st = await state(pages[2]);
  let d;
  for (const p of pages) if ((await state(p)).me === st.drawer) d = p;
  await d.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(d))?.phase === 'draw');
  const w = await d.eval('window.__inkwell.session.myWord');
  if (!w) { failed = true; console.log('FAIL drawer word empty at draw'); }
  await sleep(400);
  await pages[1].shot(`${SHOTS}/r6-draw-phone.png`);
  for (const p of pages) for (const e of errorsOf(p)) { failed = true; console.log('FAIL', e.text); }
} catch (e) { failed = true; console.log('FAIL', e.stack ?? e); }
await r.close();
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
