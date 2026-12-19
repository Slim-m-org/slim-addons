import test from 'node:test';
import assert from 'node:assert/strict';
import { eyeHeight, SHOT_ANGLE, SPINDLE, TRIAD } from '../src/combat.ts';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import type { ShotClaim } from '../src/wire.ts';
import { world } from './room.ts';

const idle: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
const SCATTER = 1;

function holder(weapon: number): LocalPlayer {
  const p = new LocalPlayer();
  p.place(28, 0, 9, 0, 1);
  p.alive = true;
  p.loadout = [weapon];
  p.weapon = weapon;
  return p;
}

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

test('a shot into a shell reload that began from an empty tube still counts on the host', () => {
  const { h, a, b } = pair();
  a.body.x = 28; a.body.z = 9; b.body.x = 28; b.body.z = 6;
  a.weapon = SCATTER;
  h.loadoutOf(a).push(SCATTER);
  a.mag[SCATTER] = 0;
  h.t = 1000;
  h.handleState('a', { n: 2, p: [2800, 0, 900, 0, 0], f: 4 | 32, w: SCATTER, rc: a.rc, sh: [] });
  h.t = 2400;
  h.handleState('a', { n: 3, p: [2800, 0, 900, 0, 0], f: 4, w: SCATTER, rc: a.rc, sh: [claimOn(a, b, 9, SCATTER)] });
  assert.ok(h.stats.shotsAccepted === 1, `accepted ${h.stats.shotsAccepted}, rejected ${h.stats.shotsRejected}`);
  assert.ok(a.mag[SCATTER] >= 1, `mag ${a.mag[SCATTER]}`);
});

test('the host holds the spindle to its spin-up, so a flood of claims at once is mostly refused', () => {
  const { h, a, b } = pair();
  a.body.x = 28; a.body.z = 9; b.body.x = 28; b.body.z = 3;
  a.weapon = SPINDLE;
  h.loadoutOf(a).push(SPINDLE);
  h.t = 1000;
  h.handleState('a', { n: 2, p: [2800, 0, 900, 0, 0], f: 4, w: SPINDLE, rc: a.rc, sh: Array.from({ length: 30 }, (_, i) => claimOn(a, b, i + 1, SPINDLE)) });
  assert.ok(h.stats.shotsAccepted <= 6, `accepted ${h.stats.shotsAccepted}`);
  assert.ok(h.stats.shotsAccepted >= 1);
});

test('cutting a shell reload short never loads more shells than there are in reserve', () => {
  const p = holder(SCATTER);
  p.mag[SCATTER] = 0;
  p.reserve[SCATTER] = 1;
  const rnd = mulberry32(6);
  let ms = 0;
  const step = (input: PlayerInput): void => {
    p.step(world, input, ms, SIM_DT, rnd, 0);
    ms += SIM_DT * 1000;
  };
  step({ ...idle, reload: true });
  for (let i = 0; i < 1.6 / SIM_DT; i++) step(idle);
  step({ ...idle, fire: true });
  step(idle);
  assert.ok(p.reserve[SCATTER] >= 0, `reserve ${p.reserve[SCATTER]}`);
  assert.ok(p.mag[SCATTER] + p.reserve[SCATTER] <= 1, `${p.mag[SCATTER]} in, ${p.reserve[SCATTER]} spare`);
});

test('the rest of a triad burst does not fire by itself after a melee strike', () => {
  const p = holder(TRIAD);
  p.mag[TRIAD] = 24;
  const rnd = mulberry32(8);
  let ms = 0;
  const step = (input: PlayerInput): void => {
    p.step(world, input, ms, SIM_DT, rnd, 0);
    ms += SIM_DT * 1000;
  };
  step({ ...idle, fire: true });
  step({ ...idle, melee: true });
  for (let i = 0; i < 2 / SIM_DT; i++) step(idle);
  assert.ok(p.mag[TRIAD] >= 23, `${24 - p.mag[TRIAD]} rounds fired`);
});

const E = '\u{1F600}';

test('an emoji-heavy name that left does not make every page refuse the roster', async () => {
  const { FakeRoom } = await import('./room.ts');
  const { parseRoster } = await import('../src/wire.ts');
  const r = new FakeRoom();
  const a = r.join('Ada', false, undefined, 'ma');
  const b = r.join(E.repeat(12), false, undefined, 'mb');
  r.run(3);
  a.session.host!.byPeer(b.id)!.kills = 3;
  r.leave(b);
  r.run(0.5);
  const host = a.session.host!;
  assert.ok(host.seats.away.length === 1, 'the seat was kept');
  const parsed = parseRoster(JSON.parse(host.buildRoster()));
  assert.ok(parsed !== null && parsed.aw?.length === 1, 'the roster parses with the seat in it');
});

test('one bad away seat is dropped and the rest of the roster still reads', async () => {
  const { parseRoster } = await import('../src/wire.ts');
  const base = { t: 'r', k: 1, s: [], m: [0, 5000, 1], pt: [], x: 0, o: [0, 1, 0] };
  const roster = parseRoster({ ...base, aw: [['a', 'x'.repeat(40), 1, 2, 3, 0], ['b', 'Bea', 4, 5, 6, 0]] });
  assert.ok(roster !== null && roster.aw?.length === 1 && roster.aw[0][1] === 'Bea');
});

test('a forged epoch in one answer cannot move the new host, and the previous host is preferred on a tie', async () => {
  const { Succession } = await import('../src/succession.ts');
  const roster = (ep: number, k: number) => ({ t: 'r', k, ep, s: [], m: [0, 1, 1], pt: [], x: 0, o: [0, 1, 0] }) as unknown as import('../src/wire.ts').RosterMsg;
  const own = { roster: roster(3, 10), recs: [] };
  const forged = new Succession(1, ['x', 'y'], own, 0, 'y');
  forged.answer('x', roster(0xffffff, 1));
  forged.answer('y', roster(3, 20));
  forged.resolve();
  assert.ok(forged.best?.roster.k === 20 && forged.epoch() === 4, `epoch ${forged.epoch()}`);
  const tie = new Succession(2, ['c', 'p'], null, 0, 'p');
  tie.answer('c', roster(5, 100));
  tie.answer('p', roster(5, 50));
  tie.resolve();
  assert.ok(tie.best?.roster.k === 50, 'the previous host stands over a later tick of the same epoch');
  const lone = new Succession(3, ['x', 'y'], null, 0);
  lone.answer('x', roster(0xffffff, 1));
  lone.answer('y', roster(7, 1));
  lone.resolve();
  assert.ok(lone.epoch() === 8, `without state the lowest offered sets the floor: ${lone.epoch()}`);
  const top = new Succession(4, ['x'], null, 0);
  top.answer('x', roster(0xffffff, 1));
  top.resolve();
  assert.ok(top.epoch() <= 0xffffff);
});

test('a modified page answering a claim with a made-up epoch does not break the room', async () => {
  const { FakeRoom } = await import('./room.ts');
  const { parseRoster } = await import('../src/wire.ts');
  const r = new FakeRoom();
  const a = r.join('Ada', false, undefined, 'ma');
  const b = r.join('Bo', false, undefined, 'mb');
  const c = r.join('Cy', false, undefined, 'mc');
  for (const m of [a, b, c]) m.session.playing = true;
  r.run(3);
  const raw = JSON.parse(a.session.host!.buildRoster());
  const send = (c.session as unknown as { opts: { transport: { send(to: string, d: string): boolean } } }).opts.transport.send;
  const orig = c.session.onMsg.bind(c.session);
  c.session.onMsg = (from: string, d: unknown) => {
    const q = d as { t?: string; n?: number };
    if (q?.t === 'q') {
      send(from, JSON.stringify({ t: 'a', n: q.n, e: [] }));
      send(from, JSON.stringify({ t: 'a', n: q.n, r: { ...raw, ep: 0xffffff } }));
      return;
    }
    orig(from, d);
  };
  r.leave(a);
  r.run(3);
  const host = b.session.host!;
  assert.ok(host.epoch < 100, `epoch ${host.epoch}`);
  assert.ok(parseRoster(JSON.parse(host.buildRoster())) !== null);
});

test('a host that is told it is host again after its line dropped asks the others first', async () => {
  const { FakeRoom } = await import('./room.ts');
  const r = new FakeRoom();
  const a = r.join('Ada', false, undefined, 'ma');
  const b = r.join('Bo', false, undefined, 'mb');
  for (const m of [a, b]) m.session.playing = true;
  r.run(3);
  const before = a.session.host!.epoch;
  a.offline = true;
  r.run(1);
  const sent = a.sentTypes.length;
  r.reconnect(a);
  const hostOf = (): unknown => a.session.host;
  assert.ok(hostOf() === null, 'not the host until it has asked');
  assert.ok(a.sentTypes.slice(sent).includes('q'));
  r.run(1.5);
  assert.ok((a.session.host?.epoch ?? 0) > before);
});

test('the same member on two devices keeps the score of the one still here', async () => {
  const { FakeRoom } = await import('./room.ts');
  const r = new FakeRoom();
  const a = r.join('Ada', false, undefined, 'ma');
  const b = r.join('Bo', false, undefined, 'mb');
  const b2 = r.join('Bo', false, undefined, 'mb');
  for (const m of [a, b, b2]) m.session.playing = true;
  r.run(3);
  const host = a.session.host!;
  host.byPeer(b.id)!.kills = 2;
  host.byPeer(b2.id)!.kills = 15;
  r.leave(b);
  r.run(0.2);
  assert.ok(host.byPeer(b2.id)!.kills === 15, `kills ${host.byPeer(b2.id)!.kills}`);
});
