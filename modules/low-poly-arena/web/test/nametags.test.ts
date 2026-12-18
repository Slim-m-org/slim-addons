import test from 'node:test';
import assert from 'node:assert/strict';
import { NameTags, reachPx, type TagCandidate } from '../src/ui/nametags.ts';

const base: TagCandidate = { slot: 1, x: 10, y: 10, text: 'Ada', bot: false, team: -1, friend: false, hp: 40, off: 400, reach: 40 };

function settle(tags: NameTags, c: TagCandidate, ms: number, from = 1000): ReturnType<NameTags['step']> {
  let out: ReturnType<NameTags['step']> = [];
  for (let t = 0; t <= ms; t += 16) out = tags.step(from + t, [c]);
  return out;
}

test('an enemy on screen but away from the crosshair is never named', () => {
  assert.equal(settle(new NameTags(), base, 2000).length, 0);
});

test('an enemy under the crosshair is named, without any health', () => {
  const out = settle(new NameTags(), { ...base, off: 10 }, 600);
  assert.equal(out.length, 1);
  assert.equal(out[0].hp, -1);
  assert.ok(out[0].alpha > 0.9);
});

test('the name fades away shortly after the crosshair leaves', () => {
  const t = new NameTags();
  settle(t, { ...base, off: 10 }, 600);
  assert.equal(settle(t, base, 200, 2000).length, 1, 'still fading after 0.2 s');
  assert.equal(settle(t, base, 1500, 3000).length, 0, 'gone after a second');
});

test('a teammate keeps a name and a health bar wherever the crosshair is', () => {
  const out = settle(new NameTags(), { ...base, friend: true, hp: 55 }, 600);
  assert.equal(out[0].hp, 55);
});

test('the reach grows with the size of the body on screen', () => {
  assert.ok(reachPx(400) > reachPx(60));
  assert.ok(reachPx(1) >= 34);
});
