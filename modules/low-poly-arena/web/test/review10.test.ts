import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { newBody } from '../src/physics.ts';
import { KIND_BOSS, KIND_COMMON, ST_DYING, growth } from '../src/survival/foes.ts';
import { svOf } from '../src/survival/game.ts';
import { bringBack } from '../src/survival/gamesave.ts';
import { runStalemate } from '../src/survival/gamesteps.ts';
import { FROSTLINE_MAP, SQUARE_MAP } from '../src/survival/layout.ts';
import { stationNav } from '../src/survival/nav.ts';
import { PHASE_ON } from '../src/survival/pack.ts';
import { BELL_DAWN, BELL_STOPPED, SILENT_BOSS } from '../src/survival/quest.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { PROTO_SQUARE, SQUARE_REV } from '../src/wire.ts';
import { FakeRoom } from './room.ts';
import { Hand, advance } from './survivalbot.ts';

const MODE = MODES.indexOf(SURVIVAL);
const STILL = { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };

function night(map: number, seed = 3): { h: Host; a: Hand } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const a = new Hand(h, 'a', 'A');
  a.aims = false;
  a.buys = false;
  h.setMode(MODE, map);
  advance(h, 1);
  return { h, a };
}

// How many of a few long walks across the second map end at the player.
function arrivals(first: number, second: number): number {
  const { h, a } = night(first);
  const sv = svOf(h);
  const safe = (): void => { a.ent.protectUntil = h.t + 1000; };
  sv.breakMs = 10;
  sv.boards = sv.boards.map(() => 0);
  advance(h, 8, safe);
  h.setMap(second, true);
  advance(h, 0.2);
  sv.doors = 0xff;
  sv.applyWorld();
  const rnd = mulberry32(21);
  const nodes = stationNav().nodes.filter((q) => q.links.length > 1 && Math.abs(q.x) < 29 && Math.abs(q.z) < 18 && q.y < 0.1);
  const pick = (): (typeof nodes)[number] => nodes[Math.floor(rnd() * nodes.length)];
  let reached = 0;
  for (let k = 0; k < 5; k++) {
    let [to, from] = [pick(), pick()];
    while (Math.hypot(to.x - from.x, to.z - from.z) < 14) [to, from] = [pick(), pick()];
    Object.assign(sv, { foes: [], phase: PHASE_ON, queue: [0, 0, 0], spawnIn: 999, wave: 3 });
    Object.assign(a.ent.body, newBody(to.x, to.y, to.z));
    const f = sv.spawnFoe(KIND_COMMON, 0, [from.x, from.z], true);
    assert.ok(f);
    let there = false;
    for (let s = 0; s < 45 && !there; s++) {
      advance(h, 1, () => {
        safe();
        a.ent.alive = true;
        Object.assign(a.ent.body, { x: to.x, y: to.y, z: to.z });
        there ||= Math.hypot(f.body.x - to.x, f.body.z - to.z) < 2.2;
      });
    }
    if (there) reached++;
  }
  return reached;
}

test('after a vote from one night map to the other the dead still find the players', () => {
  assert.ok(arrivals(SQUARE_MAP, FROSTLINE_MAP) >= 4, 'square to frostline');
  assert.ok(arrivals(FROSTLINE_MAP, SQUARE_MAP) >= 4, 'frostline to square');
});

test('a page of the 0.9 line keeps the room on Frostline, because it knows other streets', () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(3), bots: BOTS_OFF });
  new Hand(h, 'new', 'New').send(64);
  h.addHuman('old', 'Old');
  h.handleState('old', { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer('old')!.rc, sh: [], sq: SQUARE_REV - 1 });
  h.setMode(MODE);
  assert.equal(h.world.id, FROSTLINE_MAP);
});

test('a roster from a Square with other streets is not followed', () => {
  const room = new FakeRoom();
  const notes: string[] = [];
  const a = room.join('Host', false, undefined, 'm1');
  const b = room.join('Guest', false, { notice: (t: string) => notes.push(t) } as never, 'm2');
  room.run(2);
  const before = b.session.world.id;
  const roster = JSON.parse(a.session.host!.buildRoster()) as Record<string, unknown>;
  (b.session as unknown as { handleMsg(from: string, d: unknown): void }).handleMsg(a.id, { ...roster, pv: PROTO_SQUARE - 1, o: [SQUARE_MAP, 0, MODE] });
  assert.equal(b.session.world.id, before);
  assert.ok(notes.some((t) => /version/i.test(t)), notes.join());
});

test('the boss on the silent bell road is as strong for the next host as he was', () => {
  const { h } = night(SQUARE_MAP);
  const sv = svOf(h);
  Object.assign(sv, { phase: PHASE_ON, wave: 10, foes: [] });
  sv.quest.bell = BELL_STOPPED;
  bringBack(sv, { kind: KIND_BOSS, state: 1, x: 0, y: 0, z: 0, yaw: 0, hp: 15 } as never);
  const boss = sv.foes.find((f) => f.kind === KIND_BOSS);
  const full = growth(KIND_BOSS, 10, 1).hp * SILENT_BOSS;
  assert.ok(boss && Math.abs(boss.max - full) < 1e-6 && Math.abs(boss.hp - full) < 1e-6, `${boss?.hp}/${boss?.max} of ${full}`);
});

test('a boss nobody has met or shot for a minute is put back on the road in', () => {
  const { h } = night(SQUARE_MAP);
  const sv = svOf(h);
  const meet = (hurt: boolean): number => {
    Object.assign(sv, { phase: PHASE_ON, wave: 10, foes: [], queue: [], stale: 0, lastKills: -1 });
    const boss = sv.spawnFoe(KIND_BOSS);
    assert.ok(boss);
    for (let t = 0; t < 55; t += 0.1) {
      if (hurt) boss.hp -= 1;
      runStalemate(sv, 0.1, 1);
    }
    return boss.lost;
  };
  assert.ok(meet(false) > 0);
  assert.equal(meet(true), 0);
});

test('a fall while dawn breaks is still a night won', () => {
  const { h, a } = night(SQUARE_MAP);
  const sv = svOf(h);
  Object.assign(sv, { phase: PHASE_ON, wave: 10, foes: [] });
  sv.quest.bell = BELL_STOPPED;
  sv.quest.bossFell(sv);
  assert.equal(sv.quest.bell, BELL_DAWN);
  for (const p of sv.players.values()) p.st = 2;
  a.ent.alive = false;
  advance(h, 0.1);
  assert.ok(sv.over && sv.won);
  assert.ok(sv.foes.every((f) => f.state === ST_DYING));
});

test('a tap on the use key shorter than one message still reaches the host', () => {
  const room = new FakeRoom();
  room.join('Host', false, undefined, 'm1');
  const b = room.join('Guest', false, undefined, 'm2');
  b.session.playing = true;
  room.run(2);
  const sent: number[] = [];
  const opts = (b.session as unknown as { opts: { transport: { send(to: string, text: string): void } } }).opts;
  const send = opts.transport.send.bind(opts.transport);
  opts.transport.send = (to, text) => {
    const m = JSON.parse(text) as { t: string; v?: number };
    if (m.t === 's') sent.push((m.v ?? 0) & 1);
    send(to, text);
  };
  for (let tap = 0; tap < 12; tap++) {
    sent.length = 0;
    b.session.update(0.004, { ...STILL, use: true } as never);
    for (let k = 0; k < 12 + tap; k++) b.session.update(0.016, { ...STILL, use: false } as never);
    assert.equal(sent.filter((v) => v === 1).length, 1, `tap ${tap}: ${sent.join('')}`);
  }
});
