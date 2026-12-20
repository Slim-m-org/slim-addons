// SPDX-License-Identifier: GPL-2.0-or-later
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { startServer } from '../../dev/server.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

export const SHOTS = process.env.SHOTS ?? join(process.env.HOME, '.slimm-scratch/doom-shots');
mkdirSync(SHOTS, { recursive: true });

/** The dev relay under the real page policy, and one headless Chrome. */
export async function rig({ port = Number(process.env.PORT ?? 9444), max = 4, saves = true } = {}) {
  const srv = startServer({ app: new URL('../../dist/app.html', import.meta.url).pathname, module: 'freedoom', max, saves });
  const sport = await srv.listen(0);
  const chrome = await launchChrome({ port });
  const base = `http://127.0.0.1:${sport}`;
  const pages = [];
  const open = async (room, user, name, size = {}) => {
    const s = await (await fetch(`${base}/sessions?room=${room}&user=${user}&name=${encodeURIComponent(name)}`)).json();
    const page = await openPage(chrome.port, s.url, size);
    pages.push(page);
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
export { sleep };
