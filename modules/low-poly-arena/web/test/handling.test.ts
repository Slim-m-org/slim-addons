import test from 'node:test';
import assert from 'node:assert/strict';
import { ANVIL, HUSH, breathSteady, breathSway, cadence, kickScale, looseness, LMG, MARKSMAN, PISTOL, SMG, SNIPER, SPINDLE, TRIAD, WEAPONS } from '../src/combat.ts';
import { SIM_DT } from '../src/consts.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { WEAPON_LINES } from '../src/ui/start.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { ttk } from './balancetable.ts';
import { world } from './room.ts';

const PRIMARIES = [0, SMG, TRIAD, MARKSMAN, SPINDLE, LMG];
const draw = (i: number): number => WEAPONS[i].draw ?? 0.35;
const aimSecs = (i: number): number => WEAPONS[i].aimSecs ?? 0.16;
const pace = (i: number): number => WEAPONS[i].pace ?? 1;

test('the SMG is the fastest on foot, to aim and to reload of the main guns', () => {
  for (const i of PRIMARIES.filter((p) => p !== SMG)) {
    assert.ok(pace(SMG) > pace(i), `pace vs ${WEAPONS[i].name}`);
    assert.ok(aimSecs(SMG) < aimSecs(i), `aim vs ${WEAPONS[i].name}`);
    assert.ok(WEAPONS[SMG].reload < WEAPONS[i].reload, `reload vs ${WEAPONS[i].name}`);
  }
});

test('the LMG steadies while the trigger is held and is the slowest to draw and move', () => {
  const w = WEAPONS[LMG];
  assert.ok(kickScale(w, 18, 0.1) <= kickScale(w, 0, 0.1) * 0.5);
  assert.equal(kickScale(w, 400, 0.1), kickScale(w, 18, 0.1), 'it stops improving');
  for (const i of PRIMARIES.filter((p) => p !== LMG)) {
    assert.ok(draw(LMG) > draw(i) && pace(LMG) < pace(i), WEAPONS[i].name);
  }
  assert.equal(kickScale(WEAPONS[0], 18, 0.1), 1, 'the rifle does not');
});

test('the rifle is the most accurate main gun on the move and from the hip', () => {
  const sloppy = (i: number): number => WEAPONS[i].moveDeg + WEAPONS[i].hipDeg;
  for (const i of PRIMARIES.filter((p) => p !== 0 && !WEAPONS[p].spool)) assert.ok(sloppy(0) < sloppy(i), WEAPONS[i].name);
});

test('the marksman rewards a measured pace and punishes mashing', () => {
  const w = WEAPONS[MARKSMAN];
  assert.ok(kickScale(w, 0, w.calm! + 0.1) * 2.9 < kickScale(w, 0, w.interval));
  assert.equal(kickScale(WEAPONS[0], 0, 5), kickScale(WEAPONS[0], 0, 0.1));
});

test('the pistol is the quickest weapon to draw', () => {
  for (let i = 0; i < WEAPONS.length; i++) if (i !== PISTOL && !WEAPONS[i].melee && WEAPONS[i].mag > 1 || i === SNIPER) assert.ok(draw(PISTOL) < draw(i), WEAPONS[i].name);
});

test('the longbow drifts until the breath is held, holds for a few seconds, then drifts again', () => {
  const w = WEAPONS[SNIPER];
  assert.equal(breathSteady(0), 0);
  assert.equal(breathSteady(1), 1);
  assert.ok(breathSteady(6) < 0.2);
  const [yaw, pitch] = breathSway(w, 1, 0, 1.3);
  assert.ok(Math.hypot(yaw, pitch) > 0.005, 'an unsteady scope wanders');
  assert.equal(Math.abs(breathSway(w, 1, 1, 1.3)[0]), 0, 'a held breath is still');
  assert.equal(Math.abs(breathSway(w, 0, 0, 1.3)[0]), 0, 'drift only matters through the scope');
  assert.equal(Math.abs(breathSway(WEAPONS[0], 1, 0, 1.3)[0]), 0, 'other guns do not drift');
});

test('a player aiming the longbow steadies after a moment and loses it on letting go', () => {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0, 1);
  p.alive = true;
  p.loadout = [SNIPER];
  p.weapon = SNIPER;
  const rnd = mulberry32(2);
  const idle: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
  const run = (aim: boolean, secs: number, from: number): void => {
    for (let i = 0; i < secs / SIM_DT; i++) p.step(world, { ...idle, aim }, from + i * SIM_DT * 1000, SIM_DT, rnd, 0);
  };
  run(true, 0.3, 0);
  assert.ok(p.steadiness() < 0.8, `${p.steadiness()}`);
  run(true, 1, 300);
  assert.equal(p.steadiness(), 1);
  run(false, 0.2, 1300);
  assert.equal(p.steadiness(), 0);
});

test('every main gun has its job in one line on the start screen', () => {
  for (const i of [...PRIMARIES, PISTOL, ANVIL, HUSH, 1]) assert.ok((WEAPON_LINES[i] ?? '').length > 10, WEAPONS[i].name);
  assert.equal(new Set(Object.values(WEAPON_LINES)).size, Object.keys(WEAPON_LINES).length);
});

test('the crossbow kills in under a second and a half with two body hits', () => {
  assert.ok(ttk(13, 10, 'body') < 1.5, `${ttk(13, 10, 'body')}`);
});

// Ammo: what a magazine and a full load give, in seconds of fire and in kills at 70% of shots landing.
const kills = (i: number, rounds: number): number => rounds * Math.min(1, (WEAPONS[i].damage * WEAPONS[i].pellets) / 100) * 0.7;
const GUNS = [0, 1, SNIPER, PISTOL, SMG, MARKSMAN, LMG, TRIAD, ANVIL, HUSH, SPINDLE];

test('every gun is inside the same band of seconds of fire and kills per full load', (t) => {
  // Deliberate exceptions: big magazines for the LMG and chaingun, shells for the pump, one round for the crossbow.
  const bigMag = [LMG, SPINDLE];
  const shells = [1, HUSH];
  for (const i of GUNS) {
    const w = WEAPONS[i];
    const secs = w.mag * cadence(w);
    const load = kills(i, w.mag + w.reserve);
    t.diagnostic(`${w.name.padEnd(15)} ${secs.toFixed(1)} s a magazine  ${((w.mag + w.reserve) * cadence(w)).toFixed(1)} s a load  ${kills(i, w.mag).toFixed(1)} kills a magazine  ${load.toFixed(1)} a load`);
    if (!bigMag.includes(i) && !shells.includes(i)) assert.ok(secs >= 2.4 && secs <= 7, `${w.name} magazine ${secs}`);
    if (!bigMag.includes(i) && !shells.includes(i)) assert.ok(load >= 12 && load <= 22, `${w.name} load ${load}`);
    if (bigMag.includes(i)) assert.ok(load >= 20 && load <= 45, `${w.name} load ${load}`);
  }
});

test('the SMG is no longer starved against the rifle', () => {
  const rifle = WEAPONS[0];
  const smg = WEAPONS[SMG];
  assert.ok(smg.mag * cadence(smg) >= 0.85 * rifle.mag * cadence(rifle), 'seconds of fire per magazine');
  assert.ok(kills(SMG, smg.mag + smg.reserve) >= 0.9 * kills(0, rifle.mag + rifle.reserve), 'damage per full load');
});
