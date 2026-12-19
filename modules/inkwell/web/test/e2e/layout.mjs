// Every phone size, both ways: the tools, sheet, timer, blanks and guess box must be inside the viewport.
import { errorsOf, rig, SHOTS, sleep, state, until } from './lib.mjs';

const SIZES = (process.env.SIZES ?? '568x320,667x375,720x360,800x360,844x390,932x430,320x568,360x640,390x844,390x440,844x190,1024x768').split(',').map((s) => s.split('x').map(Number));
const r = await rig({ port: Number(process.env.PORT ?? 8834) });
let failed = false;
const fail = (m) => { failed = true; console.log('FAIL', m); };
const rect = (p, sel) => p.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, getComputedStyle(e).display]; })()`);
try {
  let n = 0;
  for (const [W, H] of SIZES) {
    const room = `lay${n++}`;
    const a = await r.open(room, `u${n}a`, 'Ada', { width: W, height: H, mobile: true });
    const b = await r.open(room, `u${n}b`, 'Bo', { width: W, height: H, mobile: true });
    for (const p of [a, b]) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
    for (const p of [a, b]) await p.eval('window.__inkwell.enter()');
    await sleep(300);
    const s = await rect(a, '.lfoot .ui-btn--primary');
    await a.shot(`${SHOTS}/lay-${W}x${H}-lobby.png`);
    if (s && (s[3] > H + 1 || s[1] < 0)) fail(`${W}x${H} lobby start button at y ${s[1]}..${s[3]}`);
    await a.eval('window.__inkwell.actions.start()');
    await until(async () => (await state(a))?.phase === 'choose', 8000).catch(() => {});
    await a.eval('window.__inkwell.actions.pick(0)');
    await until(async () => (await state(a))?.phase === 'draw', 8000).catch(() => {});
    await sleep(400);
    for (const [who, p] of [['drawer', null], ['guesser', null]]) {
      const page = (await a.eval('window.__inkwell.session.isDrawer')) === (who === 'drawer') ? a : b;
      const sels = who === 'drawer' ? ['.row1', '.paper', '.timer', '.word'] : ['.paper', '.compose input', '.timer', '.word'];
      for (const sel of sels) {
        const q = await rect(page, sel);
        if (!q) { fail(`${W}x${H} ${who} ${sel} missing`); continue; }
        if (q[0] < -0.5 || q[1] < -0.5 || q[2] > W + 0.5 || q[3] > H + 0.5) fail(`${W}x${H} ${who} ${sel} outside: ${q.slice(0, 4).map(Math.round)}`);
      }
      if (who === 'guesser') {
        const ci = await rect(page, '.compose input');
        const ch = await rect(page, '.chat');
        if (ci && ch && (ci[3] > ch[3] + 0.5 || ci[1] < ch[1] - 0.5)) fail(`${W}x${H} guess box cut by its panel: input ${Math.round(ci[1])}..${Math.round(ci[3])}, panel ${Math.round(ch[1])}..${Math.round(ch[3])}`);
      }
      const sm = await rect(page, '.paper');
      if (sm && sm[2] - sm[0] < 100) fail(`${W}x${H} ${who} paper only ${Math.round(sm[2] - sm[0])}px wide`);
      if (who === 'drawer') {
        const other = page === a ? b : a;
        await other.eval('window.__inkwell.session.guess("is it a cat or a dog")');
        await sleep(500);
        const f = await page.eval(`(() => {
          const play = document.querySelector('.play');
          const nofeed = play.classList.contains('nofeed');
          const feed = document.querySelector('.feed').getBoundingClientRect();
          const shown = [...document.querySelectorAll('.feed > div')].filter((c) => getComputedStyle(c).visibility !== 'hidden').map((c) => c.getBoundingClientRect());
          const whole = shown.every((r) => r.top >= feed.top - 0.5 && r.bottom <= feed.bottom + 0.5);
          const latest = document.querySelector('.latest');
          const l = latest && latest.getBoundingClientRect();
          const paper = document.querySelector('.paper').getBoundingClientRect();
          const word = document.querySelector('.word').getBoundingClientRect();
          const timer = document.querySelector('.timer').getBoundingClientRect();
          const hit = (r) => l && r.left < l.right && r.right > l.left && r.top < l.bottom && r.bottom > l.top;
          return { nofeed, feedH: feed.height, lines: shown.length, whole, latest: l && [l.top - paper.top, l.height, getComputedStyle(latest).pointerEvents], over: hit(word) || hit(timer), insidePaper: l ? l.left >= paper.left && l.right <= paper.right : null };
        })()`);
        if (f.nofeed) {
          if (!f.latest) fail(`${W}x${H} no feed and no latest-guess line`);
          else {
            if (f.over) fail(`${W}x${H} latest guess covers the word or timer`);
            if (f.latest[1] > 44) fail(`${W}x${H} latest guess is ${Math.round(f.latest[1])}px tall, not one line`);
            if (f.latest[2] !== 'none') fail(`${W}x${H} latest guess would block the pen`);
            if (!f.insidePaper) fail(`${W}x${H} latest guess leaves the sheet`);
          }
        } else {
          if (f.lines < 2 || f.feedH < 50) fail(`${W}x${H} feed shows ${f.lines} lines in ${Math.round(f.feedH)}px`);
          if (!f.whole) fail(`${W}x${H} a feed line is cut`);
        }
        console.log(`${W}x${H} drawer ${f.nofeed ? 'note over the sheet' : `feed of ${f.lines} lines`}`);
        const rows = await page.eval('(() => { const q = (s) => { const e = document.querySelector(s); const r = e.getBoundingClientRect(); return [r.top, r.bottom, r.height]; }; const tb = document.querySelector(".toolbar"); return { row1: q(".row1"), sw: q(".swatches"), br: q(".brushes"), room: tb.scrollHeight - tb.clientHeight }; })()');
        for (const k of H >= 300 ? ['row1', 'sw', 'br'] : ['row1']) {
          const [t, b, hgt] = rows[k];
          if (hgt < 36) fail(`${W}x${H} ${k} row only ${Math.round(hgt)}px tall`);
          if (t < 0 || b > H + 0.5) fail(`${W}x${H} ${k} row outside the viewport: ${Math.round(t)}..${Math.round(b)}`);
        }
        if (H >= 300 && rows.room > 1) fail(`${W}x${H} toolbar needs ${rows.room}px of scrolling`);
        const tl = await page.eval('[...document.querySelectorAll(".toolbar .tl, .toolbar .br")].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); })');
        if (tl.some((v) => v < 43.5)) fail(`${W}x${H} touch target ${Math.min(...tl)}px of ${tl.join(',')}`);
        await page.shot(`${SHOTS}/lay-${W}x${H}-drawer.png`);
        await page.eval('document.querySelector(".sw.custom").click()');
        await sleep(200);
        const pk = await rect(page, '.picker');
        if (pk && (pk[0] < -0.5 || pk[1] < -0.5 || pk[2] > W + 0.5 || pk[3] > H + 0.5)) fail(`${W}x${H} picker outside: ${pk.slice(0, 4).map(Math.round)}`);
        await page.shot(`${SHOTS}/lay-${W}x${H}-drawer-picker.png`);
        await page.eval('document.querySelector(".sw.custom").click()');
      } else await page.shot(`${SHOTS}/lay-${W}x${H}-guesser.png`);
    }
    for (const e of errorsOf(a)) fail(e.text);
    await a.close();
    await b.close();
  }
} catch (e) {
  fail(e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
