// The line that starts the next wave early (key and finger), the inspect key, the perks in the pause menu and a vote without key caps on a phone.
import { mkdirSync } from 'node:fs';
import { SHOTS, agree, errorsOf, frames, rig, seated, waitFor } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const [W, H] = (process.env.SIZE ?? '390x844').split('x').map(Number);
const r = await rig({ port: Number(process.env.PORT ?? 9498), size: `${W},${H}` });
let failed = 0;
const check = (ok, what, extra = '') => {
  console.log(ok ? 'PASS' : 'FAIL', what, extra);
  if (!ok) failed = 1;
};
const key = (p, type, code) => p.eval(`window.dispatchEvent(new KeyboardEvent('${type}', { code: '${code}', key: '${code.slice(3).toLowerCase()}', bubbles: true }))`);
const tap = async (p, code, held) => {
  await key(p, 'keydown', code);
  await frames(p, held);
  await key(p, 'keyup', code);
};
try {
  const a = await r.open('brk', 'ua', 'Ada', { width: 1280, height: 720 });
  await seated(a);
  await agree([a], { mode: 2, map: 4, bots: 0 });
  await waitFor(a, '!!__arena.session().host?.ext.survival', 15000, 50);
  await a.eval('(() => { __arena.setQuality(1); __arena.start(); })()');
  await waitFor(a, '__arena.session().me.alive', 10000, 50);
  const sv = (code) => a.eval(`(() => { const sv = __arena.session().host.ext.survival; ${code} })()`);
  await sv('sv.breakMs = 600000; return 0;');
  const b = await r.open('brk', 'ub', 'Bea', { width: W, height: H });
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
  await seated(b);
  await b.eval('__arena.setQuality(1)');
  const finger = async (x, y) => {
    await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await frames(b, 2);
    await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const spot = (p, sel) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView?.({ block: 'center' }); const q = e.getBoundingClientRect(); return q.width ? [q.x + q.width / 2, q.y + q.height / 2] : null; })()`);
  await finger(...(await spot(b, '#play')));
  await waitFor(b, '__arena.session().playing && __arena.session().me.alive', 10000, 50);
  // The middle of the street, clear of everything that can be bought.
  await sv('for (const e of sv.host.ents.values()) { e.body.x = e.slot ? -6 : -8; e.body.z = 6; e.body.y = 0; e.rc = (e.rc + 1) & 255; } for (const p of sv.players.values()) p.points = 9000; return 0;');
  const line = (p) => p.eval("document.querySelector('.svt-wave').innerText.replace(/\\s+/g, ' ')");
  await waitFor(a, "/V Start now/.test((document.querySelector('.svt-wave')?.innerText ?? '').replace(/\\s+/g, ' '))", 8000, 50);
  check(/V Start now/.test(await line(a)), 'the break says which key starts the wave', await line(a));
  await a.shot(`${SHOTS}/break-desk.png`);
  await tap(a, 'KeyV', 2);
  await waitFor(a, "/1\\/2 ready/.test(document.querySelector('.svt-wave').innerText.replace(/\\s+/g, ' '))", 8000, 50);
  check(/1\/2 ready/.test(await line(a)) && !/Start now/.test(await line(a)), 'a short press counts and the line says who is ready', await line(a));
  const there = await spot(b, '.svt-ready');
  check(there !== null && !/\bV\b/.test(await line(b)), 'the phone has the same line without a key', await line(b));
  await b.shot(`${SHOTS}/break-phone.png`);
  if (there) await finger(...there);
  await waitFor(a, '__arena.session().host.ext.survival.breakMs < 5000', 8000, 50);
  check((await sv('return sv.breakMs;')) < 5000, 'a tap on it starts the wave once everyone is ready');
  const clip = () => a.eval("(() => { const v = (typeof __arena.renderer === 'function' ? __arena.renderer() : __arena.renderer).vm; return v.clip ? v.clip.name : ''; })()");
  await key(a, 'keydown', 'KeyI');
  await waitFor(a, "(() => { const v = (typeof __arena.renderer === 'function' ? __arena.renderer() : __arena.renderer).vm; return !!v.clip && /^inspect/.test(v.clip.name); })()", 6000, 50);
  const inspecting = await clip();
  await key(a, 'keyup', 'KeyI');
  check(/^inspect/.test(inspecting), 'I keeps the weapon up to look at', inspecting);
  await sv('for (const p of sv.players.values()) p.upg = 15; return 0;');
  await a.eval('(() => { const s = __arena.session(); s.suggest({ mode: 0, map: 0, bots: s.bots, level: s.level }); })()');
  await waitFor(b, "!document.querySelector('#vote').classList.contains('hidden')", 8000, 50);
  const caps = await b.eval("[...document.querySelectorAll('#vote kbd')].filter((k) => getComputedStyle(k).display !== 'none').length");
  check((await b.eval("!document.querySelector('#vote').classList.contains('hidden')")) && caps === 0, 'a vote on a phone has no key caps', caps);
  await b.shot(`${SHOTS}/vote-phone.png`);
  await a.eval('__arena.overlay(true)');
  await waitFor(a, "document.querySelectorAll('#perklist div').length > 0", 5000, 50);
  await frames(a, 6);
  await a.shot(`${SHOTS}/pause-perks.png`);
  const gaps = await a.eval("JSON.stringify([...document.querySelectorAll('#perklist div')].map((d) => { const n = d.querySelector('b').getBoundingClientRect(), t = d.querySelector('span').getBoundingClientRect(); return Math.round(Math.max(t.left - n.right, t.top - n.bottom)); }))");
  check(JSON.parse(gaps).length > 0 && JSON.parse(gaps).every((g) => g >= 6), 'the perks keep their name and text apart', gaps);
  const under = await a.eval("(() => { const v = document.querySelector('#card #vote').getBoundingClientRect(), p = document.querySelector('#play').getBoundingClientRect(); return Math.round(p.top - v.bottom); })()");
  check(under >= 6, 'the vote stays clear of the button below it', under);
  check(errorsOf(a).length + errorsOf(b).length === 0, 'no page errors', JSON.stringify([...errorsOf(a), ...errorsOf(b)]).slice(0, 300));
} finally {
  await r.close();
}
process.exit(failed);
