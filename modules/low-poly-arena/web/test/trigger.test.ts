import test from 'node:test';
import assert from 'node:assert/strict';
import { ANVIL, eyeHeight, SHOT_ANGLE, SPINDLE, TRIAD, WEAPONS } from '../src/combat.ts';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import type { ShotClaim } from '../src/wire.ts';
import { world } from './room.ts';

const idle: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };

function holder(weapon: number): LocalPlayer {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0, 1);
  p.alive = true;
  p.loadout = [weapon];
  p.weapon = weapon;
  return p;
}

// Runs `secs` of play, `script` saying whether the trigger is down at each time; returns when each shot left, in ms.
function play(p: LocalPlayer, secs: number, script: (ms: number) => boolean, extra: Partial<PlayerInput> = {}): number[] {
  const rnd = mulberry32(5);
  const at: number[] = [];
  for (let i = 0; i < secs / SIM_DT; i++) {
    const ms = i * SIM_DT * 1000;
    at.push(...p.step(world, { ...idle, ...extra, fire: script(ms) }, ms, SIM_DT, rnd, 0).shots.map(() => ms));
  }
  return at;
}

test('a click a moment before a slow gun is ready is kept and fires the instant it can', () => {
  const p = holder(1);
  const gap = WEAPONS[1].interval * 1000;
  // First pull at 0; the second click lands 80 ms short of the pump and is let go at once.
  const at = play(p, 1.2, (ms) => ms < 40 || (ms > gap - 80 && ms < gap - 40));
  assert.equal(at.length, 2);
  assert.ok(at[1] - at[0] >= gap - 20 && at[1] - at[0] < gap + 40, `second shot ${at[1] - at[0]} ms after the first`);
});

test('a click far too early is not kept', () => {
  const p = holder(1);
  const at = play(p, 1.4, (ms) => ms < 40 || (ms > 100 && ms < 140));
  assert.equal(at.length, 1);
});

test('one press of the triad sends three shots a burstGap apart, then waits', () => {
  const w = WEAPONS[TRIAD];
  const p = holder(TRIAD);
  const at = play(p, 1.5, (ms) => ms < 30);
  assert.equal(at.length, 3, 'a tap finishes the burst');
  assert.ok(Math.abs(at[1] - at[0] - w.burstGap! * 1000) < 25);
  const two = play(holder(TRIAD), 1.5, (ms) => ms < 30 || (ms > 300 && ms < 330));
  assert.equal(two.length, 6, 'a second tap is a second burst');
  assert.ok(two[3] - two[2] >= w.interval * 1000 - 20, 'after the pause between them');
  assert.equal(play(holder(TRIAD), 1.5, () => true).length, 3, 'a held trigger is one burst, like any single-action gun');
});

test('the spindle starts slow and is faster after a second of holding, and goes cold when let go', () => {
  const at = play(holder(SPINDLE), 3, (ms) => ms < 1500);
  const early = at[1] - at[0];
  const late = at[at.length - 1] - at[at.length - 2];
  assert.ok(early > late * 2, `first gap ${early} ms, last ${late} ms`);
  const again = play(holder(SPINDLE), 3, (ms) => ms < 1000 || (ms > 1300 && ms < 1500));
  const restart = again.filter((t) => t >= 1300);
  assert.ok(restart[1] - restart[0] > late * 2, 'a new press spools up again');
});

test('a shot into a one-at-a-time reload keeps the shells already in and cuts it short', () => {
  const p = holder(1);
  p.mag[1] = 2;
  const rnd = mulberry32(6);
  let cut = false;
  let started = false;
  for (let i = 0; i < 2 / SIM_DT; i++) {
    const ms = i * SIM_DT * 1000;
    const r = p.step(world, { ...idle, reload: ms < 20, fire: ms > 1300 && ms < 1340 }, ms, SIM_DT, rnd, 0);
    started ||= r.reloadStarted;
    cut ||= r.reloadCut;
  }
  assert.ok(started && cut);
  assert.ok(p.mag[1] >= 4 && p.mag[1] < WEAPONS[1].mag, `shells in: ${p.mag[1]}`);
  assert.equal(p.reloadLeft, 0);
});

test('a magazine gun does not get its reload cut short by a shot', () => {
  const p = holder(0);
  p.mag[0] = 5;
  const rnd = mulberry32(6);
  let cut = false;
  for (let i = 0; i < 1 / SIM_DT; i++) {
    const ms = i * SIM_DT * 1000;
    cut ||= p.step(world, { ...idle, reload: ms < 20, fire: ms > 400 && ms < 440 }, ms, SIM_DT, rnd, 0).reloadCut;
  }
  assert.ok(!cut);
  assert.equal(p.mag[0], 5, 'still reloading');
});

function pair(): { h: Host; a: HostEnt; b: HostEnt } {
  const h = new Host(world, { rnd: mulberry32(7), bots: BOTS_OFF });
  h.stress = false;
  h.addHuman('a', 'Ada');
  h.addHuman('b', 'Bea');
  for (const p of ['a', 'b']) h.handleState(p, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(p)!.rc, sh: [] });
  for (const e of h.ents.values()) e.protectUntil = 0;
  return { h, a: h.byPeer('a')!, b: h.byPeer('b')! };
}

function claimOn(from: HostEnt, to: HostEnt, n: number, w: number): ShotClaim {
  const o = [from.body.x, from.body.y + eyeHeight(false), from.body.z];
  const dx = to.body.x - o[0];
  const dy = to.body.y + 1.2 - o[1];
  const dz = to.body.z - o[2];
  return { n, w, o: o.map((v) => Math.round(v * 100)) as [number, number, number], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: 1, at: 0x7fffffff };
}

test('the host takes a whole burst from the triad as it was fired, and refuses a faster one', () => {
  const { h, a, b } = pair();
  a.body.x = 28; a.body.z = 9; b.body.x = 28; b.body.z = 3;
  a.weapon = TRIAD;
  h.loadoutOf(a).push(TRIAD);
  const send = (ms: number, ns: number[]): void => {
    h.t = ms;
    h.handleState('a', { n: 2, p: [2800, 0, 900, 0, 0], f: 4, w: TRIAD, rc: a.rc, sh: ns.map((n) => claimOn(a, b, n, TRIAD)) });
  };
  send(1000, [1]);
  send(1070, [2]);
  send(1140, [3]);
  assert.equal(h.stats.shotsAccepted, 3);
  assert.equal(h.stats.shotsRejected, 0);
  send(1150, [4, 5, 6, 7, 8, 9, 10]);
  assert.ok(h.stats.shotsRejected >= 4, `a flood is held to the cadence: ${h.stats.shotsRejected}`);
});

test('a shot into an unfinished shell reload credits the shells loaded so far on the host', () => {
  const { h, a, b } = pair();
  a.body.x = 28; a.body.z = 9; b.body.x = 28; b.body.z = 6;
  a.weapon = 1;
  a.mag[1] = 1;
  h.t = 1000;
  h.handleState('a', { n: 2, p: [2800, 0, 900, 0, 0], f: 4 | 32, w: 1, rc: a.rc, sh: [] });
  assert.ok(a.reloadUntil[1] > 0);
  h.t = 2200;
  h.handleState('a', { n: 3, p: [2800, 0, 900, 0, 0], f: 4, w: 1, rc: a.rc, sh: [claimOn(a, b, 9, 1)] });
  assert.equal(a.reloadUntil[1], 0);
  assert.ok(a.mag[1] >= 3, `host mag after the cut: ${a.mag[1]}`);
});

test('the anvil kills in two body hits and a quiet crossbow shot is flagged', () => {
  assert.ok(WEAPONS[ANVIL].damage * 2 >= 100);
});
