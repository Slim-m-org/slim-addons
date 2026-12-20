import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS } from '../src/arena.ts';
import { computeLayout, declutter, fillOf, overlaps, topbarRect } from '../src/layout.ts';
import type { Layout, Rect } from '../src/layout.ts';
import { lobbyHtml, startReason } from '../src/ui_lobby.ts';
import { themeFromHash } from '../src/theme.ts';

const SIZES: Array<{ name: string; w: number; h: number; touch: boolean }> = [
  { name: 'phone portrait', w: 390, h: 844, touch: true },
  { name: 'small phone portrait', w: 360, h: 640, touch: true },
  { name: 'phone landscape', w: 844, h: 390, touch: true },
  { name: 'small phone landscape', w: 640, h: 360, touch: true },
  { name: 'desktop', w: 1280, h: 720, touch: false },
  { name: 'big desktop', w: 1920, h: 1080, touch: false },
  { name: 'tablet portrait', w: 820, h: 1180, touch: true },
  { name: 'tablet landscape', w: 1180, h: 820, touch: true },
];

const layoutFor = (s: (typeof SIZES)[number], half: [number, number], rows = 6): Layout =>
  computeLayout({ w: s.w, h: s.h, touch: s.touch, half, reserve: { left: 0, right: 0, bottom: 0 }, hud: true, rows });

test('the arena fills at least 85 percent of the limiting side, for every arena and screen', () => {
  for (const s of SIZES) {
    for (const a of ARENAS) {
      const l = layoutFor(s, a.half);
      const longInColumns = l.wide && a.half[0] / a.half[1] > 1.4;
      const want = longInColumns ? (s.w < 700 ? 0.5 : 0.65) : 0.85;
      assert.ok(fillOf(l, a.half) >= want, `${a.name} on ${s.name}: ${fillOf(l, a.half).toFixed(2)}`);
    }
  }
});

test('the arena never spills past the screen or into the area kept for the HUD', () => {
  for (const s of SIZES) {
    for (const a of ARENAS) {
      const l = layoutFor(s, a.half);
      const [hx, hy] = l.rot ? [a.half[1], a.half[0]] : a.half;
      const box: Rect = { x: l.cam.cx - hx * l.cam.s, y: l.cam.cy - hy * l.cam.s, w: 2 * hx * l.cam.s, h: 2 * hy * l.cam.s };
      assert.ok(box.x >= -0.5 && box.y >= -0.5 && box.x + box.w <= s.w + 0.5 && box.y + box.h <= s.h + 0.5, `${a.name} on ${s.name} is on screen`);
      assert.ok(box.x >= l.area.x - 0.5 && box.x + box.w <= l.area.x + l.area.w + 0.5 && box.y >= l.area.y - 0.5 && box.y + box.h <= l.area.y + l.area.h + 0.5, `${a.name} on ${s.name} stays in its area`);
    }
  }
});

test('long arenas stand upright on a tall phone so they use the height', () => {
  const rapids = ARENAS.find((a) => a.name === 'Rapids')!;
  const phone = layoutFor(SIZES[0], rapids.half);
  assert.ok(phone.rot);
  assert.ok(!layoutFor(SIZES[2], rapids.half).rot, 'a landscape screen keeps it lying down');
  assert.ok(!layoutFor(SIZES[0], ARENAS[0].half).rot, 'a round arena is never turned');
});

function hudRects(l: Layout): Array<[string, Rect]> {
  const out: Array<[string, Rect]> = [['score', l.score], ['info', l.info], ['band', l.band], ['bars', l.bars], ['chips', l.chips]];
  l.buttons.forEach((b, i) => out.push([`touch button ${i}`, b]));
  out.push(['topbar', l.topbar]);
  if (l.status) out.push(['status', l.status]);
  return out;
}

test('nothing in the HUD overlaps a touch button, the top bar, or another HUD block', () => {
  for (const s of SIZES) {
    for (const rows of [2, 5, 8]) {
      const rects = hudRects(layoutFor(s, ARENAS[0].half, rows));
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          // The pad's buttons are round, and web-shared checks them against each other.
          if (rects[i][0].startsWith('touch') && rects[j][0].startsWith('touch')) continue;
          assert.ok(!overlaps(rects[i][1], rects[j][1]), `${rects[i][0]} and ${rects[j][0]} overlap on ${s.name} with ${rows} players: ${JSON.stringify([rects[i][1], rects[j][1]])}`);
        }
      }
    }
  }
});

test('the HUD blocks stay on screen and outside the arena', () => {
  for (const s of SIZES) {
    for (const a of ARENAS) {
      const l = layoutFor(s, a.half, 8);
      const [hx, hy] = l.rot ? [a.half[1], a.half[0]] : a.half;
      const arena: Rect = { x: l.cam.cx - hx * l.cam.s, y: l.cam.cy - hy * l.cam.s, w: 2 * hx * l.cam.s, h: 2 * hy * l.cam.s };
      for (const [name, r] of hudRects(l)) {
        assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= s.w && r.y + r.h <= s.h, `${name} is on screen on ${s.name}`);
        if (name === 'topbar' || name === 'status') continue;
        assert.ok(!overlaps(r, arena), `${name} overlaps the ${a.name} arena on ${s.name}`);
      }
    }
  }
});

test('the top bar sits where the page puts it', () => {
  assert.deepEqual(topbarRect(390, 844), { x: 390 - 8 - 168, y: 54, w: 168, h: 36 });
  assert.equal(topbarRect(844, 390).y, 390 - 12 - 36);
  assert.equal(topbarRect(1280, 720).y, 720 - 12 - 36);
  assert.equal(topbarRect(844, 390, true).y, 8, 'out of the way of the thumbs');
});

test('a lobby panel pushes the arena aside and it still fits what is left', () => {
  const half = ARENAS[0].half;
  const l = computeLayout({ w: 1280, h: 720, touch: false, half, reserve: { left: 0, right: 352, bottom: 0 }, hud: false, rows: 0 });
  assert.ok(l.cam.cx + half[0] * l.cam.s <= 1280 - 352 + 1);
});

test('names that would sit on top of each other are moved apart, and yours stays put', () => {
  const tags = [
    { x: 100, y: 50, w: 40, h: 12, keep: false },
    { x: 105, y: 52, w: 40, h: 12, keep: true },
    { x: 98, y: 55, w: 40, h: 12, keep: false },
  ];
  declutter(tags, 11);
  assert.equal(tags[1].y, 52);
  for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++) assert.ok(!overlaps(tags[i], tags[j]), `tags ${i} and ${j} overlap`);
});

test('the page follows the theme in its address', () => {
  assert.equal(themeFromHash('#t=abc&theme=light'), true);
  assert.equal(themeFromHash('theme=dark'), false);
  assert.equal(themeFromHash(''), false);
});

test('Start says why it is greyed out, for the host and for a guest', () => {
  assert.match(startReason(true), /bots/);
  assert.match(startReason(false), /friend/);
});

test('a lone host sees the reason in the lobby, and a guest cannot change the settings', () => {
  const st = { settings: { bots: 0, fill: 4, target: 5, arena: 0, mode: 0, mod: 0 }, members: [{ id: 'a', slot: 0, name: 'A', bot: false, wins: 0, ko: 0, falls: 0, late: false, team: -1 }] } as never;
  const model = { you: 'a', hostId: 'a', humans: 1 } as never;
  assert.match(lobbyHtml(model, st), /Start needs a second boat/);
  const guest = lobbyHtml({ you: 'b', hostId: 'a', humans: 2 } as never, { ...(st as object), members: [{ id: 'a', slot: 0, name: 'A' }, { id: 'b', slot: 1, name: 'B' }] } as never);
  const buttons = guest.match(/<button data-act="(bots|target|mode|arena|mod)"[^>]*>/g) ?? [];
  assert.ok(buttons.length > 10 && buttons.every((b) => b.includes('disabled')), 'every setting button is disabled for a guest');
});

test('on a tall phone the lobby sheet leaves the arena a preview that is still most of the width', () => {
  const half = ARENAS[0].half;
  const l = computeLayout({ w: 390, h: 844, touch: true, half, reserve: { left: 0, right: 0, bottom: 422 }, hud: false, rows: 0 });
  assert.ok(fillOf(l, half) >= 0.75, `${fillOf(l, half).toFixed(2)}`);
  assert.ok(l.cam.cy + half[1] * l.cam.s <= 844 - 422 + 1);
});
