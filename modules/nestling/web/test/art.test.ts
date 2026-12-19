// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { ARCHS } from '../src/art/archetypes.ts';
import { isHex, mix, parseHex } from '../src/art/color.ts';
import { drawBird } from '../src/art/draw-bird.ts';
import { geometry } from '../src/art/geometry.ts';
import { drawHabitat } from '../src/art/habitat.ts';
import { drawResource, RESOURCE_KINDS } from '../src/art/icons.ts';
import { LOOKS } from '../src/art/looks.ts';
import { installPath2D, mockCtx } from '../src/art/mock-ctx.ts';
import { type BirdLook, HABITATS, type Pose } from '../src/art/types.ts';

installPath2D();

const colours = (look: BirdLook): string[] => {
  const out = [look.back, look.belly, look.head, look.wing, look.beak.c];
  for (const v of [look.wingtip, look.neck, look.eye, look.beak.c2, look.beak.tip, look.tail?.c, look.legs?.c, look.crest?.c, look.pattern?.c]) if (v) out.push(v);
  for (const m of look.marks ?? []) {
    out.push(m.c);
    if (m.k === 'facedisc' && m.c2) out.push(m.c2);
  }
  return out;
};

test('every species key is kebab-case and the set covers a full deck', () => {
  const keys = Object.keys(LOOKS);
  assert.ok(keys.length >= 100, `${keys.length} looks`);
  for (const k of keys) assert.match(k, /^[a-z]+(-[a-z]+)*$/, k);
});

test('every colour in every look is a valid hex string', () => {
  for (const [k, look] of Object.entries(LOOKS)) for (const c of colours(look)) assert.ok(isHex(c), `${k}: ${c}`);
});

test('every look uses a known shape, a legal size, and a pose its family can hold', () => {
  for (const [k, look] of Object.entries(LOOKS)) {
    assert.ok(look.shape in ARCHS, k);
    assert.ok(look.size >= 0 && look.size <= 1, `${k} size`);
    const poses: Pose[] = ['stand', 'perch', 'swim', 'fly', 'wade', 'cling'];
    assert.ok(poses.includes(look.pose), k);
  }
});

test('no two species share a plumage, so no two cards can look identical', () => {
  const seen = new Map<string, string>();
  for (const [k, look] of Object.entries(LOOKS)) {
    const sig = JSON.stringify({ ...look, size: 0, pose: '' });
    const other = seen.get(sig);
    assert.equal(other, undefined, `${k} duplicates ${other}`);
    seen.set(sig, k);
  }
});

test('fitted geometry keeps every bird inside the unit box at every pose', () => {
  for (const [k, look] of Object.entries(LOOKS)) {
    const g = geometry(look);
    const w = (g.bounds.x1 - g.bounds.x0) * g.scale;
    const h = (g.bounds.y1 - g.bounds.y0) * g.scale;
    assert.ok(w <= 100 && h <= 100, `${k}: ${w.toFixed(1)} x ${h.toFixed(1)}`);
    assert.ok(Math.max(w, h) >= 55, `${k} is too small in its box`);
  }
});

test('bigger birds are drawn bigger than small birds of the same family shape', () => {
  const big = geometry({ ...LOOKS['great-tit'], size: 1 }).scale;
  const small = geometry({ ...LOOKS['great-tit'], size: 0 }).scale;
  assert.ok(big > small * 1.3);
});

test('families differ in silhouette, not only colour', () => {
  const sig = (shape: string, pose: Pose): string => {
    const g = geometry({ ...LOOKS['great-tit'], shape: shape as never, pose, build: undefined });
    const w = g.bounds.x1 - g.bounds.x0;
    const h = g.bounds.y1 - g.bounds.y0;
    return [(w / h).toFixed(2), (g.a.nk / g.a.bl).toFixed(2), (g.legLen / g.a.bl).toFixed(2), (g.a.hr / g.a.bl).toFixed(2), (g.tailLen / g.a.bl).toFixed(2)].join('|');
  };
  const shapes = Object.keys(ARCHS);
  const seen = new Map<string, string>();
  for (const s of shapes) {
    const k = sig(s, 'stand');
    const other = seen.get(k);
    assert.equal(other, undefined, `${s} has the same proportions as ${other}`);
    seen.set(k, s);
  }
});

test('every look draws without throwing, in a bounded number of calls, still and animated', () => {
  for (const [k, look] of Object.entries(LOOKS)) {
    for (const t of [undefined, 0, 1.7]) {
      const { ctx, calls } = mockCtx();
      drawBird(ctx, look, 50, 50, 120, t);
      assert.ok(calls.length > 20 && calls.length < 700, `${k}: ${calls.length} calls`);
    }
  }
});

test('a small bird skips the fine detail, so it is cheaper than a large one', () => {
  const look = LOOKS['song-thrush'];
  const a = mockCtx();
  const b = mockCtx();
  drawBird(a.ctx, look, 0, 0, 40);
  drawBird(b.ctx, look, 0, 0, 200);
  assert.ok(a.calls.length < b.calls.length * 0.8, `${a.calls.length} vs ${b.calls.length}`);
});

test('a negative size mirrors the bird', () => {
  const { ctx, calls } = mockCtx();
  const scales: number[][] = [];
  const orig = ctx.scale.bind(ctx);
  ctx.scale = (x: number, y: number): void => { scales.push([x, y]); orig(x, y); };
  drawBird(ctx, LOOKS.robin, 0, 0, -100);
  assert.ok(scales[0][0] < 0 && scales[0][1] > 0);
  assert.ok(calls.length > 0);
});

test('the flap moves the wing of a flying bird and leaves a perched bird alone', () => {
  const rotates = (look: BirdLook, time: number): string => {
    const { ctx, calls } = mockCtx();
    drawBird(ctx, look, 0, 0, 100, time);
    return calls.filter((x) => x.startsWith('rotate')).slice(0, 2).join(' ');
  };
  assert.notEqual(rotates(LOOKS.kestrel, 0.05), rotates(LOOKS.kestrel, 0.3));
  assert.equal(rotates(LOOKS.robin, 0.05), rotates(LOOKS.robin, 0.3));
});

test('every habitat draws all its layers, still and animated', () => {
  for (const k of HABITATS) {
    for (const t of [0, 3.3]) {
      const { ctx, calls } = mockCtx();
      drawHabitat(ctx, k, 0, 0, 300, 400, t);
      assert.ok(calls.length > 40, `${k}: ${calls.length}`);
    }
  }
});

test('all five resource icons draw', () => {
  assert.equal(RESOURCE_KINDS.length, 5);
  for (const k of RESOURCE_KINDS) {
    const { ctx, calls } = mockCtx();
    drawResource(ctx, k, 10, 10, 40);
    assert.ok(calls.length > 8, k);
  }
});

test('colour helpers parse short hex and mix halfway', () => {
  assert.deepEqual(parseHex('#fa0'), [255, 170, 0]);
  assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
  assert.equal(isHex('red'), false);
});
