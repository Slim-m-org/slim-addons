// Your turn, the nudge from one page to the other, and the deck sheet, with two pages at one table.
import { SHOTS, errorsOf, rig, screen, sleep, until, view } from './lib.mjs';

let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const r = await rig({ port: Number(process.env.PORT ?? 8841), max: 5 });
const q = (p, code) => p.eval(code);
const spy = (p) => p.eval("(() => { const n = window.__nestling; n.cues = []; const c = n.sound.cue.bind(n.sound); n.sound.cue = (x) => { n.cues.push(x); c(x); }; })()");
const cues = (p) => p.eval('window.__nestling.cues');
const banner = (p) => p.eval("(() => { const b = document.querySelector('.banner'); return b.classList.contains('on') ? b.textContent : ''; })()");
const unfocus = (p) => p.eval("document.hasFocus = () => false");
const focus = (p) => p.eval("document.hasFocus = () => true");
try {
  const a = await r.open('att', 'u1', 'Ada');
  await sleep(1200);
  await a.eval('window.__nestling.enter()');
  const b = await r.open('att', 'u2', 'Ben', { width: 390, height: 844, mobile: true });
  await sleep(1200);
  await b.eval('window.__nestling.enter()');
  await until(async () => (await screen(b)) === 'lobby');
  await a.clickSel('[data-go=start]');
  await until(async () => (await view(a))?.phase === 'setup');
  await until(async () => a.eval("!!document.querySelector('[data-keep=\"0\"]')"), 10000);
  await spy(a);
  await spy(b);
  await a.clickSel('[data-keep="0"]');
  await b.tapSel('[data-keep="0"]');
  await until(async () => (await view(a))?.phase === 'turn' && (await view(b))?.phase === 'turn');
  const pages = [a, b];
  const wait = async () => { await until(async () => { const v = await view(a); const w = await view(b); return v?.pend && w?.v === v.v; }, 15000); return (await view(a)).pend.seat; };
  const mover = pages[await wait()];
  const other = mover === a ? b : a;
  const name = mover === a ? 'Ada' : 'Ben';
  const otherName = other === a ? 'Ada' : 'Ben';
  // Your turn: a ring on the table, a sound once, nothing on the other page.
  const marked = (p) => q(p, "document.querySelector('.screen.play').classList.contains('myturn')");
  await until(async () => (await marked(mover)) && !(await marked(other)), 3000).catch(() => undefined);
  check(await marked(mover), 'the mover sees the table marked as theirs');
  check(!(await marked(other)), 'the waiting page is not marked');
  const turnCues = (await cues(mover)).filter((c) => c === 'turn').length;
  check(turnCues === 1, `one turn sound on the mover (${turnCues})`);
  await mover.eval('window.__nestling.play.update(); window.__nestling.play.update()');
  await sleep(300);
  check((await cues(mover)).filter((c) => c === 'turn').length === 1, 'redrawing does not sound it again');
  await mover.shot(`${SHOTS}/turn-${mover === a ? 'desk' : 'phone'}.png`);
  // Page not in focus: title and banner.
  await unfocus(mover);
  await sleep(400);
  check((await q(mover, 'document.title')).startsWith('Your turn'), `title says it is your turn: ${await q(mover, 'document.title')}`);
  check((await banner(mover)) === 'Your turn', `banner says it is your turn: ${await banner(mover)}`);
  await mover.shot(`${SHOTS}/turn-banner-${mover === a ? 'desk' : 'phone'}.png`);
  await focus(mover);
  await sleep(400);
  check((await banner(mover)) === '' && !(await q(mover, 'document.title')).startsWith('Your turn'), 'back in focus, the banner and title go');
  // Nudge by the waiting page.
  await other.clickSel('.nudgebox .ui-btn').catch(async () => other.tapSel('.nudgebox .ui-btn'));
  await until(async () => (await q(mover, "document.querySelector('.reason.nudged')?.textContent")) === `${otherName} is waiting for you`, 5000);
  check(true, 'the nudged page shows the line in the dock');
  await until(async () => (await banner(mover)) !== '', 3000).catch(() => undefined);
  check((await banner(mover)) === `${otherName} is waiting for you`, `the nudged page shows a banner: ${await banner(mover)}`);
  check((await cues(mover)).includes('nudge'), 'the nudged page plays the nudge sound');
  await mover.shot(`${SHOTS}/nudged-${mover === a ? 'desk' : 'phone'}.png`);
  const note = await q(other, "document.querySelector('.nudgenote')?.textContent ?? ''");
  check(/Nudge sent\. You can nudge again in \d+ s\./.test(note), `the sender is told: ${note}`);
  check(await q(other, "document.querySelector('.nudgebox .ui-btn').disabled"), 'the sender cannot nudge again yet');
  await other.shot(`${SHOTS}/nudge-sent-${other === a ? 'desk' : 'phone'}.png`);
  // Deck sheet on both pages.
  for (const [p, how] of [[a, 'clickSel'], [b, 'tapSel']]) {
    const tag = p === a ? 'desk' : 'phone';
    await p.eval("document.querySelector('.menubtn').click()");
    await p.eval("[...document.querySelectorAll('.ui-overlay.on button')].find((x) => x.textContent.startsWith('Deck'))?.click()");
    await until(async () => p.eval("document.querySelectorAll('.birdrow').length > 50"), 5000);
    check(await p.eval("document.querySelectorAll('.faceup .fcard').length") === 3, `${tag}: three face-up cards at full size`);
    check(await p.eval("document.querySelector('.deckcount').textContent.includes('cards left in the deck')"), `${tag}: the deck count shows`);
    await p.shot(`${SHOTS}/deck-${tag}.png`);
    await p.eval("(() => { const i = document.querySelector('.ui-overlay.on input[type=search]'); i.value = 'wren'; i.dispatchEvent(new Event('input')); })()");
    const n = await p.eval("document.querySelectorAll('.birdrow').length");
    check(n > 0 && n < 20, `${tag}: search narrows the list (${n})`);
    await p.eval("[...document.querySelectorAll('.habfilter button')].find((x) => x.textContent === 'Reeds').click()");
    await p.shot(`${SHOTS}/deck-filter-${tag}.png`);
    await p.key('Escape');
    await p.eval("window.__nestling.deck.close()");
  }
  await a.eval("document.querySelector('[data-deck]').click()");
  check(await a.eval("window.__nestling.deck.isOpen"), 'clicking the deck opens the sheet');
  await a.eval('window.__nestling.deck.close()');
  const errs = errorsOf(a).concat(errorsOf(b));
  check(errs.length === 0, `no page errors ${JSON.stringify(errs.slice(0, 2))}`);
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
