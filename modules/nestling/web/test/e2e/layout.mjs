// The laid-out boxes at four sizes and both themes: the whole board fits, the top bar is not cut off, and hand and actions are reachable.
import { SHOTS, startAndKeep, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

const SIZES = [['1280x800', 1280, 800, false], ['1440x900', 1440, 900, false], ['390x844', 390, 844, true], ['844x390', 844, 390, true]];
const themes = (process.env.THEMES ?? 'dark,light').split(',');
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };

const MEASURE = `(() => {
  const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const vis = (e) => { const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden'; };
  const rows = [...document.querySelectorAll('.board .brow')].map(box);
  const slots = [...document.querySelectorAll('.board .brow > :not(.scene):not(.lab)')].map(box);
  const top = [...document.querySelectorAll('.top > *')].filter(vis).map(box);
  const act = [...document.querySelectorAll('[data-act]')].map(box);
  const hand = [...document.querySelectorAll('.tray .hcard')].map(box);
  const doc = document.scrollingElement;
  return { vw: innerWidth, vh: innerHeight, rows, slots, top, act, hand, sx: doc.scrollWidth - doc.clientWidth, sy: doc.scrollHeight - doc.clientHeight, size: document.querySelector('.boardwrap')?.dataset.size };
})()`;

const CLAMPED = `(() => [...document.querySelectorAll('.tile .fxl')].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden').every((e) => {
  const t = e.lastElementChild;
  const line = parseFloat(getComputedStyle(t).lineHeight) || 13;
  return t.getBoundingClientRect().bottom <= e.getBoundingClientRect().bottom + 1 && Math.abs(t.getBoundingClientRect().height / line - Math.round(t.getBoundingClientRect().height / line)) < 0.2;
}))()`;

const LOBBY = `(() => {
  const fits = [...document.querySelectorAll('.gtile')].every((t) => { const c = t.querySelector('canvas').getBoundingClientRect(); const b = t.getBoundingClientRect(); return Math.abs(c.width - b.width) < 4 && Math.abs(c.height - b.height) < 4 && b.width > 40; });
  const seg = document.querySelector('.lobby .ui-seg')?.getBoundingClientRect();
  const hint = document.querySelector('.lobby .lenhint')?.getBoundingClientRect();
  return fits && !!seg && !!hint && hint.top - seg.bottom >= 4;
})()`;

const PAY = `(() => {
  const n = window.__nestling;
  const hand = n.session.priv?.hand ?? [];
  const card = hand[0];
  n.play.mode = { k: 'welcome', picks: [], card, hab: 0, pay: [0, 0, 0, 0] };
  n.play.update();
  const rows = [...document.querySelectorAll('.board .brow')].map((e) => e.getBoundingClientRect().height);
  const b = document.querySelector('[data-go=welcome]')?.getBoundingClientRect();
  const inView = !!b && b.bottom <= innerHeight + 1 && b.top >= 0 && b.right <= innerWidth + 1;
  const min = Math.min(...rows);
  return { ok: inView && min >= 60, rows: Math.round(min), btn: inView ? 'in view' : 'below the fold' };
})()`;

const inside = (b, vw, vh) => b.l >= -1 && b.t >= -1 && b.r <= vw + 1 && b.b <= vh + 1;

const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });
try {
  for (const theme of themes) {
    for (const [name, w, h, mobile] of SIZES) {
      const p = await r.open(`lay-${theme}-${name}`, 'u1', 'Ada', { width: w, height: h, mobile, theme });
      await sleep(1000);
      await p.eval('window.__nestling.enter()');
      await until(async () => (await screen(p)) === 'lobby');
      await sleep(700);
      await p.shot(`${SHOTS}/lay-lobby-${theme}-${name}.png`);
      check(await p.eval(LOBBY), `${theme} ${name}: lobby pictures fill their tiles and the length hint has room`);
      await startAndKeep(p);
      await sleep(400);
      await p.eval('window.__nestling.drive(1)');
      await until(async () => { const v = await view(p); return v?.pend?.kind === 'act' && v.pend.seat === v.me; }, 25000);
      await sleep(900);
      const m = await p.eval(MEASURE);
      const tag = `${theme} ${name}`;
      check(m.rows.length === 4 && m.slots.length === 16, `${tag}: four rows of four slots`);
      check(m.rows.every((b) => inside(b, m.vw, m.vh)) && m.slots.every((b) => inside(b, m.vw, m.vh)), `${tag}: the whole board is inside the window`);
      check(m.slots.every((b) => b.w > 40 && b.h > 40), `${tag}: every slot is big enough to read (min ${Math.round(Math.min(...m.slots.map((b) => b.w)))}x${Math.round(Math.min(...m.slots.map((b) => b.h)))})`);
      check(m.top.every((b) => inside(b, m.vw, m.vh)), `${tag}: the top bar is not cut off`);
      check(m.act.length === 4 && m.act.every((b) => inside(b, m.vw, m.vh)), `${tag}: the four actions are on screen`);
      check(m.hand.length > 0 && inside(m.hand[0], m.vw, m.vh), `${tag}: the hand is on screen`);
      check(m.sx <= 1 && m.sy <= 1, `${tag}: the page does not scroll (${m.sx}, ${m.sy})`);
      check(m.rows.every((b, i) => i === 0 || b.t >= m.rows[i - 1].b - 1), `${tag}: rows do not overlap`);
      check(await p.eval("!!document.querySelector('.mine .fcount')"), `${tag}: the food you hold is shown`);
      check(await p.eval(CLAMPED), `${tag}: ability text on board cards ends on a whole line`);
      const welcome = await p.eval(PAY);
      check(welcome.ok, `${tag}: the pay prompt keeps the board readable and its confirm button in view (rows ${welcome.rows}, button ${welcome.btn})`);
      await p.shot(`${SHOTS}/lay-pay-${theme}-${name}.png`);
      await p.eval('window.__nestling.play.mode = { k: "none", picks: [], card: -1, hab: -1, pay: [] }; window.__nestling.play.update()');
      await p.eval("document.querySelectorAll('.hover-card').forEach((n) => n.remove())");
      await p.shot(`${SHOTS}/lay-${theme}-${name}.png`);
      check(errorsOf(p).length === 0, `${tag}: console is clean`);
      await p.close();
    }
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
