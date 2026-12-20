import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLIP_LENGTH, FIT, GROUND, SCALE_BASE, plan } from '../src/render/foeplan.ts';
import { KINDS } from '../src/render/foekinds.ts';
import { KIND_COMMON, KIND_CRAWLER, ST_CHASE, ST_DYING, ST_STAGGER, ST_STRIKE, ST_TEAR, ST_WINDUP } from '../src/survival/foes.ts';
import type { FoeView } from '../src/survival/mirror.ts';

const view = (kind: number, state: number, extra: Partial<FoeView> = {}): FoeView => ({ id: 1, kind, x: 0, y: 0, z: 0, yaw: 0, state, hp: 1, phase: 0, speed: 0, dying: 0, cast: 0, age: 0, ...extra });
const scale = (kind: number): number => (KINDS[kind].scale[1] / SCALE_BASE) * FIT;

test('a foe that is not moving stands, and one that moves plays the clip at the pace that keeps its feet on the ground', () => {
  assert.equal(plan(view(KIND_COMMON, ST_CHASE), scale(0)).clip, 'Idle');
  for (const speed of [0.6, 1.2, 2.4]) {
    const p = plan(view(KIND_COMMON, ST_CHASE, { speed }), scale(0));
    const ground = GROUND[p.clip]! * scale(0) * p.rate;
    assert.ok(Math.abs(ground - speed) < 0.01, `${p.clip} at ${speed} m/s covers ${ground}`);
  }
});

test('a speed that is measured badly cannot make the legs run at a pace no body keeps', () => {
  for (const speed of [8, 30, 200]) {
    const p = plan(view(KIND_COMMON, ST_CHASE, { speed }), scale(0));
    assert.ok(p.rate <= 1.9, `${p.clip} at ${speed} m/s plays at ${p.rate}`);
  }
});

test('a foe at the pace where the run begins keeps the gait it has instead of swapping every frame', () => {
  const edge = 1.7 * GROUND.Walk! * scale(0);
  const near = view(KIND_COMMON, ST_CHASE, { speed: edge * 0.93 });
  assert.equal(plan(near, scale(0), near.speed, false).clip, 'Walk');
  assert.equal(plan(near, scale(0), near.speed, true).clip, 'Run');
});

test('the fast foes switch to the run and the crawlers crawl', () => {
  assert.equal(plan(view(KIND_COMMON, ST_CHASE, { speed: 3.5 }), scale(0)).clip, 'Run');
  assert.equal(plan(view(KIND_CRAWLER, ST_CHASE, { speed: 2 }), scale(KIND_CRAWLER)).clip, 'Crawl');
});

test('the blow is played from the host clock: the wind-up lifts the arm, the strike swings it through', () => {
  const up = plan(view(KIND_COMMON, ST_WINDUP, { age: 0.6 }), scale(0));
  const early = plan(view(KIND_COMMON, ST_WINDUP, { age: 0.1 }), scale(0));
  const hit = plan(view(KIND_COMMON, ST_STRIKE, { age: 0.15 }), scale(0));
  assert.equal(up.clip, 'Punch');
  assert.ok(early.at! < up.at! && up.at! < hit.at!);
  assert.ok(hit.at! < CLIP_LENGTH.Punch);
});

test('a falling foe is shown at the time it has been falling, and stops at the end of the clip', () => {
  assert.ok(plan(view(KIND_COMMON, ST_DYING, { dying: 0.3 }), 1).at! < plan(view(KIND_COMMON, ST_DYING, { dying: 5 }), 1).at!);
  assert.ok(plan(view(KIND_COMMON, ST_DYING, { dying: 5 }), 1).at! < CLIP_LENGTH.Death);
});

test('tearing at boards and reeling have their own clips', () => {
  assert.equal(plan(view(KIND_COMMON, ST_TEAR), 1).clip, 'Idle_Attack');
  assert.equal(plan(view(KIND_COMMON, ST_STAGGER, { age: 0.2 }), 1).clip, 'HitReact');
});
