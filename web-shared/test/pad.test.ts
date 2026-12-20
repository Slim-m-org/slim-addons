import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PadFingers } from '../src/pad.ts';
import { arcSpots, mainSpot, padScale, STICK_R, stickVector, type Spot } from '../src/padlayout.ts';

const gap = (a: Spot, b: Spot): number => Math.hypot(a.right - b.right, a.bottom - b.bottom) - (a.size + b.size) / 2;

test('no button touches another or leaves the corner, however many a game asks for', () => {
  for (let inner = 1; inner <= 4; inner++) {
    for (let outer = 0; outer <= 5; outer++) {
      const all = [mainSpot(), ...arcSpots(0, inner), ...arcSpots(1, outer)];
      all.forEach((a, i) => {
        assert.ok(a.right >= a.size / 2 && a.bottom >= a.size / 2, `${inner}+${outer}: button ${i} is on the screen`);
        for (const b of all.slice(i + 1)) assert.ok(gap(a, b) >= 4, `${inner}+${outer}: button ${i} has room`);
      });
    }
  }
});

test('the whole pad fits the shortest phone held sideways', () => {
  const k = padScale(568, 270);
  const top = Math.max(...[...arcSpots(0, 4), ...arcSpots(1, 5)].map((s) => (s.bottom + s.size / 2) * k));
  assert.ok(top <= 270, `the top button ends at ${top}`);
});

test('the stick has a still middle, grows from there and never passes one', () => {
  assert.deepEqual(stickVector(4, 0), [0, 0]);
  const [x] = stickVector(STICK_R / 2, 0);
  assert.ok(x > 0.3 && x < 0.5);
  const [dx, dy] = stickVector(300, -300);
  assert.ok(Math.abs(Math.hypot(dx, dy) - 1) < 1e-9 && dx > 0 && dy < 0);
});

function pad() {
  const log: string[] = [];
  const at: Array<[number, number]> = [];
  const turns: Array<[number, number]> = [];
  const fingers = new PadFingers({ press: (id) => log.push(`+${id}`), release: (id) => log.push(`-${id}`), look: (x, y) => turns.push([x, y]), stick: (x, y) => at.push([x, y]) });
  return { fingers, log, at, turns };
}

test('a thumb on the stick, one on a button and one on the view do not disturb each other', () => {
  const p = pad();
  p.fingers.down(1, { kind: 'stick' }, 100, 200);
  p.fingers.down(2, { kind: 'button', id: 'fire', turns: false }, 600, 200);
  p.fingers.down(3, { kind: 'look' }, 400, 100);
  p.fingers.move(1, 100, 200 - STICK_R);
  p.fingers.move(3, 412, 95);
  p.fingers.move(2, 640, 200);
  assert.deepEqual(p.turns, [[12, -5]], 'only the view finger turns the view');
  p.fingers.up(2);
  assert.deepEqual(p.log, ['+fire', '-fire']);
  assert.deepEqual(p.at.at(-1), [0, -1], 'the stick is still pushed');
  p.fingers.up(1);
  assert.deepEqual(p.at.at(-1), [0, 0]);
});

test('a second finger cannot take the stick, and a button that turns keeps aiming', () => {
  const p = pad();
  assert.ok(p.fingers.down(1, { kind: 'stick' }, 0, 0));
  assert.ok(!p.fingers.down(2, { kind: 'stick' }, 50, 50));
  p.fingers.down(3, { kind: 'button', id: 'fire', turns: true }, 0, 0);
  p.fingers.move(3, 5, 5);
  assert.deepEqual(p.turns, [[5, 5]]);
});

test('letting go of everything releases each held button once', () => {
  const p = pad();
  p.fingers.down(1, { kind: 'button', id: 'a', turns: false }, 0, 0);
  p.fingers.down(2, { kind: 'stick' }, 0, 0);
  p.fingers.upAll();
  p.fingers.up(1);
  assert.deepEqual(p.log, ['+a', '-a']);
  assert.equal(p.fingers.thumb, null);
});
