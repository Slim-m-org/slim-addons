import { mkdirSync } from 'node:fs';
import { startServer } from '../../dev/server.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

export const SHOTS = process.env.SHOTS ?? '/home/npc/.slimm-scratch/games-night/inkwell/shots';
mkdirSync(SHOTS, { recursive: true });

// Starts the dev server and one headless Chrome; `open` makes a page for one more player.
export async function rig({ port = Number(process.env.PORT ?? 9444), max = 12, size = '1280,800', saves = true } = {}) {
  const srv = startServer({ max, saves });
  const sport = await srv.listen(0);
  const chrome = await launchChrome({ port, size });
  const base = `http://127.0.0.1:${sport}`;
  const pages = [];
  const open = async (room, user, name, { width = 1280, height = 800, mobile = false } = {}) => {
    const s = await (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${encodeURIComponent(name)}`)).json();
    const page = await openPage(chrome.port, `${s.url}&test=1`, { width, height });
    page.user = user;
    page.name = name;
    pages.push(page);
    if (mobile) await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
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

export const say = async (p, text) => { await p.eval('document.querySelector(".compose input").focus()'); await p.type(text); };

export const state = (p) => p.eval('(() => { const s = window.__inkwell.session; return s.state && { phase: s.state.phase, drawer: s.state.drawer, turn: s.state.turn, round: s.state.round, me: s.selfId, host: s.isHost, pattern: s.state.pattern, scores: s.state.players.map(p => [p.name, p.score]) }; })()');

export { sleep };
