// The weapon contact sheets: every weapon held, aimed through each optic class, and every camo on every gun at low and high quality.
// GPU=1 ~/.slimm-scratch/tools/gpu.sh node test/e2e/weaponsheet.mjs; SHEET_OUT picks the folder, PARTS=checks,held,optics,camo picks the parts; checks alone is the quick run that fails on a broken shader or an unwired sight.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, pixelStats, rig, sleep } from './lib.mjs';

const OUT = process.env.SHEET_OUT ?? `${SHOTS}/weaponsheet`;
const PARTS = (process.env.PARTS ?? 'checks,held,optics,camo').split(',');
mkdirSync(`${OUT}/cells`, { recursive: true });
const GUNS = [0, 4, 11, 5, 6, 14, 2, 1, 3, 12, 13, 15, 16, 17];
const CAMO_GUNS = process.env.CAMO_GUNS ? process.env.CAMO_GUNS.split(',').map(Number) : GUNS;
const OPTICS = [['dot', 0], ['holo', 14], ['scope', 5], ['sniper', 2]];
const CAMOS = Array.from({ length: 21 }, (_, i) => i);
const QUALITIES = process.env.CAMO_Q ? process.env.CAMO_Q.split(',').map(Number) : [0, 1, 2];
const NAMES = { 0: 'rifle', 1: 'pump', 2: 'sniper', 3: 'pistol', 4: 'smg', 5: 'marksman', 6: 'lmg', 11: 'carbine', 12: 'hand cannon', 13: 'crossbow', 14: 'chaingun', 15: 'auto shotgun', 16: 'heavy rifle', 17: 'energy rifle' };
const LOW = 0;
const MEDIUM = 1;
const HIGH = 2;
const sheet = (cells, cols, file) => execFileSync('magick', ['montage', ...cells, '-tile', `${cols}x`, '-geometry', '+2+2', '-background', '#111', `${OUT}/${file}`]);
const label = (file, text) => execFileSync('magick', [file, '-gravity', 'south', '-fill', '#fff', '-undercolor', '#000a', '-pointsize', '15', '-annotate', '+0+4', text, file]);

const r = await rig({ port: Number(process.env.PORT ?? 9491) });
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed++; };
try {
  const a = await r.open('sheet', 'ua', 'Ada', { width: 960, height: 540 });
  await sleep(3500);
  await a.eval('(() => { __arena.start(); __arena.session().setOption("map", 0); __arena.session().setOption("bots", 0); })()');
  await sleep(2500);
  await a.eval(`(() => { const s = __arena.session(); const m = s.me; m.body.x = 28; m.body.y = 0; m.body.z = 9; m.yaw = 0.35; m.pitch = -0.03;
    window.__aim = 0; Object.defineProperty(m, 'aim', { get: () => window.__aim, set: () => {}, configurable: true });
    m.loadout = ${JSON.stringify(GUNS)}; })()`);
  const hold = async (w, aim, wait) => {
    await a.eval(`(() => { const m = __arena.session().me; m.weapon = ${w}; m.switchLeft = 0; window.__aim = ${aim}; m.punchP = m.punchY = 0; })()`);
    await sleep(wait);
  };

  if (PARTS.includes('checks')) {
    const drawn = [];
    for (const q of [LOW, MEDIUM, HIGH]) {
      await a.eval(`(() => { __arena.setQuality(${q}); __arena.renderer().vm.setCamo(1); })()`);
      await hold(0, 0, 900);
      drawn.push(await a.eval('__arena.renderer().vm.camoLook.uCamoOn.value'));
    }
    check(JSON.stringify(drawn) === '[0,1,2]', `the camo's finish follows the quality level: ${JSON.stringify(drawn)}`);
    for (const c of CAMOS) { await a.eval(`__arena.renderer().vm.setCamo(${c})`); await sleep(120); }
    const errors = a.logs.filter((l) => /Shader Error|VALIDATE_STATUS|useProgram: program not valid/.test(l.text));
    check(errors.length === 0, `every camo's shader compiles ${JSON.stringify(errors).slice(0, 600)}`);
    await a.eval('__arena.setQuality(1)');
    const tint = async (camo) => {
      await a.eval(`__arena.renderer().vm.setCamo(${camo})`);
      await hold(0, 0, 900);
      const { gun } = await pixelStats(a, { gun: [0.6, 0.7, 0.8, 0.97] }, process.env.DBG ? `${OUT}/tint-${camo}.png` : null);
      return gun.rgb;
    };
    const [plain, lemon, midnight] = [await tint(0), await tint(13), await tint(20)];
    check((lemon[0] - lemon[2]) - (plain[0] - plain[2]) > 0.1, `the held gun at Medium is drawn yellow in Lemon: ${JSON.stringify([plain, lemon])}`);
    check((midnight[2] - midnight[0]) - (plain[2] - plain[0]) > 0.02, `and bluish in Midnight: ${JSON.stringify([plain, midnight])}`);
    // The paint under the finish has the same colours, so the finish is switched off alone: 0.033 when drawn, 0.006 from its sheen only.
    const crop = async (name, on) => {
      await a.eval(`__arena.renderer().vm.camoLook.uCamoOn.value = ${on}`);
      await sleep(400);
      const file = `${OUT}/finish-${name}.png`;
      await a.shot(file);
      execFileSync('magick', [file, '-crop', '288x146+576+378', '+repage', file]);
      return file;
    };
    const change = (x, y) => Number(execFileSync('magick', [x, y, '-metric', 'MAE', '-compare', '-format', '%[distortion]', 'info:']).toString());
    await a.eval('__arena.renderer().vm.setCamo(13)');
    await hold(0, 0, 900);
    const [on, again, off] = [await crop('on', 1), await crop('again', 1), await crop('off', 0)];
    const [still, finish] = [change(on, again), change(again, off)];
    check(finish > 0.015 && finish > still * 3, `the finish itself is drawn: ${finish} against ${still} between two equal pictures`);
    await a.eval('__arena.renderer().vm.camoLook.uCamoOn.value = 1; __arena.renderer().vm.setCamo(0)');

    const reflex = () => a.eval(`(() => { const e = document.querySelector('#reflex'); return !e || e.classList.contains('hidden') ? 0 : Number(e.style.opacity); })()`);
    const seen = [];
    for (const aim of [0, 0.7, 1]) { await hold(0, aim, 700); seen.push(await reflex()); }
    check(seen[0] === 0 && seen[1] === 0 && seen[2] === 1, `the red dot comes with the sight: ${JSON.stringify(seen)}`);
    await a.eval(`(() => { const h = __arena.session().me.hand; h.step = () => ({}); h.phase = 'cook'; h.cookMs = 500; })()`);
    await sleep(700);
    check(await reflex() === 0, 'and goes while a grenade is in hand');
    await a.shot(`${OUT}/grenade.png`);
    await a.eval(`(() => { const h = __arena.session().me.hand; delete h.step; h.phase = 'idle'; h.cookMs = 0; })()`);

    await a.send('Emulation.setDeviceMetricsOverride', { width: 420, height: 300, deviceScaleFactor: 1, mobile: false });
    await hold(2, 1, 900);
    const over = await a.eval(`(() => { const z = document.querySelector('#scope span').getBoundingClientRect();
      return [...document.querySelectorAll('#ammo,#vitals,#feed,#score,#minimap,#timer')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < z.right && b.right > z.left && b.top < z.bottom && b.bottom > z.top; }).map((e) => e.id); })()`);
    check(over.length === 0, `the zoom label is clear of the rest at 420x300: ${JSON.stringify(over)}`);
    await a.shot(`${OUT}/scope-small.png`);
    await a.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
    await sleep(300);
  }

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
    for (const q of QUALITIES) {
      await a.eval(`__arena.setQuality(${q})`);
      for (const w of CAMO_GUNS) {
        const cells = [];
        await hold(w, 0, 600);
        for (const c of CAMOS) {
          await a.eval(`__arena.renderer().vm.setCamo(${c})`);
          await sleep(120);
          const f = `${OUT}/cells/camo-q${q}-w${w}-c${c}.png`;
          await a.shot(f);
          execFileSync('magick', [f, '-crop', '600x330+360+210', '+repage', f]);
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
