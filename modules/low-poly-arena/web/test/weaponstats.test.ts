import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { damageAt, empties, looseness, partMul, pelletDirs, ANVIL, MARKSMAN, PISTOL, reloadFor, reloadSeconds, RIFLE, SHOT_ANGLE, SMG, SNIPER, SPINDLE, LMG, TRIAD, WEAPONS } from '../src/combat.ts';
import { rayEntity, UPRIGHT } from '../src/hitbox.ts';
import { IDLE_INPUT, LocalPlayer, type PlayerInput } from '../src/player.ts';
import { patternLength, patternPath, patternPause, patternStep, recoilStep } from '../src/weapons/recoil.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { FakeRoom } from './room.ts';
import { world } from './room.ts';

const GUNS = WEAPONS.map((_, i) => i).filter((i) => !WEAPONS[i].melee && WEAPONS[i].name !== 'Sentry Gun');

test('every gun states its whole handling: falloff, body parts, empty reload, pattern, recovery, pace, aim and draw', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    assert.ok(w.fall || w.drop || w.damage >= 85, `${w.name} has a falloff, or kills too hard to need one`);
    for (const k of ['limbMul', 'pattern', 'recover', 'pace', 'aimSecs', 'draw'] as const) assert.ok(Number.isFinite(w[k]), `${w.name} ${k}`);
    assert.ok(w.limbMul! <= 1 && w.limbMul! >= 0.7, `${w.name} limbs`);
    assert.ok(w.headMul >= 1.4, `${w.name} head`);
  }
});

test('a bullet keeps full damage to its first distance, eases down, and holds its floor', () => {
  for (const i of GUNS.filter((g) => WEAPONS[g].drop)) {
    const w = WEAPONS[i];
    const [full, far, floor] = w.drop!;
    assert.equal(damageAt(w, 0), w.damage);
    assert.equal(damageAt(w, full), w.damage);
    assert.ok(Math.abs(damageAt(w, far) - w.damage * floor) < 1e-9, w.name);
    assert.ok(Math.abs(damageAt(w, far * 3) - w.damage * floor) < 1e-9, w.name);
    for (let d = 0; d < far * 1.2; d += 1) assert.ok(damageAt(w, d + 1) <= damageAt(w, d) + 1e-9, `${w.name} at ${d} m`);
  }
});

test('a head is worth more than a body, and an arm or leg less', () => {
  for (const i of GUNS) assert.ok(partMul(WEAPONS[i], 'head') > partMul(WEAPONS[i], 'body') && partMul(WEAPONS[i], 'limb') <= partMul(WEAPONS[i], 'body'), WEAPONS[i].name);
});

test('the hit box tells a leg from the chest and the head', () => {
  const pose = { ...UPRIGHT, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speed: 0, phase: 0 };
  const at = (y: number): ReturnType<typeof rayEntity> => rayEntity(0.1, y, 5, 0, 0, -1, pose);
  assert.ok(at(0.4)?.limb && !at(0.4)?.head, 'shin');
  assert.ok(at(1.2) && !at(1.2)!.limb && !at(1.2)!.head, 'chest');
  const head = [1.5, 1.55, 1.6, 1.65].map(at).find((h) => h?.head);
  assert.ok(head && !head.limb, 'head');
});

test('an empty magazine takes longer to reload than a part-full one, and the host only ever waits for the shorter', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    assert.equal(reloadFor(w, Math.max(1, w.mag - 1)), reloadSeconds(w, Math.max(1, w.mag - 1)));
    if (empties(w, 0)) assert.ok(reloadFor(w, 0) > reloadSeconds(w, 0) && reloadFor(w, 0) <= reloadSeconds(w, 0) * 1.4, w.name);
    else assert.equal(reloadFor(w, 0), reloadSeconds(w, 0));
  }
  assert.ok(empties(WEAPONS[RIFLE], 0) && empties(WEAPONS[LMG], 0) && !empties(WEAPONS[1], 0), 'magazine guns work the action, a tube does not');
});

test('spread: aimed is tighter than the hip, moving is looser, crouched is tighter', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    assert.ok(looseness(w, 1, 0, true) <= looseness(w, 0, 0, true), `${w.name} aimed`);
    assert.ok(looseness(w, 0, 5, true) > looseness(w, 0, 0, true) || w.moveDeg === 0, `${w.name} moving`);
    assert.ok(looseness(w, 0, 5, true, true) < looseness(w, 0, 5, true), `${w.name} crouched`);
    assert.equal(looseness(w, 0, 5, false, true), looseness(w, 0, 5, false), `${w.name} crouching in the air is not crouching`);
  }
});

test('a held trigger follows the same pattern every time for its first shots, then scatters in a cone', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    const n = patternLength(w);
    const a = mulberry32(1);
    const b = mulberry32(99);
    for (let k = 0; k < n; k++) assert.deepEqual(recoilStep(w, k, a), recoilStep(w, k, b), `${w.name} shot ${k}`);
    if (w.sway === 0) continue;
    const late = Array.from({ length: 40 }, (_, k) => recoilStep(w, n + k, a));
    const [lastUp] = patternStep(w, n - 1);
    assert.ok(new Set(late.map((s) => s[1].toFixed(6))).size > 30, `${w.name} scatters after the pattern`);
    for (const [up, side] of late) {
      assert.ok(up >= lastUp * 0.64 && up <= lastUp * 1.36, `${w.name} climbs inside the cone`);
      assert.ok(Math.abs(side) <= w.sway * 1.6 + 1e-9, `${w.name} wanders inside the cone`);
    }
  }
  const paths = [RIFLE, SMG, LMG].map((i) => patternPath(WEAPONS[i]).map((p) => p[1].toFixed(3)).join());
  assert.equal(new Set(paths).size, 3, 'each automatic has its own sideways pattern');
});

function claims(seed: number, n: number): Array<{ yaw: number; pitch: number }> {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0, 1);
  p.alive = true;
  p.loadout = [RIFLE];
  p.weapon = RIFLE;
  const rnd = mulberry32(seed);
  const input: PlayerInput = { ...IDLE_INPUT, weapon: -1, aim: true };
  for (let i = 0; i < 0.6 / SIM_DT; i++) p.step(world, input, i * SIM_DT * 1000, SIM_DT, rnd, 0);
  const out: Array<{ yaw: number; pitch: number }> = [];
  for (let i = 0; out.length < n && i < 400; i++) {
    const res = p.step(world, { ...input, fire: true }, 600 + i * SIM_DT * 1000, SIM_DT, rnd, 0);
    for (const s of res.shots) out.push({ yaw: s.yaw, pitch: s.pitch });
  }
  return out;
}

test('an aimed, still shooter sends the same pattern of shots whatever the dice, and only the cone after it differs', () => {
  const n = patternLength(WEAPONS[RIFLE]);
  const a = claims(1, n + 8);
  const b = claims(12345, n + 8);
  for (let k = 0; k < n; k++) assert.ok(a[k].yaw === b[k].yaw && a[k].pitch === b[k].pitch, `shot ${k}`);
  assert.ok(a.slice(n + 1).some((s, k) => s.yaw !== b[n + 1 + k].yaw), 'the cone is random');
  assert.ok(a[n - 1].pitch > a[0].pitch, 'the pattern climbs');
});

test('the host resolves every shot along the angles and seed the shooter drew its tracer with', () => {
  const r = new FakeRoom();
  const host = r.join('Ada', false);
  const guest = r.join('Bea', false);
  for (const m of [host, guest]) m.session.playing = true;
  r.run(1);
  const h = host.session.host!;
  h.setBots(BOTS_OFF);
  guest.session.setKit([SMG, 3]);
  guest.manual = { ...IDLE_INPUT, weapon: SMG };
  r.run(3);
  const sent: Array<[number, number, number]> = [];
  const me = guest.session.me;
  const step = me.step.bind(me);
  me.step = (...a) => {
    const res = step(...a);
    for (const s of res.shots) sent.push([s.yaw, s.pitch, s.seed]);
    return res;
  };
  const inner = h as unknown as { resolveShot: (...a: unknown[]) => void };
  const resolve = inner.resolveShot.bind(h);
  const seen: Array<[number, number, number]> = [];
  inner.resolveShot = (shooter, o, yaw, pitch, seed, ...rest) => {
    seen.push([Math.round((yaw as number) * SHOT_ANGLE), Math.round((pitch as number) * SHOT_ANGLE), seed as number]);
    resolve(shooter, o, yaw, pitch, seed, ...rest);
  };
  guest.manual = { ...IDLE_INPUT, weapon: SMG, fire: true, aim: true };
  r.run(2);
  guest.manual = { ...IDLE_INPUT, weapon: SMG };
  r.run(0.5);
  assert.ok(sent.length >= 12, `${sent.length} shots`);
  assert.equal(seen.length, sent.length);
  for (let k = 0; k < sent.length; k++) {
    assert.ok(seen[k][0] === sent[k][0] && seen[k][1] === sent[k][1] && seen[k][2] === sent[k][2], `shot ${k}`);
    const mine = pelletDirs(sent[k][0] / SHOT_ANGLE, sent[k][1] / SHOT_ANGLE, sent[k][2], WEAPONS[SMG])[0];
    const its = pelletDirs(seen[k][0] / SHOT_ANGLE, seen[k][1] / SHOT_ANGLE, seen[k][2], WEAPONS[SMG])[0];
    assert.ok(mine.every((v, j) => v === its[j]), `tracer ${k}`);
  }
});

interface Fired { t: number; w: number; up: number; side: number; yaw: number; pitch: number }

// A real player at the controls: what each shot kicked the view by, in degrees, read off the player itself.
function gunner(w: number, o: { seed?: number; aim?: boolean; crouch?: boolean; kit?: number[] } = {}): { p: LocalPlayer; fired: Fired[]; run(input: Partial<PlayerInput>, secs: number): Fired[]; now(): number } {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0, 1);
  p.alive = true;
  p.loadout = o.kit ?? [w];
  p.weapon = w;
  const rnd = mulberry32(o.seed ?? 5);
  const inner = p as unknown as { kickP: number; kickY: number; aim: number };
  const fired: Fired[] = [];
  let i = 0;
  const run = (input: Partial<PlayerInput>, secs: number): Fired[] => {
    const from = fired.length;
    for (const end = i + Math.round(secs / SIM_DT); i < end; i++) {
      const keep = Math.exp(-60 * SIM_DT);
      const was = [inner.kickP * keep, inner.kickY * keep];
      const res = p.step(world, { ...IDLE_INPUT, aim: o.aim ?? true, crouch: o.crouch ?? false, ...input }, i * SIM_DT * 1000, SIM_DT, rnd, 0);
      const k = (180 / Math.PI) / ((1 - 0.3 * inner.aim) * (o.crouch ? 0.8 : 1));
      for (const s of res.shots) fired.push({ t: i * SIM_DT, w: s.w, up: (inner.kickP - was[0]) * k, side: (inner.kickY - was[1]) * k, yaw: s.yaw, pitch: s.pitch });
    }
    return fired.slice(from);
  };
  run({}, 1);
  return { p, fired, run, now: () => i * SIM_DT };
}

// The step of the pattern a shot kicked by, told by its slope, which no handling scale can change; -1 when it is none of them.
const stepOf = (f: Fired): number => {
  const w = WEAPONS[f.w];
  return Array.from({ length: patternLength(w) }, (_, k) => k).find((k) => { const [up, side] = patternStep(w, k); return Math.abs(f.side / f.up - side / up) < 1e-6; }) ?? -1;
};

test('quick taps of a semi-automatic climb its pattern shot by shot, and a pause starts it over', () => {
  for (const i of [PISTOL, MARKSMAN, ANVIL, TRIAD]) {
    const w = WEAPONS[i];
    const g = gunner(i);
    const each = w.burst ?? 1;
    const tap = (): Fired[] => [...g.run({ fire: true }, 0.03), ...g.run({}, w.interval + (each - 1) * (w.burstGap ?? 0))];
    const n = patternLength(w);
    const shots = Array.from({ length: n / each }, tap).flat();
    assert.deepEqual(shots.map(stepOf), Array.from({ length: n }, (_, k) => k), w.name);
    assert.equal(stepOf(tap()[0]), -1, `${w.name} scatters once the pattern is spent`);
    g.run({}, patternPause(w) + 0.05);
    assert.equal(stepOf(tap()[0]), 0, `${w.name} starts over after a pause`);
  }
});

test('a reload under a held trigger starts the pattern over, and a chaingun has to spin up again', () => {
  const rifle = gunner(RIFLE);
  rifle.run({ fire: true }, WEAPONS[RIFLE].mag * WEAPONS[RIFLE].interval + reloadFor(WEAPONS[RIFLE], 0) + 1);
  assert.ok(rifle.fired.length > WEAPONS[RIFLE].mag + 3);
  assert.deepEqual(rifle.fired.slice(WEAPONS[RIFLE].mag, WEAPONS[RIFLE].mag + 3).map(stepOf), [0, 1, 2]);
  const spin = gunner(SPINDLE);
  const w = WEAPONS[SPINDLE];
  spin.run({ fire: true }, 7 + w.reload + 1);
  const after = spin.fired.slice(w.mag);
  assert.ok(after.length > 3 && after[1].t - after[0].t > w.interval * 2, 'the barrels start slow after the reload');
});

test('a weapon change under a held trigger starts the pattern over', () => {
  const g = gunner(RIFLE, { kit: [RIFLE, SMG] });
  g.run({ fire: true }, 0.6);
  const smg = g.run({ fire: true, weapon: SMG }, 0.8);
  assert.deepEqual(smg.slice(0, 3).map(stepOf), [0, 1, 2]);
  assert.ok(smg.every((f) => f.w === SMG));
});

test('the same dice throw a crouched shot closer to the aim than a standing one', () => {
  const off = (crouch: boolean): number => {
    const g = gunner(SNIPER, { aim: false, crouch });
    const yaw = g.p.viewYaw() * SHOT_ANGLE;
    const pitch = g.p.viewPitch() * SHOT_ANGLE;
    const [s] = g.run({ fire: true }, 0.03);
    return Math.hypot(s.yaw - yaw, s.pitch - pitch);
  };
  assert.ok(off(false) > 100, 'the hip shot does stray');
  assert.ok(Math.abs(off(true) / off(false) - 0.7) < 0.01, `${off(true)} of ${off(false)}`);
});

test('the host counts a leg hit for less than a chest hit', () => {
  const r = new FakeRoom();
  const [ada, bea] = [r.join('Ada', false), r.join('Bea', false)];
  for (const m of [ada, bea]) m.session.playing = true;
  r.run(1);
  const h = ada.session.host!;
  h.setBots(BOTS_OFF);
  r.run(1);
  const [a, b] = [h.byPeer(ada.id)!, h.byPeer(bea.id)!];
  const inner = h as unknown as { resolveShot(shooter: unknown, o: number[], yaw: number, pitch: number, seed: number, wi: number, at: number): void };
  const lost = (y: number): number => {
    Object.assign(b.body, { x: 28, y: 0, z: 19, crouch: false, vx: 0, vz: 0 });
    Object.assign(b, { hp: 100, alive: true, protectUntil: 0 });
    inner.resolveShot(a, [28.1, y, 25], 0, 0, 1, SNIPER, h.t);
    return 100 - b.hp;
  };
  Object.assign(a.body, { x: 28, y: 0, z: 25 });
  assert.equal(lost(0.4), Math.round(WEAPONS[SNIPER].damage * WEAPONS[SNIPER].limbMul!), 'a shin');
  assert.equal(lost(1.2), 100, 'a chest');
});

test('a bot with an empty rifle takes the longer reload too', () => {
  const r = new FakeRoom();
  const ada = r.join('Ada', false);
  ada.session.playing = true;
  r.run(1);
  const h = ada.session.host!;
  const bot = [...h.ents.values()].find((e) => e.kind === 1)!;
  bot.brain!.think = (() => ({ input: { ...IDLE_INPUT, yaw: 0 }, pitch: 0, fire: false, reload: true, weapon: RIFLE, lob: null })) as never;
  bot.brain!.move = () => {};
  const secs = (have: number): number => {
    Object.assign(bot, { alive: true, weapon: RIFLE });
    bot.mag[RIFLE] = have;
    bot.reloadUntil[RIFLE] = 0;
    h.step(SIM_DT);
    return (bot.reloadUntil[RIFLE] - h.t) / 1000;
  };
  assert.ok(Math.abs(secs(0) - reloadFor(WEAPONS[RIFLE], 0)) < 1e-6);
  assert.ok(Math.abs(secs(9) - reloadSeconds(WEAPONS[RIFLE], 9)) < 1e-6);
});

test('a weapon handed over or armed under a held trigger starts with the barrels slow, like a reload', () => {
  const w = WEAPONS[SPINDLE];
  for (const swap of ['give', 'arm'] as const) {
    const g = gunner(SPINDLE);
    g.run({ fire: true }, 4);
    const from = g.fired.length;
    if (swap === 'give') g.p.give(SPINDLE);
    else g.p.arm([SPINDLE]);
    g.run({ fire: true }, 3);
    const first = g.fired.slice(from, from + 3);
    assert.ok(first.length === 3 && first[1].t - first[0].t > w.interval * 2, `${swap}: the barrels start slow`);
  }
});

test('each gun settles its punch at its own recover rate', () => {
  const left = (gun: number): number => {
    const g = gunner(gun);
    g.run({ fire: true }, SIM_DT);
    g.run({}, 0.6);
    const punch = (): number => Math.abs((g.p as unknown as { punchP: number }).punchP);
    const before = punch();
    g.run({}, 0.2);
    return punch() / before;
  };
  for (const gun of [PISTOL, MARKSMAN, SNIPER]) {
    const want = Math.exp(-(WEAPONS[gun].recover ?? 7) * 0.2);
    assert.ok(Math.abs(left(gun) - want) < 0.03, `${WEAPONS[gun].name}: ${left(gun)} against ${want}`);
  }
});
