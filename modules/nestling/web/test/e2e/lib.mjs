import { mkdirSync } from 'node:fs';
import { startServer } from '../../dev/server.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

export const SHOTS = process.env.SHOTS ?? new URL('../../dist/shots', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

// Starts the dev server and one headless Chrome; `open` makes a page for one more player.
export async function rig({ port = Number(process.env.PORT ?? 9444), max = 12, size = '1280,800', saves = true } = {}) {
  const srv = startServer({ max, saves });
  const sport = await srv.listen(0);
  const chrome = await launchChrome({ port, size });
  const base = `http://127.0.0.1:${sport}`;
  const pages = [];
  const open = async (room, user, name, { width = 1280, height = 800, mobile = false, theme = 'dark' } = {}) => {
    const s = await (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${encodeURIComponent(name)}`)).json();
    const page = await openPage(chrome.port, `${s.url.replace('theme=dark', `theme=${theme}`)}&test=1`, { width, height });
    page.user = user;
    page.name = name;
    pages.push(page);
    if (mobile) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
      await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    }
    return page;
  };
  return {
    srv, chrome, base, open, pages,
    async close() {
      for (const p of pages) { try { await p.close(); } catch { /* closed */ } }
      await chrome.close();
      await srv.close();
    },
  };
}

export const errorsOf = (page) => page.logs.filter((l) => /error|exception/.test(l.type) && !/Unrecognized Content-Security-Policy directive 'webrtc'/.test(l.text));

export async function until(fn, ms = 10000, step = 100) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > ms) throw new Error(`timed out waiting for ${fn.toString().slice(0, 120)}`);
    await sleep(step);
  }
}

export const view = (p) => p.eval('(() => { const s = window.__nestling.session; return s.view && { phase: s.view.phase, v: s.view.v, active: s.view.active, pend: s.view.pend, me: s.seat, host: s.isHost, round: s.view.round, scores: s.view.seats.map((x) => x.name) }; })()');
export const screen = (p) => p.eval('window.__nestling.screen()');
export const press = (p, sel, i = 0, how = 'click') => (how === 'tap' ? p.tapSel(sel, i) : p.clickSel(sel, i));

export { sleep };

// Presses Start and picks the first private goal, pressing Start again if the table did not move on.
export async function startAndKeep(p) {
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await p.eval("!!document.querySelector('[data-go=start]')")) await p.clickSel('[data-go=start]');
    try {
      await until(async () => p.eval("!!document.querySelector('[data-keep=\"0\"]')"), 5000);
      break;
    } catch (e) {
      if (attempt === 2) throw e;
    }
  }
  await p.clickSel('[data-keep="0"]');
}

// Some weather lets Forage take a third token, so keep picking until the game accepts it.
export async function pickTokens(p, how = 'click') {
  for (let i = 0; i < 4 && (await p.eval("document.querySelector('[data-go=confirm]').disabled")); i++) await press(p, '.tok.pick', i, how);
}
