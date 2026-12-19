import { startServer } from '../../dev/server.mjs';
import { startNetem } from '../../dev/netem.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

export const SHOTS = process.env.SHOTS ?? '/home/npc/.slimm-scratch/g8-tmp/blocks/shots';

// Starts the dev relay and one headless Chrome, and hands back a way to open pages as different players.
// netem: { delay, jitter, loss } puts every page behind a bad line.
export async function rig({ port = Number(process.env.PORT ?? 9341), size = '1280,720', max = 8, extra = [], saves = true, netem = null } = {}) {
  const srv = startServer({ max, saves });
  const sport = await srv.listen(0);
  const chrome = await launchChrome({ port, size, extra });
  const line = netem ? await startNetem(sport, netem) : null;
  const base = `http://127.0.0.1:${line ? line.port : sport}`;
  const pages = [];
  const open = async (room, user, name, { width = 1280, height = 720, extra: more = '', touch = false, dark = false } = {}) => {
    const s = await (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${encodeURIComponent(name)}`)).json();
    const page = await openPage(chrome.port, `${s.url}&test=1${more}`, { width, height, touch, dark });
    page.user = user;
    page.name = name;
    pages.push(page);
    return page;
  };
  return {
    srv, chrome, base, open, pages,
    admin: (path) => fetch(`${base}/admin/${path}`).then((r) => r.text()),
    async close() {
      for (const p of pages) { try { await p.close(); } catch { /* closed */ } }
      await chrome.close();
      await line?.close();
      await srv.close();
    },
  };
}

export const errorsOf = (page) => page.logs.filter((l) => /error|exception/.test(l.type) && !/Unrecognized Content-Security-Policy directive 'webrtc'/.test(l.text));

export { sleep };

// Real touch input, the way a phone sends it.
export async function tapAt(page, x, y, hold = 40) {
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await sleep(hold);
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function centerOf(page, sel) {
  return page.eval(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, off: getComputedStyle(e).display === 'none' }; })()`);
}

export async function tapSel(page, sel, hold = 40) {
  const c = await centerOf(page, sel);
  if (!c || c.off) return false;
  await tapAt(page, c.x, c.y, hold);
  return true;
}

export async function swipe(page, from, to, ms = 160, steps = 8) {
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1], id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    await sleep(ms / steps);
    await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from[0] + ((to[0] - from[0]) * i) / steps, y: from[1] + ((to[1] - from[1]) * i) / steps, id: 1 }] });
  }
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

// The relay picks the host by who connected first, which load can reorder; tests need the host page first.
export async function hostFirst(...pages) {
  const flags = await Promise.all(pages.map((p) => p.eval('__sf.session.isHost')));
  const i = flags.indexOf(true);
  return i <= 0 ? pages : [pages[i], ...pages.filter((_, k) => k !== i)];
}
