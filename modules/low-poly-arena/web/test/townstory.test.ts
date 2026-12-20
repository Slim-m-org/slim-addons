import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SQUARE_MAP, STRIKE_NONE, TOWER } from '../src/survival/layout.ts';
import { PHASE_OVER, PHASE_PREP, type SvFrame } from '../src/survival/pack.ts';
import { LINES, TownStory } from '../src/survival/townstory.ts';

const frame = (o: Partial<SvFrame> = {}): SvFrame => ({ wave: 0, phase: PHASE_PREP, power: 0, strike: STRIKE_NONE, lanterns: 0, bell: 0, exit: 0, won: false, foes: [], ...o }) as unknown as SvFrame;
const far = { x: -30, z: 19 };

test('each line is told once, when its moment comes', () => {
  const s = new TownStory();
  assert.deepEqual(s.step(SQUARE_MAP, frame(), far), [LINES.start]);
  assert.deepEqual(s.step(SQUARE_MAP, frame(), far), []);
  assert.deepEqual(s.step(SQUARE_MAP, frame(), { x: TOWER.x + 3, z: TOWER.z }), [LINES.tower]);
  assert.deepEqual(s.step(SQUARE_MAP, frame({ wave: 2, power: 1 }), far), [LINES.power]);
  assert.deepEqual(s.step(SQUARE_MAP, frame({ wave: 3, power: 1, strike: 10 }), far), [LINES.toll]);
  assert.deepEqual(s.step(SQUARE_MAP, frame({ wave: 10, power: 1, exit: 1 }), far), [LINES.tram]);
});

test('the three ends of a night each have their own line', () => {
  const end = (o: Partial<SvFrame>): string[] => new TownStory().step(SQUARE_MAP, frame({ wave: 10, phase: PHASE_OVER, ...o }), null);
  assert.deepEqual(end({ won: true }), [LINES.left]);
  assert.deepEqual(end({ won: true, bell: 2 }), [LINES.silent]);
  assert.deepEqual(end({}), [LINES.lost]);
});

test('a new night tells it all again, and other maps have none of it', () => {
  const s = new TownStory();
  s.step(SQUARE_MAP, frame(), far);
  s.step(SQUARE_MAP, frame({ wave: 4 }), far);
  assert.deepEqual(s.step(SQUARE_MAP, frame(), far), [LINES.start]);
  assert.deepEqual(new TownStory().step(SQUARE_MAP - 1, frame(), far), []);
});
