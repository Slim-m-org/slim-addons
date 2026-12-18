import { startServer } from '../../dev/server.mjs';
import { startNetem } from '../../dev/netem.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

export const SHOTS = process.env.SHOTS ?? '/home/npc/.slimm-scratch/games-night/ridgeline-rally/shots';

// GPU=1 draws with the machine's own graphics card instead of the software renderer.
const GPU = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];

// netem: { delay, jitter, loss } puts every page behind a bad line.
export async function rig({ port = Number(process.env.PORT ?? 9371), size = '1280,720', max = 8, extra = [], saves = true, netem = null } = {}) {
  const srv = startServer({ max, saves });
  const sport = await srv.listen(0);
  const chrome = await launchChrome({ port, size, extra: [...GPU, ...extra] });
  const line = netem ? await startNetem(sport, netem) : null;
  const base = `http://127.0.0.1:${line ? line.port : sport}`;
  const pages = [];
  const open = async (room, user, name, { width = 1280, height = 720, extra = '', theme = 'dark' } = {}) => {
    const s = await (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${encodeURIComponent(name)}`)).json();
    const page = await openPage(chrome.port, `${s.url.replace('theme=dark', `theme=${theme}`)}&test=1${extra}`, { width, height });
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
