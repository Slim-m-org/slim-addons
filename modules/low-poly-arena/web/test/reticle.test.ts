import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { SIM_DT } from '../src/consts.ts';
import { IDLE_INPUT, LocalPlayer } from '../src/player.ts';
import { lensSvg, opticColor, reflexSvg, reticleMarks } from '../src/ui/reticle.ts';
import { CSS } from '../src/ui/styles.ts';
import { SPECS } from '../src/weapons/specs.ts';
import type { Optic } from '../src/weapons/spec.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { world } from './room.ts';

const SIGHT_OPTICS: Record<string, Optic[]> = { dot: ['dot'], ring: ['holo'], iron: ['irons'], scope: ['scope', 'sniper'], none: ['none'] };

test('every weapon names the optic its model carries, and the magnified ones zoom further than the rest', () => {
  for (const s of SPECS) {
    const sight = s.view.look.parts.find((p) => p.part === 'sight');
    const kind = sight?.part === 'sight' ? sight.kind : 'none';
    const fits = WEAPONS[s.id].melee || WEAPONS[s.id].zoom.length === 0 ? s.view.optic === 'none' || s.view.optic === 'irons' : SIGHT_OPTICS[kind].includes(s.view.optic);
    assert.ok(fits, `${WEAPONS[s.id].name}: ${kind} drawn, ${s.view.optic} named`);
    const zoom = Math.max(1, ...WEAPONS[s.id].zoom);
    if (s.view.optic === 'scope') assert.ok(zoom >= 2 && zoom < 4, WEAPONS[s.id].name);
    if (s.view.optic === 'sniper') assert.ok(zoom >= 4, WEAPONS[s.id].name);
    if (s.view.optic === 'dot' || s.view.optic === 'holo') assert.ok(zoom < 2, WEAPONS[s.id].name);
  }
  for (const o of ['dot', 'holo', 'scope', 'sniper'] as const) assert.ok(SPECS.some((s) => s.view.optic === o), `some weapon uses ${o}`);
});

test('each reticle is centred on the aim point and mirrors left to right', () => {
  for (const o of ['dot', 'holo', 'scope', 'sniper'] as const) {
    const marks = reticleMarks(o);
    assert.ok(marks.length > 0, o);
    const key = (x: number, y: number, x2 = 0, y2 = 0): string => [x, y, x2, y2].map((v) => v.toFixed(4)).join(',');
    const keys = new Set(marks.map((m) => `${m.kind}:${key(m.x, m.y, m.x2, m.y2)}`));
    for (const m of marks) {
      const mirrored = [`${m.kind}:${key(-m.x, m.y, -(m.x2 ?? 0), m.y2)}`, `${m.kind}:${key(-(m.x2 ?? 0), m.y2 ?? 0, -m.x, m.y)}`];
      assert.ok(mirrored.some((k) => keys.has(k)) || (m.x === 0 && (m.x2 ?? 0) === 0), `${o} ${m.kind} at ${m.x},${m.y} has no mirror`);
    }
    const centred = marks.some((m) => (m.kind === 'dot' || m.kind === 'chevron') && m.x === 0 && m.y === 0)
      || (marks.some((m) => m.kind === 'line' && m.x === 0 && m.y === 0 && m.x2 !== 0) && marks.some((m) => m.kind === 'line' && m.x === 0 && m.y === 0 && m.y2 !== 0));
    assert.ok(centred, `${o} marks the aim point itself`);
  }
});

test('the drawn sights are vectors centred on the screen, every line keeps its width at any size, and no two share an id', () => {
  const reflex = reflexSvg('holo', 0xff4a2a);
  assert.match(reflex, /viewBox="-32 -32 64 64"/);
  assert.match(reflex, /width="64" height="64"/);
  assert.match(CSS, /#reflex\{position:absolute;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px/);
  for (const o of ['scope', 'sniper'] as const) {
    const lens = lensSvg(o);
    assert.match(lens, /viewBox="-100 -100 200 200"/);
    for (const el of lens.match(/<(line|polyline)[^>]*>/g) ?? []) assert.match(el, /vector-effect="non-scaling-stroke"/);
  }
  assert.match(CSS, /#scope svg\{position:absolute;left:50%;top:50%;width:86vmin;height:86vmin;transform:translate\(-50%,-50%\)\}/);
  const ids = (svg: string): string[] => [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  const all = [...ids(reflex), ...ids(lensSvg('sniper'))];
  assert.equal(new Set(all).size, all.length);
  assert.equal(opticColor(SPECS[0]), 0xff2a1a);
});

test('an aimed, still shot leaves exactly along the middle of the screen with every optic', () => {
  for (const s of SPECS.filter((q) => q.view.optic !== 'none' && q.view.optic !== 'irons')) {
    const p = new LocalPlayer();
    p.place(28, 0, 9, 0.3, 1);
    p.alive = true;
    p.loadout = [s.id];
    p.weapon = s.id;
    const rnd = mulberry32(s.id + 1);
    for (let i = 0; i < 1 / SIM_DT; i++) p.step(world, { ...IDLE_INPUT, aim: true }, i * SIM_DT * 1000, SIM_DT, rnd, 0);
    const yaw = p.viewYaw();
    const pitch = p.viewPitch();
    const res = p.step(world, { ...IDLE_INPUT, aim: true, fire: true }, 1000 + SIM_DT * 1000, SIM_DT, rnd, 0);
    assert.equal(res.shots.length, 1, WEAPONS[s.id].name);
    assert.ok(Math.abs(res.shots[0].yaw / SHOT_ANGLE - yaw) < 2 / SHOT_ANGLE, `${WEAPONS[s.id].name} yaw`);
    assert.ok(Math.abs(res.shots[0].pitch / SHOT_ANGLE - pitch) < 2 / SHOT_ANGLE, `${WEAPONS[s.id].name} pitch`);
  }
});
