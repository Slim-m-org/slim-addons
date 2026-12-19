import { rig, sleep, state, until } from './lib.mjs';
const [W, H] = (process.env.SIZE ?? '360x640').split('x').map(Number);
const r = await rig({ port: Number(process.env.PORT ?? 8834) });
try {
  const a = await r.open('dbg', 'u1', 'Ada', { width: W, height: H, mobile: true });
  const b = await r.open('dbg', 'u2', 'Bo', { width: W, height: H, mobile: true });
  for (const p of [a, b]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of [a, b]) await p.eval('window.__inkwell.enter()');
  await sleep(300);
  await a.eval('window.__inkwell.actions.start()');
  await until(async () => (await state(a))?.phase === 'choose');
  await a.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await state(a))?.phase === 'draw');
  await sleep(500);
  for (const p of [a, b]) console.log(await p.eval(`JSON.stringify({iw: innerWidth, ih: innerHeight, vv: [visualViewport.width, visualViewport.height], paper: document.querySelector('.paper').style.cssText, pr: document.querySelector('.paper').getBoundingClientRect().toJSON(), root: document.querySelector('.canvaswrap').getBoundingClientRect().toJSON(), play: document.querySelector('.play').getBoundingClientRect().toJSON(), room: window.__inkwell.play.canvas.room?.()})`));
} finally { await r.close(); }
process.exit(0);
