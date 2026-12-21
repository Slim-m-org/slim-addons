import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instanceOf, MAP_COUNT } from '../src/maps.ts';
import { FINISH, LOOKS, finishOf, skyHarmonics, sunDir, type Look } from '../src/render/looks.ts';
import { mapMeshesOf } from '../src/mapkit/registry.ts';
import { paintGeometry } from '../src/render/paint.ts';

type V3 = [number, number, number];

// The film curve of post.ts, so the check sees what the player sees.
function film(c: V3): V3 {
  const a = [0.59719 * c[0] + 0.35458 * c[1] + 0.04823 * c[2], 0.076 * c[0] + 0.90834 * c[1] + 0.01566 * c[2], 0.0284 * c[0] + 0.13383 * c[1] + 0.83777 * c[2]];
  const t = a.map((x) => (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.432951) + 0.238081));
  const out: V3 = [1.60475 * t[0] - 0.53108 * t[1] - 0.07367 * t[2], -0.10208 * t[0] + 1.10813 * t[1] - 0.00605 * t[2], -0.00327 * t[0] - 0.07276 * t[1] + 1.07602 * t[2]];
  return out.map((x) => Math.min(1, Math.max(0, x))) as V3;
}

const luma = (c: V3): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

function sh(look: Look, d: V3): V3 {
  const [x, y, z] = d;
  const basis = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
  const coef = skyHarmonics(look);
  return [0, 1, 2].map((ch) => Math.max(0, basis.reduce((s, b, k) => s + b * coef[k][ch], 0)) / Math.PI) as V3;
}

// What a mid grey floor in the sun, and a mid grey wall in the shade, come out as on screen, 0 to 1.
function exposure(look: Look): { sunlit: number; shade: number } {
  const sun = sunDir(look);
  const up = sh(look, [0, 1, 0]);
  const side = sh(look, [1, 0, 0]);
  const grey = 0.5 * look.exposure * 1.7;
  const sunlit = up.map((v, k) => v + (look.sun[k] * sun[1]) / Math.PI).map((v) => v * grey) as V3;
  return { sunlit: luma(film(sunlit)), shade: luma(film(side.map((v) => v * grey) as V3)) };
}

const night = (look: Look): boolean => finishOf(look).night;

test('every map has a look', () => assert.equal(LOOKS.length, MAP_COUNT));

test('daylight maps land in one exposure band, so none is far darker or brighter than the others', () => {
  const day = LOOKS.filter((l) => !night(l)).map(exposure);
  for (const e of day) {
    assert.ok(e.sunlit > 0.4 && e.sunlit < 0.65, `sunlit grey reads ${e.sunlit.toFixed(2)}`);
    assert.ok(e.shade > 0.08 && e.shade < 0.25, `shaded grey reads ${e.shade.toFixed(2)}`);
  }
  const lit = day.map((e) => e.sunlit);
  assert.ok(Math.max(...lit) - Math.min(...lit) < 0.15, 'daylight maps differ too much in exposure');
});

test('night maps stay readable and ask for the gentler finish', () => {
  const dark = LOOKS.filter(night);
  assert.ok(dark.length >= 2);
  for (const l of dark) {
    assert.ok(exposure(l).sunlit > 0.02, 'a night map must not fall to black');
    assert.ok(finishOf(l).ao <= 0.4 && finishOf(l).grime <= 0.3, 'a dark map takes less darkening paint');
  }
});

test('finish strengths are sane for every look', () => {
  for (const l of LOOKS) {
    const f = finishOf(l);
    for (const k of ['ao', 'grime', 'tint', 'detail', 'grain'] as const) assert.ok(f[k] >= 0 && f[k] <= 1, `${k} ${f[k]}`);
    assert.ok(f.wear >= 1 && f.wear <= 1.4);
  }
  assert.equal(FINISH.night, false);
});

const meanLuma = (g: { getAttribute(n: string): { array: ArrayLike<number> } }): number => {
  const c = g.getAttribute('color').array;
  let s = 0;
  for (let i = 0; i < c.length; i += 3) s += 0.3 * c[i] + 0.59 * c[i + 1] + 0.11 * c[i + 2];
  return s / (c.length / 3);
};

// The yard is skipped here for time; the golden run covers it.
for (const id of [0, 3, 4, 5]) {
  test(`painting map ${id} darkens contact but keeps the average colour`, () => {
    const world = instanceOf(id);
    const raw = mapMeshesOf(world);
    const painted = paintGeometry(raw.dull, world, finishOf(LOOKS[id]), id).geometry;
    const ratio = meanLuma(painted) / meanLuma(raw.dull);
    assert.ok(ratio < 1.01 && ratio > (night(LOOKS[id]) ? 0.85 : 0.75), `average colour is ${(ratio * 100).toFixed(0)}% of the unpainted`);
  });
}

test('painting is deterministic', () => {
  const world = instanceOf(5);
  const raw = mapMeshesOf(world);
  const a = paintGeometry(raw.dull, world, FINISH, 5).geometry.getAttribute('color').array;
  const b = paintGeometry(raw.dull, world, FINISH, 5).geometry.getAttribute('color').array;
  assert.equal(Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)), 0);
});
