// Reasons on tap, rule chips, mouse hover previews, the lesson on a phone, and log lines in place.
import { SHOTS, startAndKeep, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8818), max: 5 });

async function seated(name, w, h, mobile) {
  const p = await r.open(name, 'u1', 'Ada', { width: w, height: h, mobile });
  await sleep(1000);
  await p.eval('window.__nestling.enter()');
  await until(async () => (await screen(p)) === 'lobby');
  await startAndKeep(p);
  await sleep(400);
  await p.eval('window.__nestling.drive(1)');
  await until(async () => { const v = await view(p); return v?.pend?.kind === 'act' && v.pend.seat === v.me; }, 25000);
  await sleep(700);
  return p;
}

try {
  const phone = await seated('ui2-phone', 390, 844, true);
  check(await phone.eval("[...document.querySelectorAll('.actions .act small')].every((e) => e.offsetParent && e.getBoundingClientRect().bottom <= innerHeight)"), 'phone: every action says what it will do');
  check(await phone.eval("[...document.querySelectorAll('.tray .hcard .fxl')].every((e) => e.offsetParent && e.textContent.trim().length > 0)") && (await phone.eval("document.querySelectorAll('.tray .hcard').length")) > 0, 'phone: hand cards carry a short effect line');
  await phone.tapSel('.chip.goal');
  check(await phone.eval("document.querySelector('.ui-overlay.on')?.textContent.includes('Goal')"), 'phone: tapping the goal chip opens its rule, and says Goal');
  await phone.tapSel('.ui-overlay.on .ui-btn--primary');
  await phone.tapSel('.chip.weather');
  check(await phone.eval("document.querySelector('.ui-overlay.on')?.textContent.includes('Weather')"), 'phone: tapping the weather chip opens its rule');
  await phone.tapSel('.ui-overlay.on .ui-btn--primary');
  const grey = await phone.eval("(() => { const c = document.querySelector('.tray .hcard.no'); return c ? c.getAttribute('data-bird') : null; })()");
  if (grey) {
    await phone.tapSel('.tray .hcard.no');
    check(await phone.eval("!!document.querySelector('.reason')?.textContent.trim()"), 'phone: tapping a grey card says why in one line');
    await phone.shot(`${SHOTS}/ui2-reason-phone.png`);
  } else check(true, 'phone: no grey card in this hand (reason check skipped)');
  await phone.tapSel('.opp');
  await sleep(300);
  check(await phone.eval("!!document.querySelector('.mine .fcount') && !!document.querySelector('.mine .lookat') && document.querySelector('.opp').getBoundingClientRect().height < 120"), 'phone: viewing a valley keeps your food bar and the strip intact');
  await phone.shot(`${SHOTS}/ui2-viewing-phone.png`);
  check(errorsOf(phone).length === 0, 'phone: console is clean');
  await phone.close();

  const desk = await seated('ui2-desk', 1280, 800, false);
  const c = await desk.center('.tray .hcard', 0);
  await desk.move(c[0] - 40, c[1] - 40);
  await desk.move(c[0], c[1]);
  await sleep(900);
  check(await desk.eval("!!document.querySelector('.hover-card')"), 'desk: a real mouse move over a hand card shows the preview');
  await desk.shot(`${SHOTS}/ui2-hover-hand.png`);
  await desk.move(5, 400);
  await sleep(200);
  const t = await desk.center('.board .tile', 0);
  if (t) {
    await desk.move(t[0] - 30, t[1] - 30);
    await desk.move(t[0], t[1]);
    await sleep(900);
    check(await desk.eval("!!document.querySelector('.hover-card')"), 'desk: a real mouse move over a board bird shows the preview');
  }
  await desk.eval('window.__nestling.drive(3)');
  await sleep(800);
  check(await desk.eval("[...document.querySelectorAll('.log .k-react')].every((e) => getComputedStyle(e).position !== 'absolute')"), 'desk: reaction lines sit in the log');
  await desk.close();

  for (const [name, w, h] of [['phone', 390, 844], ['land', 844, 390]]) {
    const p = await r.open(`ui2-tut-${name}`, 'u1', 'Ada', { width: w, height: h, mobile: true });
    await sleep(1000);
    await p.eval('window.__nestling.enter()');
    await p.eval('window.__nestling.startTutorial()');
    await sleep(900);
    const rows = await p.eval("[...document.querySelectorAll('.board .brow')].map((e) => Math.round(e.getBoundingClientRect().height))");
    check(rows.length === 4 && Math.min(...rows) >= 55, `${name}: the lesson panel leaves the board rows readable (${rows.join(', ')})`);
    await p.shot(`${SHOTS}/ui2-lesson-${name}.png`);
    await p.close();
  }
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
