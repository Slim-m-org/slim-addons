// The weapon contact sheets: every weapon held, aimed through each optic class, and every camo on every gun at low and high quality.
// GPU=1 ~/.slimm-scratch/tools/gpu.sh node test/e2e/weaponsheet.mjs; SHEET_OUT picks the folder, PARTS=held,optics,camo picks the sheets.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

const OUT = process.env.SHEET_OUT ?? `${SHOTS}/weaponsheet`;
const PARTS = (process.env.PARTS ?? 'held,optics,camo').split(',');
mkdirSync(`${OUT}/cells`, { recursive: true });
const GUNS = [0, 4, 11, 5, 6, 14, 2, 1, 3, 12, 13, 15, 16, 17];
const CAMO_GUNS = process.env.CAMO_GUNS ? process.env.CAMO_GUNS.split(',').map(Number) : GUNS;
const OPTICS = [['dot', 0], ['holo', 14], ['scope', 5], ['sniper', 2]];
const CAMOS = Array.from({ length: 21 }, (_, i) => i);
const NAMES = { 0: 'rifle', 1: 'pump', 2: 'sniper', 3: 'pistol', 4: 'smg', 5: 'marksman', 6: 'lmg', 11: 'carbine', 12: 'hand cannon', 13: 'crossbow', 14: 'chaingun', 15: 'auto shotgun', 16: 'heavy rifle', 17: 'energy rifle' };
const LOW = 0;
const HIGH = 2;
const sheet = (cells, cols, file) => execFileSync('magick', ['montage', ...cells, '-tile', `${cols}x`, '-geometry', '+2+2', '-background', '#111', `${OUT}/${file}`]);
const label = (file, text) => execFileSync('magick', [file, '-gravity', 'south', '-fill', '#fff', '-undercolor', '#000a', '-pointsize', '15', '-annotate', '+0+4', text, file]);

const r = await rig({ port: Number(process.env.PORT ?? 9491) });
let failed = 0;
try {
  const a = await r.open('sheet', 'ua', 'Ada', { width: 960, height: 540 });
  await sleep(3500);
  await a.eval('(() => { __arena.start(); __arena.session().setOption("bots", 0); })()');
  await sleep(2500);
  await a.eval(`(() => { const s = __arena.session(); const m = s.me; m.body.x = 28; m.body.y = 0; m.body.z = 9; m.yaw = 0.35; m.pitch = -0.03;
    window.__aim = 0; Object.defineProperty(m, 'aim', { get: () => window.__aim, set: () => {}, configurable: true });
    m.loadout = ${JSON.stringify(GUNS)}; })()`);
  const hold = async (w, aim, wait) => {
    await a.eval(`(() => { const m = __arena.session().me; m.weapon = ${w}; m.switchLeft = 0; window.__aim = ${aim}; m.punchP = m.punchY = 0; })()`);
    await sleep(wait);
  };

  if (PARTS.includes('held')) {
    await a.eval(`__arena.setQuality(${HIGH})`);
    const cells = [];
    for (const w of GUNS) {
      await hold(w, 0, 900);
      const f = `${OUT}/cells/held-${w}.png`;
      await a.shot(f);
      label(f, `${w} ${NAMES[w]}`);
      cells.push(f);
    }
    sheet(cells, 4, 'held.png');
  }

  if (PARTS.includes('optics')) {
    await a.eval(`__arena.setQuality(${HIGH})`);
    const cells = [];
    for (const [optic, w] of OPTICS) {
      for (const aim of [0.75, 1]) {
        await hold(w, aim, aim === 1 ? 700 : 500);
        const f = `${OUT}/cells/optic-${optic}-${aim}.png`;
        await a.shot(f);
        const centre = await a.eval(`(() => { const s = document.querySelector('${optic === 'dot' || optic === 'holo' ? '#reflex' : '#scope svg'}'); if (!s || s.closest('.hidden')) return null; const b = s.getBoundingClientRect(); return [b.left + b.width / 2 - innerWidth / 2, b.top + b.height / 2 - innerHeight / 2]; })()`);
        const ok = aim < 1 || (centre && Math.abs(centre[0]) < 0.6 && Math.abs(centre[1]) < 0.6);
        console.log(`${ok ? 'PASS' : 'FAIL'} ${optic} at aim ${aim}: reticle centre off the screen centre by ${JSON.stringify(centre)}`);
        if (!ok) failed++;
        label(f, `${optic} aim ${aim}`);
        cells.push(f);
      }
    }
    sheet(cells, 2, 'optics.png');
  }

  if (PARTS.includes('camo')) {
    for (const q of [LOW, HIGH]) {
      await a.eval(`__arena.setQuality(${q})`);
      for (const w of CAMO_GUNS) {
        const cells = [];
        await hold(w, 0, 600);
        for (const c of CAMOS) {
          await a.eval(`__arena.renderer().vm.setCamo(${c})`);
          await sleep(120);
          const f = `${OUT}/cells/camo-q${q}-w${w}-c${c}.png`;
          await a.shot(f);
          execFileSync('magick', [f, '-crop', '500x290+460+250', '+repage', f]);
          label(f, `camo ${c}`);
          cells.push(f);
        }
        sheet(cells, 7, `camo-q${q}-w${w}.png`);
      }
    }
    await a.eval('__arena.renderer().vm.setCamo(0)');
  }

  const errs = errorsOf(a);
  console.log(errs.length === 0 ? 'PASS' : 'FAIL', 'console clean', JSON.stringify(errs).slice(0, 400));
  if (errs.length) failed++;
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
