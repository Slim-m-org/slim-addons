import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SHOT_ANGLE, WEAPONS } from '../src/combat.ts';
import { SIM_DT } from '../src/consts.ts';
import { IDLE_INPUT, LocalPlayer } from '../src/player.ts';
import { lensSvg, opticColor, reflexAlpha, reflexSvg, reticleMarks } from '../src/ui/reticle.ts';
import { CSS } from '../src/ui/styles.ts';
import { SPECS } from '../src/weapons/specs.ts';
import type { Optic } from '../src/weapons/spec.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { world } from './room.ts';
import { Quaternion } from 'three';
import { ViewModel } from '../src/render/viewmodel.ts';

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

test('the reflex mark shows only once the sight itself is on the middle of the screen', () => {
  const vm = new ViewModel();
  const state = { speed: 0, onGround: true, weapon: 0, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, aim: 0, sliding: false, climbing: false, walked: 0, sunlit: 1, motion: 1 };
  const shown = (s: Partial<Parameters<ViewModel['update']>[1]>, frames = 60): number => {
    for (let i = 0; i < frames; i++) vm.update(1 / 60, { ...state, ...s }, new Quaternion());
    return reflexAlpha(vm.sightOff);
  };
  for (const weapon of [0, 4, 11, 14, 17]) {
    assert.equal(shown({ weapon, aim: 0 }), 0, 'from the hip');
    assert.equal(shown({ weapon, aim: 0.7 }), 0, 'on the way up');
    assert.equal(shown({ weapon, aim: 1 }), 1, 'aimed');
    assert.equal(shown({ weapon, aim: 1, speed: 3.4, walked: 1.2 }), 1, 'aimed and walking');
    assert.equal(shown({ weapon, aim: 1, nade: { phase: 'cook', t: 0.5, cook: 500 } }), 0, 'with a grenade in hand and the gun away');
    assert.ok(shown({ weapon, aim: 1 }, 3) < 1, 'and not before the gun is back up');
  }
});

test('the scope says its zoom beside the lens cross, clear of the ammo count in the corner of a small screen', () => {
  const [, x, y] = /#scope span\{[^}]*left:calc\(50% \+ (\d+)vmin\);top:calc\(50% \+ (\d+)vmin\)/.exec(CSS)!.map(Number);
  const [w, h] = [420, 300];
  const vmin = Math.min(w, h) / 100;
  assert.ok(h / 2 + y * vmin + 18 < h - 20 - 80, 'above the ammo card');
  assert.ok(Math.hypot(x + 8, y) < 42, 'inside the lens');
  assert.ok(w / 2 + x * vmin + 26 < w);
});
