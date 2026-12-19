import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLADE, eyeHeight, LMG, MELEE, PISTOL, SHOT_ANGLE, SMG } from '../src/combat.ts';
import { BOTS_OFF, MAX_DMG, MAX_HP, MAX_SPEED, MOVE_STEPS, SIM_DT } from '../src/consts.ts';
import { HitFeel } from '../src/hitfeel.ts';
import { eventToWire, Host, type HostEnt } from '../src/host.ts';
import { chooseKit, kitLoadout } from '../src/loadout.ts';
import { instanceOf, worldOf } from '../src/maps.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { frameToWire, packFoe, parseFrame } from '../src/survival/pack.ts';
import { svOf } from '../src/survival/game.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { parseCmd, parseWorld, PROTO, sameVersion, type ShotClaim } from '../src/wire.ts';
import { buildWorld, type World } from '../src/world.ts';
import { FakeRoom } from './room.ts';

const DT = SIM_DT / MOVE_STEPS;
const idle: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1 } as PlayerInput;

function duo(): { h: Host; a: HostEnt; b: HostEnt } {
  const h = new Host(worldOf(0), { rnd: mulberry32(7), bots: BOTS_OFF });
  h.stress = false;
  for (const n of ['a', 'b']) {
    h.addHuman(n, n);
    h.handleState(n, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(n)!.rc, sh: [] });
  }
  const [a, b] = ['a', 'b'].map((n) => h.byPeer(n)!);
  Object.assign(a.body, { x: 28, y: 0, z: 9 });
  Object.assign(b.body, { x: 28, y: 0, z: 7.6 });
  for (const e of [a, b]) e.protectUntil = 0;
  return { h, a, b };
}

const blow = (a: HostEnt, n: number, w: number, pitch = -0.1): ShotClaim => ({
  n, w, o: [Math.round(a.body.x * 100), Math.round((a.body.y + eyeHeight(false)) * 100), Math.round(a.body.z * 100)], yaw: 0, pitch: Math.round(pitch * SHOT_ANGLE), seed: 1, at: 0x7fffffff,
});

test('striking over and over is not a way to run faster', () => {
  const flat: World = { ...buildWorld(), boxes: [], ramps: [], spawns: [], pickups: [], query: () => [], queryRay: () => [] };
  const far = (melee: boolean): { gone: number; top: number } => {
    const p = new LocalPlayer();
    p.place(0, 0, 0, 0, 1);
    p.alive = true;
    let top = 0;
    for (let i = 0; i < 8 / DT; i++) {
      p.step(flat, { ...idle, fwd: 1, sprint: true, melee: melee && i % Math.round(0.71 / DT) === 0 }, i * DT * 1000, DT, () => 0.5, 0);
      top = Math.max(top, Math.hypot(p.body.vx, p.body.vz));
    }
    return { gone: Math.hypot(p.body.x, p.body.z), top };
  };
  const run = far(false);
  const mash = far(true);
  assert.ok(mash.top < MAX_SPEED, `reached ${mash.top.toFixed(1)} m/s`);
  assert.ok(mash.gone < run.gone * 1.2, `covered ${mash.gone.toFixed(0)} m against ${run.gone.toFixed(0)} m`);
});

test('the host does not let the slack of each message add up to speed', () => {
  const w = worldOf(0);
  const h = new Host({ ...w, half: 200, boxes: [], query: () => [], queryRay: () => [] }, { rnd: mulberry32(7), bots: BOTS_OFF });
  h.addHuman('a', 'a');
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer('a')!.rc, sh: [] });
  const a = h.byPeer('a')!;
  Object.assign(a.body, { x: -28, y: 0, z: -28 });
  const from = a.body.x;
  for (let i = 0; i < 20; i++) {
    for (let k = 0; k < 3; k++) h.step(SIM_DT);
    h.handleState('a', { n: i, p: [Math.round((a.body.x + 1.8) * 100), 0, -2800, 0, 0], f: 4, w: 0, rc: a.rc, sh: [] });
  }
  assert.ok(a.body.x - from < MAX_SPEED * 2.3, `${(a.body.x - from).toFixed(1)} m in a second`);
});

test('a blade blow and a quick strike in one message are one blow', () => {
  const { h, a, b } = duo();
  b.yaw = Math.PI;
  h.handleCmd('a', { c: 'kit', p: SMG, s: BLADE });
  h.handleState('a', { n: 5, p: [2800, 0, 900, 0, 0], f: 4, w: BLADE, rc: a.rc, sh: [blow(a, 1, BLADE), blow(a, 2, MELEE)] });
  assert.ok(b.hp > 0 && b.hp < MAX_HP, `left with ${b.hp}`);
});

test('what a page holds beats what the host thought, so nobody fires blanks after a round or a host change', () => {
  const { h, a } = duo();
  h.handleCmd('a', { c: 'kit', p: LMG, s: PISTOL });
  assert.deepEqual(kitLoadout(h, a), [LMG, PISTOL]);
  h.handleCmd('a', { c: 'kit', p: LMG, s: PISTOL, h: [0, 1] });
  assert.deepEqual(kitLoadout(h, a), [0, 1]);
  chooseKit(h, a, LMG, PISTOL, [2, 7]);
  assert.deepEqual(kitLoadout(h, a), [0, 1], 'only a real pair counts');
  assert.deepEqual(parseCmd({ t: 'c', c: 'kit', p: 0, s: 1, h: [4, 3] }), { c: 'kit', p: 0, s: 1, h: [4, 3] });
  assert.equal(parseCmd({ t: 'c', c: 'kit', p: 0, s: 1, h: [4] }), null);
});

test('a new round hands the living the weapons they picked, and the host agrees', () => {
  const r = new FakeRoom();
  const ms = ['Ada', 'Bea'].map((n) => r.join(n, false));
  for (const m of ms) m.session.playing = true;
  r.run(3);
  const host = ms[0].session.host!;
  host.endRound();
  r.run(1);
  ms[1].session.setKit([SMG, PISTOL]);
  r.run(16);
  const ent = host.byPeer(ms[1].id)!;
  assert.deepEqual(ms[1].session.me.loadout, [SMG, PISTOL]);
  assert.deepEqual(kitLoadout(host, ent), [SMG, PISTOL]);
  // Picked mid-life, then the host leaves: the old pair stays in hand on both sides.
  ms[1].session.setKit([LMG, BLADE]);
  r.run(0.5);
  const c = r.join('Cy', false);
  r.run(1);
  r.leave(ms[0]);
  r.run(4);
  const next = [ms[1], c].find((m) => m.session.isHost)!.session.host!;
  assert.deepEqual(kitLoadout(next, next.byPeer(ms[1].id)!), ms[1].session.me.loadout);
});

test('a huge hit still fits on the wire, and a shot sentry is told apart from its owner', () => {
  const { h, a, b } = duo();
  h.streaks.hurtSentry({ owner: b.slot, hp: 1e6 } as never, 9999, a);
  const w = parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
  const hit = w.ev.find((e) => e.k === 'hit');
  assert.ok(hit?.k === 'hit' && hit.dmg === MAX_DMG && hit.post === true);
  assert.equal(eventToWire({ k: 'hit', shooter: 1, victim: 2, dmg: 5, head: true, kill: true })[4], 3);
  let flinched = 0;
  let burst = 0;
  const feel = new HitFeel({ figure: () => undefined, marker: () => {}, cue: () => {}, burst: () => burst++, flinch: () => flinched++, chest: () => [0, 0, 0], now: () => 0 });
  feel.confirmed(false, false, { victim: 1, foe: false, armored: false, post: true });
  assert.deepEqual([flinched, burst], [0, 0]);
});

test('one swing is one blow to a foe of the night', () => {
  const h = new Host(instanceOf(3), { rnd: mulberry32(4), bots: BOTS_OFF });
  h.addHuman('a', 'a');
  h.setMode(2);
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer('a')!.rc, sh: [] });
  h.step(SIM_DT);
  const a = h.byPeer('a')!;
  const sv = svOf(h);
  const f = sv.spawnFoe(0, 0, [a.body.x, a.body.z - 1.2])!;
  f.body.y = a.body.y;
  f.hp = f.max = 10000;
  const o = [a.body.x, a.body.y + eyeHeight(false), a.body.z];
  for (let i = 0; i < 5; i++) sv.fire.pellet(a, o, [0, -0.25, -0.97], 3, h.t, MELEE);
  sv.fire.shotEnd(a);
  assert.ok(f.hp < 10000 && f.hp > 10000 - 130, `took ${10000 - f.hp}`);
});

test('a foe of a kind that does not exist is refused', () => {
  const h = new Host(instanceOf(3), { rnd: mulberry32(4), bots: BOTS_OFF });
  h.addHuman('a', 'a');
  h.setMode(2);
  const wire = frameToWire(svOf(h).frame()) as { f: unknown[] };
  const foe = (kind: number): unknown => packFoe({ id: 1, kind, state: 0, x: 0, y: 0, z: 0, yaw: 0, hp: 5, ph: 0 });
  assert.equal(parseFrame({ ...wire, f: [foe(1)] }).foes.length, 1);
  assert.throws(() => parseFrame({ ...wire, f: [foe(9)] }));
});

test('a press in a frame too short to move in still counts', () => {
  const r = new FakeRoom();
  const m = r.join('Ada', false);
  m.session.host?.setBots(0);
  m.session.playing = true;
  r.run(2);
  let swung = 0;
  const me = m.session.me;
  for (let k = 0; k < 20; k++) {
    for (let i = 0; i < 360; i++) m.session.update(1 / 360, { ...idle, melee: i === 0 });
    if (me.melee.busy || me.lastFireMs > 0) swung++;
    me.lastFireMs = -1;
  }
  assert.equal(swung, 20);
});

test('a room of two versions is noticed', () => {
  const { h } = duo();
  const roster = JSON.parse(h.buildRoster());
  assert.equal(roster.pv, PROTO);
  assert.ok(sameVersion(roster));
  assert.equal(sameVersion({ t: 'r' }), false);
});
