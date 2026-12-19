import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.ts';
import { PLAYER_R, SIM_DT } from '../src/consts.ts';
import { LocalPlayer, type PlayerInput } from '../src/player.ts';
import { overlapping } from '../src/physics.ts';
import { parseState, parseWorld, FLAG_ZIP } from '../src/wire.ts';
import { cableOf, nearestOnCable, onCable, ZipRide, ZIP_ENDS, ZIP_HANG, ZIP_SPEED } from '../src/zipline.ts';
import { worldOf } from '../src/maps.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { FakeRoom, world } from './room.ts';

const idle: PlayerInput = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
const DT = 1 / 240;

function rider(x: number, z: number, yaw: number): LocalPlayer {
  const p = new LocalPlayer();
  p.equip(world.loadout);
  p.place(x, 0, z, yaw, 0);
  p.alive = true;
  return p;
}

const run = (p: LocalPlayer, input: Partial<PlayerInput>, seconds: number, now = { t: 0 }): void => {
  for (let i = 0; i < seconds / DT; i++) p.step(world, { ...idle, ...input }, (now.t += DT * 1000), DT, Math.random);
};

test('every cable on every map has room under it for a rider, all the way along', () => {
  assert.deepEqual([0, 1, 2].map((id) => worldOf(id).ziplines.length), [2, 0, 3]);
  for (const id of [0, 2]) {
    const w = worldOf(id);
    for (const z of w.ziplines) {
      const c = cableOf(z);
      for (let s = ZIP_ENDS; s <= c.len - ZIP_ENDS; s += 0.1) {
        const [x, y, zz] = [c.ax + c.ux * s, c.ay + c.uy * s - ZIP_HANG, c.az + c.uz * s];
        assert.ok(!overlapping(w, x, y + 0.05, zz, 1.7), `map ${id}: a rider is inside something at ${x.toFixed(1)}, ${y.toFixed(1)}, ${zz.toFixed(1)}`);
      }
    }
  }
});

test('X at the cable carries you toward the end you face, at about 13 m/s, and lets go before the post', () => {
  const z = world.ziplines[0];
  const east = rider(z.x0 + 1.4, z.z0, -Math.PI / 2);
  run(east, {}, 0.1);
  run(east, { zip: true }, 0.02);
  assert.ok(east.rope.active, 'grabbed');
  const x0 = east.body.x;
  const now = { t: 0 };
  run(east, { zip: true }, 1, now);
  const speed = Math.hypot(east.body.vx, east.body.vz);
  assert.ok(Math.abs(speed - ZIP_SPEED) < 0.5, `speed ${speed}`);
  assert.ok(east.body.x - x0 > 11 && east.body.x - x0 < 14.5, `moved ${east.body.x - x0}`);
  assert.ok(Math.abs(east.body.y - (cableOf(z).ay + cableOf(z).uy * (east.body.x - z.x0) - ZIP_HANG)) < 0.3, 'hangs under the cable');
  run(east, { zip: false }, 6);
  assert.equal(east.rope.active, false);
  assert.ok(east.body.x > z.x1 - 3 && east.body.x < z.x1, `let go at ${east.body.x}`);
  assert.ok(!overlapping(world, east.body.x, east.body.y + 0.05, east.body.z, 1.7), 'not inside the post');
});

test('it rides both ways: facing the other end carries you back', () => {
  const z = world.ziplines[0];
  const p = rider((z.x0 + z.x1) / 2, z.z0, Math.PI / 2);
  p.body.y = 1.0;
  run(p, {}, 0.1);
  run(p, { zip: true }, 0.02);
  assert.ok(p.rope.active);
  const x = p.body.x;
  run(p, { zip: true }, 0.5);
  assert.ok(p.body.x < x - 5, `moved ${p.body.x - x}`);
});

test('too far from the cable nothing happens, and the end you would ride off is refused', () => {
  const z = world.ziplines[0];
  const far = rider(0, 0, 0);
  run(far, { zip: true }, 0.1);
  assert.equal(far.rope.active, false);
  const wrong = rider(z.x1 - 1.4, z.z1, -Math.PI / 2);
  run(wrong, {}, 0.1);
  run(wrong, { zip: true }, 0.1);
  assert.equal(wrong.rope.active, false, 'facing the end you are standing at');
});

test('space jumps off and keeps the speed; X lets go', () => {
  const z = world.ziplines[0];
  const p = rider(z.x0 + 1.4, z.z0, -Math.PI / 2);
  run(p, {}, 0.1);
  run(p, { zip: true }, 0.02);
  run(p, { zip: true }, 1);
  run(p, { jump: true }, 0.01);
  assert.equal(p.rope.active, false);
  assert.ok(p.body.vy > 3, `up ${p.body.vy}`);
  assert.ok(Math.hypot(p.body.vx, p.body.vz) > 12, 'speed kept');
  const q = rider(z.x0 + 1.4, z.z0, -Math.PI / 2);
  run(q, {}, 0.1);
  run(q, { zip: true }, 0.5);
  run(q, { zip: false }, 0.05);
  run(q, { zip: true }, 0.02);
  assert.equal(q.rope.active, false);
});

test('a rider can still look around and shoot', () => {
  const z = world.ziplines[0];
  const p = rider(z.x0 + 1.4, z.z0, -Math.PI / 2);
  run(p, {}, 0.1);
  run(p, { zip: true }, 0.5);
  p.yaw += 1.2;
  const shots: number[] = [];
  for (let i = 0; i < 0.5 / DT; i++) shots.push(p.step(world, { ...idle, zip: true, fire: true }, 10000 + i * 4, DT, mulberry32(3)).shots.length);
  assert.ok(shots.some((n) => n > 0));
  assert.equal(p.rope.active, true);
});

function hostWith(w = world): { h: Host; e: ReturnType<Host['byPeer']> & object } {
  const h = new Host(w, { rnd: mulberry32(5) });
  h.addHuman('a', 'Ada');
  const e0 = h.byPeer('a')!;
  h.handleState('a', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: e0.rc, sh: [] });
  for (const e of [...h.ents.values()]) if (e.kind === 1) h.ents.delete(e.slot);
  return { h, e: e0 };
}

// Sends a ride's positions as a page would, every 50 ms, and returns how many the host refused.
function ride(h: Host, w: typeof world, e: { rc: number; body: { x: number; y: number; z: number } }, flagged: boolean, speed = ZIP_SPEED): number {
  const c = cableOf(w.ziplines[0]);
  e.body.x = c.ax + 1;
  e.body.y = c.ay - ZIP_HANG;
  e.body.z = c.az;
  const before = h.stats.stateRejected;
  for (let i = 0; i < 60; i++) {
    h.step(0.05);
    const s = 1 + i * speed * 0.05;
    const p = [Math.round((c.ax + c.ux * s) * 100), Math.round((c.ay + c.uy * s - ZIP_HANG) * 100), Math.round((c.az + c.uz * s) * 100), 0, 0];
    h.handleState('a', { n: i, p: p as [number, number, number, number, number], f: 0, w: 0, rc: e.rc, sh: [], ...(flagged ? { z: 1 as const } : {}) });
  }
  return h.stats.stateRejected - before;
}

test('the host accepts a rider all along the cable and caps its speed', () => {
  const a = hostWith();
  assert.equal(ride(a.h, world, a.e, true), 0, 'a rider is accepted all the way');
  assert.ok(Math.abs(a.e.body.x - (cableOf(world.ziplines[0]).ax + 1 + 59 * ZIP_SPEED * 0.05)) < 0.02, 'and the host has followed it');
  const c = hostWith();
  assert.ok(ride(c.h, world, c.e, true, 40) > 0, 'a rider cannot go three times the cable speed');
});

test('only a rider may pass through the geometry a cable crosses', () => {
  // A cable laid through the deck: the body hangs inside the deck slab and the pillar.
  const low = { ...world, ziplines: [{ x0: -6, y0: 4.2, z0: 0, x1: 6, y1: 4.2, z1: 0 }] };
  const a = hostWith(low);
  assert.ok(overlapping(low, 0, 4.2 - ZIP_HANG + 0.05, 0, 1.7), 'the test cable really crosses a solid');
  const speed = 3;
  assert.equal(ride(a.h, low, a.e, true, speed), 0, 'hanging, it is accepted');
  const b = hostWith(low);
  assert.ok(ride(b.h, low, b.e, false, speed) > 0, 'without hanging, the same positions are inside a wall and refused');
});

test('claiming to ride away from every cable gets no speed', () => {
  const { h, e } = hostWith();
  e.body.x = 0;
  e.body.y = 0;
  e.body.z = 0;
  h.step(0.05);
  h.handleState('a', { n: 1, p: [1000, 0, 0, 0, 0], f: 0, w: 0, rc: e.rc, sh: [], z: 1 });
  assert.equal(e.body.x, 0);
  assert.equal(onCable(world, 10, 0, 0), false);
});

test('the hang flag travels in the state and the world record', () => {
  assert.equal(parseState({ t: 's', n: 1, p: [0, 0, 0, 0, 0], f: 0, w: 0, rc: 0, z: 1 })!.z, 1);
  assert.equal(parseState({ t: 's', n: 1, p: [0, 0, 0, 0, 0], f: 0, w: 0, rc: 0 })!.z, undefined);
  const frame = { t: 'w', k: 1, T: 1, e: [[1, 0, 0, 0, 0, 0, 1 | FLAG_ZIP | (2 << 10), 100, 0, 0, 0, 0, 0]], m: [0, 1000, 1], pk: 0 };
  assert.equal(parseWorld(frame)!.e[0].flags & FLAG_ZIP, FLAG_ZIP);
  assert.equal(parseWorld({ ...frame, e: [[1, 0, 0, 0, 0, 0, 99999, 100, 0, 0, 0, 0, 0]] }), null);
});

test('another page sees a rider hanging from the cable', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false);
  const b = room.join('Bea', false);
  for (const m of [a, b]) m.session.playing = true;
  room.choose({ bots: 0 });
  room.run(1.5);
  const z = world.ziplines[0];
  a.session.me.place(z.x0 + 1.4, 0, z.z0, -Math.PI / 2, a.session.me.rc);
  a.session.me.alive = true;
  const host = room.host().session.host!;
  host.byPeer(a.id)!.body.x = z.x0 + 1.4;
  host.byPeer(a.id)!.body.z = z.z0;
  host.byPeer(a.id)!.body.y = 0;
  room.run(0.3);
  a.manual = { ...idle, zip: true };
  room.run(0.1);
  a.manual = { ...idle, zip: true };
  room.run(1);
  const seen = b.session.views().find((v) => v.slot === a.session.mySlot)!;
  assert.ok(a.session.me.rope.active, 'riding');
  assert.equal(seen.zip, true, 'drawn hanging');
  assert.ok(nearestOnCable(cableOf(z), seen.x, seen.y + ZIP_HANG, seen.z).dist < 1.3, 'at the cable');
  assert.equal(host.stats.stateRejected, 0);
  void PLAYER_R; void SIM_DT; void ZipRide;
});
