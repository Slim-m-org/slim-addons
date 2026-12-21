import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { startServer } from '../../dev/server.mjs';
import { startNetem } from '../../dev/netem.mjs';
import { launchChrome, openPage, sleep } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

// Pictures go to SHOTS when set, else to a folder next to this file that git ignores.
export const SHOTS = process.env.SHOTS ?? join(HERE, 'shots');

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
  for (const p of pages.slice(1)) {
    await waitFor(p, `!!${s}.ballot`, 5000);
    await p.eval(`${s}.ballot && ${s}.vote(${s}.ballot.id, true)`);
  }
  await waitFor(pages[0], `!${s}.ballot`, 5000);
}

// Polls an expression in the page until it is truthy; resolves to its value, or null after `ms`; WAITLOG=1 prints the waits over 1.5 s and the timeouts.
export async function waitFor(page, expr, ms = 10000, step = 100) {
  const t0 = Date.now();
  for (let t = 0; t < ms; t += step) {
    const v = await page.eval(expr);
    if (v) { if (process.env.WAITLOG && Date.now() - t0 > 1500) console.log(`WAIT ${Date.now() - t0} ms ${expr.slice(0, 90)}`); return v; }
    await sleep(step);
  }
  if (process.env.WAITLOG) console.log(`WAIT TIMEOUT ${ms} ms ${expr.slice(0, 90)}`);
  return null;
}

// Resolves after the page has drawn `n` more animation frames.
export const frames = (page, n = 2) => page.eval(`new Promise((ok) => { let k = 0; const f = () => (++k >= ${n} ? ok(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);

// The world is built, the shaders are compiled and frames keep arriving.
export async function ready(page, ms = 30000) {
  if (!(await waitFor(page, 'window.__arena && __arena.ready()', ms))) throw new Error('the page never became ready');
  const before = await page.eval('__arena.frameCount()');
  await frames(page, 3);
  if ((await page.eval('__arena.frameCount()')) <= before) throw new Error('the page stopped drawing');
}

// The page is drawing and the host has given it a seat: the wait that follows opening a page.
export async function seated(page, ms = 30000) {
  await ready(page, ms);
  if (!(await waitFor(page, '__arena.session().mySlot >= 0', ms, 50))) throw new Error('the page never got a seat');
}

// The page has spawned: alive, and standing where the host put it.
export const spawned = (page, ms = 20000) => waitFor(page, '__arena.session().me.alive && __arena.session().me.placed', ms, 50);

// Two pages that both see each other in the roster, so a vote or a host change has someone to reach.
export const together = (page, n = 2, ms = 20000) => waitFor(page, `__arena.session().humanCount() >= ${n}`, ms, 50);

// Decodes an 8 bit PNG from the browser into { w, h, px } with four bytes a pixel.
export function decodePng(buf) {
  let at = 8;
  let head = null;
  const data = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const kind = buf.toString('latin1', at + 4, at + 8);
    if (kind === 'IHDR') head = { w: buf.readUInt32BE(at + 8), h: buf.readUInt32BE(at + 12), depth: buf[at + 16], type: buf[at + 17] };
    if (kind === 'IDAT') data.push(buf.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  if (!head || head.depth !== 8 || (head.type !== 6 && head.type !== 2)) throw new Error('only 8 bit RGB or RGBA pictures');
  const bpp = head.type === 6 ? 4 : 3;
  const stride = head.w * bpp;
  const raw = inflateSync(Buffer.concat(data));
  const out = Buffer.alloc(head.h * stride);
  for (let y = 0; y < head.h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const cur = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      const pa = Math.abs(b - c);
      const pb = Math.abs(a - c);
      const pc = Math.abs(a + b - 2 * c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      out[y * stride + x] = (cur + pred) & 255;
    }
  }
  return { w: head.w, h: head.h, bpp, px: out };
}

// Luma statistics of a region (default the whole picture): mean and spread, the share clipped to black or white, and a 4 by 4 grid of means.
export function statsOf(png, region = [0, 0, 1, 1]) {
  const x0 = Math.floor(region[0] * png.w);
  const y0 = Math.floor(region[1] * png.h);
  const x1 = Math.max(x0 + 1, Math.floor(region[2] * png.w));
  const y1 = Math.max(y0 + 1, Math.floor(region[3] * png.h));
  const grid = Array.from({ length: 16 }, () => [0, 0]);
  let sum = 0;
  let sq = 0;
  const chan = [0, 0, 0];
  let chroma = 0;
  let black = 0;
  let white = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * png.w + x) * png.bpp;
      const l = (0.2126 * png.px[i] + 0.7152 * png.px[i + 1] + 0.0722 * png.px[i + 2]) / 255;
      sum += l;
      for (let c = 0; c < 3; c++) chan[c] += png.px[i + c] / 255;
      chroma += (Math.max(png.px[i], png.px[i + 1], png.px[i + 2]) - Math.min(png.px[i], png.px[i + 1], png.px[i + 2])) / 255;
      sq += l * l;
      n++;
      if (l < 0.02) black++;
      if (l > 0.98) white++;
      const g = grid[Math.min(3, Math.floor(((y - y0) / (y1 - y0)) * 4)) * 4 + Math.min(3, Math.floor(((x - x0) / (x1 - x0)) * 4))];
      g[0] += l;
      g[1]++;
    }
  }
  const mean = sum / n;
  const r = (v) => Math.round(v * 1e4) / 1e4;
  return { mean: r(mean), rgb: chan.map((v) => r(v / n)), chroma: r(chroma / n), sd: r(Math.sqrt(Math.max(0, sq / n - mean * mean))), black: r(black / n), white: r(white / n), grid: grid.map(([s, c]) => r(s / Math.max(1, c))) };
}

// Takes a screenshot, optionally saves it, and returns statistics for each region.
export async function pixelStats(page, regions = { all: [0, 0, 1, 1] }, file = null) {
  const shot = await page.send('Page.captureScreenshot', { format: 'png' });
  const buf = Buffer.from(shot.data, 'base64');
  if (file) writeFileSync(file, buf);
  const png = decodePng(buf);
  return Object.fromEntries(Object.entries(regions).map(([k, r]) => [k, statsOf(png, r)]));
}

export const BACKEND = process.env.GPU ? 'gpu' : 'soft';
export const GOLDEN = join(HERE, 'golden', BACKEND);
export const TOLERANCE = { mean: 0.01, sd: 0.01, clip: 0.01, cell: 0.03 };

// Compares statistics with the committed ones in golden/<backend>/<set>.json; UPDATE=1 records them instead. Returns the differences.
export function expectStats(set, key, stats, tol = TOLERANCE) {
  const file = join(GOLDEN, `${set}.json`);
  let all = {};
  try { all = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none yet */ }
  if (process.env.UPDATE) {
    all[key] = stats;
    mkdirSync(GOLDEN, { recursive: true });
    writeFileSync(file, `${JSON.stringify(Object.fromEntries(Object.entries(all).sort()), null, 1)}\n`);
    return [];
  }
  const want = all[key];
  if (!want) return [`${key}: no golden recorded (run with UPDATE=1)`];
  const diffs = [];
  const over = (what, a, b, t) => { if (Math.abs(a - b) > t) diffs.push(`${key} ${what}: ${a} vs ${b}`); };
  over('mean', stats.mean, want.mean, tol.mean);
  over('sd', stats.sd, want.sd, tol.sd);
  if (want.rgb) stats.rgb.forEach((v, i) => over(`channel ${i}`, v, want.rgb[i], tol.mean));
  if (want.chroma !== undefined) over('chroma', stats.chroma, want.chroma, tol.mean);
  over('black', stats.black, want.black, tol.clip);
  over('white', stats.white, want.white, tol.clip);
  stats.grid.forEach((v, i) => over(`cell ${i}`, v, want.grid[i], tol.cell));
  if (want.calls !== undefined && stats.calls > want.calls) diffs.push(`${key} draw calls: ${stats.calls} vs ${want.calls}`);
  if (want.tris !== undefined && stats.tris > want.tris * 1.03) diffs.push(`${key} triangles: ${stats.tris} vs ${want.tris}`);
  return diffs;
}

export const errorsOf = (page) => page.logs.filter((l) => /error|exception/.test(l.type) && !/Unrecognized Content-Security-Policy directive 'webrtc'/.test(l.text));

export { sleep };
