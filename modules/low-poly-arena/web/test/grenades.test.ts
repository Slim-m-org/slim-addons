import test from 'node:test';
import assert from 'node:assert/strict';
import { Host, type HostEnt } from '../src/host.ts';
import { MAX_HP, SIM_DT } from '../src/consts.ts';
import { BLAST_R, blastAt, blastDamage, exposure, fly, flightAt, lobTo, type GrenadeThrow } from '../src/grenades.ts';
import { GrenadeHand } from '../src/grenadehand.ts';
import { parseState, parseWorld, type StateMsg } from '../src/wire.ts';
import { worldOf } from '../src/maps.ts';
import { FakeRoom } from './room.ts';
import { world } from './room.ts';

const th = (o: [number, number, number], v: [number, number, number], fuse = 3000, n = 1): GrenadeThrow => ({ n, o: o.map((x) => Math.round(x * 100)) as [number, number, number], v: v.map((x) => Math.round(x * 100)) as [number, number, number], fuse });

function bare(): Host {
  let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(world, { rnd });
  for (const [p, n] of [['a', 'Ada'], ['b', 'Bea']]) {
    h.addHuman(p, n);
    const e = h.byPeer(p)!;
    h.handleState(p, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e.rc, sh: [] });
  }
  for (const e of [...h.ents.values()]) if (e.kind === 1) h.ents.delete(e.slot);
  return h;
}

const place = (h: Host, peer: string, x: number, y: number, z: number): HostEnt => {
  const e = h.byPeer(peer)!;
  e.body.x = x; e.body.y = y; e.body.z = z;
  e.protectUntil = 0;
  return e;
};

const toss = (h: Host, peer: string, over: Partial<GrenadeThrow> = {}, at?: [number, number, number]): void => {
  const e = h.byPeer(peer)!;
  const eye = at ?? [e.body.x, e.body.y + 1.62, e.body.z];
  const g = { ...th(eye, [0, 0, 0], 100), ...over };
  const msg: StateMsg = { n: 1, p: [Math.round(e.body.x * 100), Math.round(e.body.y * 100), Math.round(e.body.z * 100), 0, 0], f: 4, w: 0, rc: e.rc, sh: [], g: [g] };
  h.handleState(peer, msg);
};

const advance = (h: Host, ms: number): void => { for (let i = 0; i < ms / 1000 / SIM_DT; i++) h.step(SIM_DT); };

test('the same throw draws the same arc every time, and bounces off a wall', () => {
  const a = fly(world, th([0, 1.5, 20], [0, 4, -14]));
  const b = fly(world, th([0, 1.5, 20], [0, 4, -14]));
  assert.deepEqual([...a.pts], [...b.pts]);
  // Thrown at the south side of the deck's pillar line, it never goes through a solid box.
  for (let i = 0; i <= a.steps; i++) {
    const [x, y, z] = [a.pts[i * 3], a.pts[i * 3 + 1], a.pts[i * 3 + 2]];
    for (const box of world.query(x, z, x, z)) assert.ok(!(x > box.x0 + 0.05 && x < box.x1 - 0.05 && z > box.z0 + 0.05 && z < box.z1 - 0.05 && y > box.y0 + 0.05 && y < box.y1 - 0.05), `inside a box at step ${i}`);
  }
  const wall = fly(world, th([-27, 1.5, 0], [-12, 2, 0]));
  assert.ok(wall.bounces.length >= 1);
  const farthest = Math.min(...Array.from({ length: wall.steps + 1 }, (_, i) => wall.pts[i * 3]));
  assert.ok(farthest > -32, 'never through the wall');
  assert.ok(wall.pts[wall.steps * 3] > farthest + 0.5, 'comes back off the wall');
  const rest = fly(world, th([5, 1.5, -26], [0, 1, 0]));
  assert.ok(Math.abs(rest.pts[rest.steps * 3 + 1] - 0.11) < 0.01, 'rests on the floor');
  const at = flightAt(a, 1, [0, 0, 0]);
  assert.ok(Math.abs(at[1] - a.pts[60 * 3 + 1]) < 1e-4);
});

test('a grenade lands on the terrain of the forest and rolls to rest', () => {
  const forest = worldOf(1);
  const y = forest.terrain!.height(10, 10) + 1.5;
  const f = fly(forest, th([10, y, 10], [4, 3, 2]));
  const end = blastAt(f);
  assert.ok(Math.abs(end[1] - forest.terrain!.height(end[0], end[2]) - 0.11) < 0.15);
});

test('damage falls with distance and stops at the edge of the blast', () => {
  assert.ok(blastDamage(0.5) > MAX_HP);
  assert.ok(blastDamage(2) > blastDamage(4) && blastDamage(4) > blastDamage(6));
  assert.equal(blastDamage(BLAST_R), 0);
});

test('a wall between the blast and the body takes the blast away', () => {
  assert.equal(exposure(world, 27, 0.3, 19, 28, 0, 19, false), 1);
  // The wall under the north edge of the deck is 2.3 m tall.
  assert.equal(exposure(world, 4, 0.3, 10.5, 4, 0, 5.5, false), 0);
  // Behind a one metre crate only the feet are hidden.
  const part = exposure(world, 14, 0.3, 6, 14, 0, 10, false);
  assert.ok(part > 0 && part < 1, `part ${part}`);
});

test('a thrown grenade goes off after its fuse, hurts by distance, credits the thrower and can hurt them', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 13);
  const events: string[] = [];
  h.buildSnapshot();
  toss(h, 'a', { v: [0, 0, 0], fuse: 1000, o: [2800, 100, 1020] });
  advance(h, 900);
  assert.equal(b.hp, MAX_HP);
  advance(h, 300);
  assert.ok(b.hp < MAX_HP, 'the far one is hurt');
  assert.ok(a.hp < MAX_HP, 'so is the thrower');
  const frame = JSON.parse(h.buildSnapshot()[0]);
  for (const ev of frame.ev) events.push(JSON.stringify(ev));
  assert.ok(frame.ev.some((e: number[]) => e[0] === 3), 'a hurt event');
  void events;
});

test('a close blast kills and the kill is the thrower\'s, with the grenade as the weapon', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  const b = place(h, 'b', 28, 0, 11.2);
  a.protectUntil = 1e9;
  toss(h, 'a', { fuse: 0, o: [2800, 70, 1010], v: [0, 0, 0] });
  advance(h, 100);
  assert.equal(b.alive, false);
  assert.equal(a.kills, 1);
  const kills = h.buildSnapshot().flatMap((f) => JSON.parse(f).ev).filter((e: number[]) => e[0] === 1);
  assert.deepEqual(kills.map((e: number[]) => [e[1], e[2], e[3], e[4]]), [[a.slot, b.slot, 15, 2]], 'weapon 15 with the grenade flag');
});

test('blowing yourself up is a death with no kill for anyone', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  place(h, 'b', 0, 3.2, 0);
  toss(h, 'a', { fuse: 0, v: [0, 0, 0] });
  advance(h, 100);
  assert.equal(a.alive, false);
  assert.equal(a.deaths, 1);
  assert.equal(a.kills, 0);
});

test('a wall protects somebody standing close to a blast', () => {
  const h = bare();
  place(h, 'a', 4, 0, 10.5);
  const b = place(h, 'b', 4, 0, 6);
  toss(h, 'a', { fuse: 0, v: [0, 0, 0], o: [400, 40, 1070] });
  advance(h, 100);
  assert.equal(b.hp, MAX_HP);
});

test('throw claims are checked: count, rate, speed, distance and repeats', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  place(h, 'b', -28, 0, -9);
  toss(h, 'a', { n: 1, fuse: 3000 });
  assert.equal(a.nades, 1);
  toss(h, 'a', { n: 1, fuse: 3000 });
  assert.equal(a.nades, 1, 'the same number again');
  toss(h, 'a', { n: 2, fuse: 3000 });
  assert.equal(a.nades, 1, 'too soon after the last');
  advance(h, 800);
  toss(h, 'a', { n: 3, v: [0, 0, 3000] });
  assert.equal(a.nades, 1, 'a speed past what an arm can do');
  toss(h, 'a', { n: 4, o: [2800, 162, 3000] });
  assert.equal(a.nades, 1, 'a start far from the thrower');
  toss(h, 'a', { n: 5 });
  assert.equal(a.nades, 0);
  advance(h, 800);
  toss(h, 'a', { n: 6 });
  assert.equal(a.nades, 0, 'none left');
});

test('an ammo pickup gives the grenades back, and so does a new life', () => {
  const h = bare();
  const a = place(h, 'a', 0, 0, 21);
  a.nades = 0;
  advance(h, 100);
  assert.equal(a.nades, 2);
  a.nades = 0;
  h.spawn(a);
  assert.equal(a.nades, 2);
});

test('the grenades show in the world frame, and a refused claim does not', () => {
  const h = bare();
  const a = place(h, 'a', 28, 0, 9);
  toss(h, 'a');
  const f = h.buildSnapshot().map((x) => JSON.parse(x));
  const parsed = parseWorld(f[0])!;
  assert.equal(parsed.gr!.length, 1);
  assert.equal(parsed.gr![0].slot, a.slot);
  assert.equal(parseWorld(JSON.parse(h.buildSnapshot()[0]))!.gr!.length, 0);
});

test('hostile throw messages are refused', () => {
  const ok = { t: 's', n: 1, p: [0, 0, 0, 0, 0], f: 0, w: 0, rc: 0, g: [[1, 0, 100, 0, 0, 0, 0, 3000]] };
  assert.ok(parseState(ok)!.g);
  assert.equal(parseState({ ...ok, g: [[1, 0, 100, 0, 0, 0, 0, 3001]] }), null);
  assert.equal(parseState({ ...ok, g: [[1, 0, 100, 0, 99999, 0, 0, 10]] }), null);
  assert.equal(parseState({ ...ok, g: [[1, 0, 100, 0, 0, 0, 0]] }), null);
  assert.equal(parseState({ ...ok, g: Array(3).fill(ok.g[0]) }), null);
  assert.equal(parseState({ ...ok, g: 'x' }), null);
});

test('the hand cooks while the key is held and throws when it is let go', () => {
  const hand = new GrenadeHand();
  hand.step(false, true, 0.01);
  assert.equal(hand.step(true, true, 0.01).pinned, true);
  for (let i = 0; i < 40; i++) assert.equal(hand.step(true, true, 0.01).release, false);
  assert.equal(hand.phase, 'cook');
  let released = false;
  for (let i = 0; i < 60 && !released; i++) released = hand.step(false, true, 0.01).release;
  assert.ok(released);
  assert.equal(hand.count, 1);
  const claim = hand.throwFrom(world, [0, 1.6, 0], 0, 0, [0, 0, 0]);
  assert.ok(claim.fuse < 2700 && claim.fuse > 2200, `fuse ${claim.fuse}`);
});

test('cooked to the end it goes off in the hand', () => {
  const hand = new GrenadeHand();
  hand.step(false, true, 0.01);
  hand.step(true, true, 0.01);
  let released = false;
  for (let i = 0; i < 400 && !released; i++) released = hand.step(true, true, 0.01).release;
  const claim = hand.throwFrom(world, [0, 1.6, 0], 0, 0, [0, 0, 0]);
  assert.equal(claim.fuse, 0);
  assert.deepEqual(claim.v, [0, 0, 0]);
});

test('a bot picks a lob that ends near a hidden target', () => {
  const found = lobTo(world, [28, 1.6, 9], [28, 0, 25], 1);
  assert.ok(found);
  const end = blastAt(fly(world, found!));
  assert.ok(Math.hypot(end[0] - 28, end[2] - 25) < 4.6, `ended ${end}`);
});

test('every page draws a thrown grenade in the same place, and a hit on the host shows on the thrower', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  for (const m of [a, b]) m.session.playing = true;
  room.choose({ bots: 0 });
  room.run(1.5);
  const host = room.host().session.host!;
  const ea = host.byPeer(a.id)!;
  const eb = host.byPeer(b.id)!;
  for (const e of [ea, eb]) e.protectUntil = 0;
  const booms: Array<[number, number, number]> = [];
  const bFx = (b.session as unknown as { fx: { boomed?: (at: [number, number, number]) => void } }).fx;
  bFx.boomed = (at) => booms.push(at);
  a.manual = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false, grenade: false };
  b.manual = { ...a.manual };
  a.session.me.place(28, 0, 9, Math.PI, a.session.me.rc);
  a.session.me.alive = true;
  room.run(0.3);
  const pos = (m: typeof a): number[] => m.session.nades.poses(m.session.time).map((p) => p.at[0] + p.at[2]);
  a.manual = { ...a.manual, grenade: true };
  room.run(0.5);
  a.manual = { ...a.manual, grenade: false };
  room.run(0.9);
  assert.equal(a.session.nades.live.length, 1);
  assert.equal(b.session.nades.live.length, 1, 'the other page has it too');
  const mine = a.session.nades.live[0].flight;
  const theirs = b.session.nades.live[0].flight;
  assert.deepEqual([...mine.pts], [...theirs.pts]);
  assert.ok(pos(a).length === 1);
  room.run(3);
  assert.equal(booms.length, 1);
  assert.equal(host.byPeer(a.id)!.nades <= 1, true);
  void ea; void eb;
});
