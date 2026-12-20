import { startServer } from '../../dev/server.mjs';
import { startNetem } from '../../dev/netem.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

export const SHOTS = process.env.SHOTS ?? '/home/npc/.slimm-scratch/wa-game/shots';

// GPU=1 draws with the machine's own graphics card instead of the software renderer.
const GPU = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];

export const AUTOPLAY = `(() => {
  const a = window.__arena; const s = a.session();
  if (window.__ap) clearInterval(window.__ap);
  window.__ap = setInterval(() => {
    const me = s.me;
    if (!me.alive) { a.setInput({ fire: false, fwd: 0, side: 0 }); return; }
    let best = null, bd = 1e9;
    for (const v of s.views()) { if (!v.alive) continue; const d = Math.hypot(v.x - me.body.x, v.z - me.body.z); if (d < bd) { bd = d; best = v; } }
    if (!best) { a.setInput({ fwd: 1, side: 0, fire: false }); return; }
    const dx = best.x - me.body.x, dz = best.z - me.body.z, ey = me.body.y + 1.62;
    me.yaw = Math.atan2(-dx, -dz); me.pitch = Math.atan2(best.y + 1.3 - ey, Math.hypot(dx, dz));
    a.setInput({ fire: bd < 40, fwd: bd > 9 ? 1 : 0, side: Math.sin(Date.now() / 700), jump: false, sprint: false, weapon: bd < 9 ? 1 : 0 });
  }, 33);
})()`;

// netem: { delay, jitter, loss } puts every page behind a bad line.
export async function rig({ port = Number(process.env.PORT ?? 9333), size = '1280,720', max = 12, extra = [], saves = true, netem = null } = {}) {
  const srv = startServer({ max, saves });
  const sport = await srv.listen(0);
  const chrome = await launchChrome({ port, size, extra: [...GPU, ...extra] });
  const line = netem ? await startNetem(sport, netem) : null;
  const base = `http://127.0.0.1:${line ? line.port : sport}`;
  const pages = [];
  const open = async (room, user, name, { width = 1280, height = 720, extra = '', theme = 'dark', touch = false } = {}) => {
    const s = await (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${encodeURIComponent(name)}`)).json();
    const page = await openPage(chrome.port, `${s.url.replace('theme=dark', `theme=${theme}`)}&test=1${extra}`, { width, height, touch });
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

// Everybody on these pages agrees on what to play: the first suggests it and the rest vote for it.
export async function agree(pages, patch) {
  const s = '__arena.session()';
  await pages[0].eval(`${s}.suggest({ mode: ${s}.mode, map: ${s}.world.id, bots: ${s}.bots, level: ${s}.level, ...${JSON.stringify(patch)} })`);
  await sleep(700);
  for (const p of pages.slice(1)) await p.eval(`${s}.ballot && ${s}.vote(${s}.ballot.id, true)`);
  await sleep(700);
}

export const errorsOf = (page) => page.logs.filter((l) => /error|exception/.test(l.type) && !/Unrecognized Content-Security-Policy directive 'webrtc'/.test(l.text));

export { sleep };
