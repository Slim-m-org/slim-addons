// A phone backs a boat by a real touch, the host backs by key, the call is counted, and the ask button works on the results.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const touch = (p, type, points) => p.send('Input.dispatchTouchEvent', { type, touchPoints: points });
async function until(fn, ms = 6000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await fn()) return true; await sleep(100); }
  return fn();
}
async function tapAt(p, x, y) {
  await touch(p, 'touchStart', [{ x, y, id: 3 }]);
  await sleep(40);
  await touch(p, 'touchEnd', []);
}
const rectOf = (p, sel) => p.eval(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);

const r = await rig({ port: Number(process.env.PORT ?? 9461) });
try {
  const host = await r.open('backing', 'u1', 'Ada');
  // Whoever connects first hosts, so the second page waits for the first.
  check(await until(() => host.eval("typeof __bay !== 'undefined' && __bay.session.isHost"), 15000), 'the first page hosts');
  const phone = await r.open('backing', 'u2', 'Bea', { width: 390, height: 844 });
  await phone.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await sleep(2500);
  await host.eval('__bay.play()');
  await tapAt(phone, ...Object.values(await rectOf(phone, '[data-act=play]')));
  await until(() => host.eval('__bay.state() && __bay.state().members.length >= 2'));
  await host.eval(`__bay.session.command({ c: 'set', bots: 2, fill: 4, target: 3, arena: 0, mod: 0 })`);
  await sleep(700);
  const startAt = await rectOf(host, '[data-act=start]');
  await host.eval(`window.__start = document.querySelector('[data-act=start]')`);
  await host.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startAt.x, y: startAt.y, button: 'left', clickCount: 1 });
  const late = await r.open('backing', 'u3', 'Cy', { width: 600, height: 500 });
  await sleep(1200);
  await late.eval('__bay.play()');
  check(await until(() => host.eval('__bay.state().members.some((m) => m.name === "Cy")')), 'a third player joins while the Start button is held');
  check(await host.eval('document.querySelector("[data-act=start]") === window.__start'), 'the Start button is the same one after the roster changed');
  await host.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: startAt.x, y: startAt.y, button: 'left', clickCount: 1 });
  await late.close();
  check(await until(() => host.eval('__bay.state().ph === 2'), 9000), 'the round is on');
  const slots = await host.eval(`(() => { const h = __bay.session.host; return { me: h.byId('u1') ? h.byId('u1').slot : h.humans()[0].slot, bea: h.humans().find((m) => m.name === 'Bea').slot, bots: h.members.filter((m) => m.bot).map((m) => m.slot) }; })()`);
  const sink = (slot) => host.eval(`(() => { const b = __bay.session.host.sim.boats[${slot}]; if (b) { b.alive = false; b.sink = 0.001; } })()`);
  await sink(slots.bea);
  check(await until(() => phone.eval('(() => { const f = __bay.frame(); const m = __bay.session.me(); const b = f && f.boats.find((q) => q.slot === m.slot); return !!b && !b.alive; })()')), 'the phone sees its boat go down');
  const target = slots.bots[0];
  check(target !== undefined, 'a bot is in the round to back');
  const pos = await phone.eval(`(() => { const f = __bay.frame(); const o = f.boats.find((q) => q.slot === ${target}); return __bay.renderer.worldToScreen(o.x, o.y); })()`);
  await tapAt(phone, pos[0], pos[1]);
  check(await until(() => host.eval(`__bay.session.host.backs[${slots.bea}] === ${target}`)), 'a real touch on a boat backs it');
  check(await until(() => phone.eval(`__bay.state().bk[${slots.bea}] === ${target}`)), 'the phone is told its pick back');
  await phone.shot(`${SHOTS}/backing-phone.png`);
  await sink(slots.me);
  await host.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyQ', key: 'q' }))`);
  check(await until(() => host.eval(`__bay.session.host.backs[${slots.me}] >= 0`)), 'Q steps the host pick onto a boat afloat');
  await host.shot(`${SHOTS}/backing-host.png`);
  await host.eval(`(() => { const h = __bay.session.host; h.members.forEach((m) => { m.wins = 2; }); })()`);
  for (let slot = 0; slot < 8; slot++) if (slot !== target) await sink(slot);
  check(await until(() => host.eval('__bay.state().ph === 3 || __bay.state().ph === 4')), 'the round ends with one boat left');
  const won = await host.eval('__bay.state().rw');
  check(won === target, `the backed boat won (${won})`);
  check(await until(() => phone.eval(`(() => { const m = __bay.state().members.find((q) => q.slot === ${slots.bea}); return m.calls === 1; })()`)), 'the phone sees one call counted');
  await phone.shot(`${SHOTS}/backing-end.png`);
  check(await until(() => host.eval('__bay.state().ph === 4'), 9000), 'the match ends');
  await sleep(400);
  check(await phone.eval(`[...document.querySelectorAll('#results tbody tr')].some((tr) => /Bea/.test(tr.cells[0].textContent) && tr.cells[4] && tr.cells[4].textContent === '1')`), 'the results table has a Calls column with her call');
  await host.eval(`window.__again = document.getElementById('againBtn')`);
  await phone.eval(`window.__ask = document.getElementById('againBtn')`);
  const ask = async () => { const q = await rectOf(phone, '[data-act=ready]'); await tapAt(phone, q.x, q.y); };
  await ask();
  check(await until(() => host.eval(`__bay.session.host.ready.has(${slots.bea})`)), 'the ask button reaches the host');
  check(await until(() => host.eval(`/Bea wants another/.test(document.getElementById('rematchTxt').textContent)`)), 'the host results say who asked');
  check(await host.eval(`document.getElementById('againBtn') === window.__again`) && await phone.eval(`document.getElementById('againBtn') === window.__ask`), 'the results buttons are not rebuilt when somebody asks');
  check(await until(() => phone.eval(`/undo/.test(document.getElementById('againBtn').textContent)`)), 'the button says it can be undone');
  await ask();
  check(await until(() => host.eval(`!__bay.session.host.ready.has(${slots.bea})`)), 'a second tap undoes the ask');
  const enter = async () => { for (const type of ['keyDown', 'keyUp']) await phone.send('Input.dispatchKeyEvent', { type, code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: String.fromCharCode(13) } : {}) }); };
  await until(() => phone.eval("!/undo/.test(document.getElementById('againBtn').textContent)"));
  await phone.eval("document.getElementById('againBtn').focus()");
  await enter();
  check(await until(() => host.eval(`__bay.session.host.ready.has(${slots.bea})`)), 'Enter asks from the keyboard');
  await until(() => phone.eval("/undo/.test(document.getElementById('againBtn').textContent)"));
  await enter();
  check(await until(() => host.eval(`!__bay.session.host.ready.has(${slots.bea})`)), 'and a second Enter takes it back');
  await until(() => phone.eval("!/undo/.test(document.getElementById('againBtn').textContent)"));
  await ask();
  await until(() => host.eval(`__bay.session.host.ready.has(${slots.bea})`));
  await host.eval(`document.getElementById('againBtn').click()`);
  check(await until(() => phone.eval('__bay.state().ph === 1')), 'the host starts the next match');
  check(await host.eval('__bay.session.host.ready.size === 0'), 'the asks are cleared');
  for (const p of [host, phone]) check(errorsOf(p).length === 0, `${p.name} console is clean ${JSON.stringify(errorsOf(p)).slice(0, 200)}`);
} finally {
  await r.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
