// Changing the map and the quality many times in a row must not grow what the renderer holds.
// GPU=1 draws with the machine's own graphics card instead of the software renderer.
import { errorsOf, rig, sleep } from './lib.mjs';

const extra = process.env.GPU ? ['--use-gl=angle', '--use-angle=vulkan', '--enable-features=Vulkan', '--disable-vulkan-surface', '--disable-software-rasterizer'] : [];
const r = await rig({ port: Number(process.env.PORT ?? 9347), extra });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
const mem = async (p) => JSON.parse(await p.eval('JSON.stringify({ ...__arena.renderer().renderer.info.memory, programs: __arena.renderer().renderer.info.programs.length })'));
try {
  const p = await r.open('memory', 'u1', 'Ada', { width: 1280, height: 720 });
  await sleep(3500);
  await p.eval('__arena.start(); 0');
  const seen = [];
  for (let round = 0; round < 3; round++) {
    for (const map of [2, 1, 0]) {
      for (const q of [4, 3, 2, 1, 0, 3]) {
        await p.eval(`__arena.setQuality(${q}); 0`);
        await sleep(200);
      }
      await p.eval(`__arena.session().setOption('map', ${map}); 0`);
      await sleep(1500);
    }
    seen.push(await mem(p));
    console.log(`round ${round}: ${JSON.stringify(seen[round])}`);
  }
  check(seen[2].geometries === seen[1].geometries, `geometries stay at ${seen[1].geometries}`);
  // One texture comes and goes with the frame the count is read in, so a rise over the first round is the leak.
  check(seen[2].textures <= seen[0].textures, `textures stay at ${seen[0].textures} or fewer, now ${seen[2].textures}`);
  check(seen[2].programs === seen[1].programs, `programs stay at ${seen[1].programs}`);
  const errs = errorsOf(p);
  check(errs.length === 0, `console is clean ${errs.map((e) => e.text).join(' | ').slice(0, 300)}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
