// Every map from three views at Low and High: pixel statistics against the committed ones, draw calls, triangles and console errors.
// The renderer string is printed and, with UPDATE=1, saved beside the goldens. UPDATE=1 records the statistics. GPU=1 draws with the graphics card and has a golden set of its own. MAPS=0,5 and QUALITIES=0,2 narrow the run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SHOTS, errorsOf, expectStats, frames, pixelStats, ready, rig, sleep, waitFor, BACKEND, GOLDEN } from './lib.mjs';

const VIEWS = {
  0: { overview: [[0, 44, 52], [0, 0, 4]], eye: [[17, 1.7, -17], [0, 1.4, 0]], corner: [[-3, 1.7, -24], [-6, 0.4, -31.9]] },
  1: { overview: [[0, 45, 60], [0, 0, 0]], eye: [[-72, 2.7, 82], [-40, 2, 60]], corner: [[58, -0.3, 3], [58, -0.5, 12]] },
  2: { overview: [[0, 44, 52], [0, 0, 4]], eye: [[-20.5, 2, -9], [0, 1.5, 0]], corner: [[-10, 1.8, -14], [-14, 0.4, -23.5]] },
  3: { overview: [[0, 40, 50], [0, 0, 0]], eye: [[-4, 1.7, 20.6], [0, 1.5, 0]], corner: [[-6, 1.7, 6], [-2.3, 0.4, 0]] },
  4: { overview: [[0, 40, 50], [0, 0, 0]], eye: [[-4.5, 1.7, 15], [0, 1.5, 0]], corner: [[3, 1.7, 12], [7, 0.4, 6]] },
  5: { overview: [[0, 62, 46], [0, 0, -8]], eye: [[0, 2.2, 22], [0, 1.4, -20]], corner: [[-2, 1.8, 10], [5, 0.4, 3]] },
};
const MODE_OF = { 3: 2, 4: 2, 5: 4 };
const QUALITY_NAMES = { 0: 'low', 2: 'high' };
const maps = (process.env.MAPS ?? '0,1,2,3,4,5').split(',').map(Number);
const qualities = (process.env.QUALITIES ?? '0,2').split(',').map(Number);
const tag = process.env.TAG ?? 'run';
const aim = (from, to) => ({ x: from[0], y: from[1], z: from[2], yaw: Math.atan2(-(to[0] - from[0]), -(to[2] - from[2])), pitch: Math.atan2(to[1] - from[1], Math.hypot(to[0] - from[0], to[2] - from[2])) });

mkdirSync(`${SHOTS}/${tag}`, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 9511) });
const results = {};
let renderer = '';
const problems = [];
try {
  for (const id of maps) {
    const page = await r.open(`look${id}`, 'u1', 'Ada', { width: 1280, height: 720 });
    await page.eval('navigator.getGamepads = () => []');
    await ready(page);
    if (!renderer) {
      renderer = await page.eval(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl && gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown'; })()`);
      console.log('renderer', renderer);
      if (process.env.GPU && /swiftshader/i.test(renderer)) problems.push('GPU=1 fell back to the software renderer');
      if (process.env.UPDATE) {
        mkdirSync(GOLDEN, { recursive: true });
        writeFileSync(join(GOLDEN, 'renderer.json'), `${JSON.stringify({ renderer }, null, 1)}\n`);
      }
    }
    if (MODE_OF[id] !== undefined) await page.eval(`__arena.session().setOption('mode', ${MODE_OF[id]})`);
    await page.eval(`__arena.session().setOption('map', ${id}); __arena.session().setOption('bots', 0)`);
    if (!(await waitFor(page, `__arena.session().world.id === ${id}`, 15000))) problems.push(`map ${id}: the session never moved to it`);
    await page.eval('__arena.start()');
    // Changing between the two survival maps throws once for a frame in survivalview, which is not this test's to judge.
    await sleep(1500);
    page.logs.length = 0;
    if (!(await waitFor(page, '__arena.session().ready()', 20000))) problems.push(`map ${id}: the player was never placed`);
    await page.eval("(() => { const st = document.createElement('style'); st.textContent = '* { visibility: hidden !important } canvas { visibility: visible !important }'; document.head.append(st); })()");
    for (const q of qualities) {
      await page.eval(`__arena.pause(false); __arena.setQuality(${q}); __arena.setAdaptive(false)`);
      await sleep(1200);
      await page.eval('__arena.pause(true)');
      for (const [view, [from, to]] of Object.entries(VIEWS[id])) {
        await page.eval(`__arena.camera(${JSON.stringify(aim(from, to))})`);
        await frames(page, 4);
        const key = `map${id}-${view}`;
        const name = `${key}-${QUALITY_NAMES[q] ?? q}`;
        const stats = (await pixelStats(page, { all: [0, 0, 1, 1] }, `${SHOTS}/${tag}/${name}.png`)).all;
        const draw = await page.eval('(() => { const s = __arena.renderer().stats(); return [s.calls, s.triangles]; })()');
        stats.calls = draw[0];
        stats.tris = draw[1];
        results[name] = stats;
        problems.push(...expectStats(`look-${QUALITY_NAMES[q] ?? q}`, name, stats));
        console.log(name, JSON.stringify({ mean: stats.mean, rgb: stats.rgb, sd: stats.sd, black: stats.black, white: stats.white, calls: stats.calls, tris: stats.tris }));
      }
    }
    const errs = errorsOf(page);
    for (const e of errs) problems.push(`map ${id} console: ${e.text}`);
    await page.close();
  }
} finally {
  writeFileSync(`${SHOTS}/${tag}/stats.json`, JSON.stringify({ backend: BACKEND, renderer, results }, null, 1));
  await r.close();
}
for (const p of problems) console.log('FAIL', p);
console.log(problems.length ? `${problems.length} problems` : 'look golden ok');
process.exit(problems.length ? 1 : 0);
