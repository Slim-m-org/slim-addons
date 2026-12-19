import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BOTS_OFF, MAX_HP } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { ST_CHASE, ST_DYING } from '../src/survival/foes.ts';
import { useStation } from '../src/survival/gameuse.ts';
import { svOf } from '../src/survival/game.ts';
import { LOST_SECONDS, PUT_BACK_CLEAR, putFoeBack, watchProgress } from '../src/survival/gamesteps.ts';
import { bossName, exitGateName, placeName, windLine, DOORS, FROSTLINE_MAP, NO_STRIKE, OPENINGS, STRIKE_DELAY_MS, STRIKE_NONE, STRIKE_WIDEN, activateLayout, spawnSpots, STEAM, SQUARE_MAP, areaAt, areaOpen, steamAt } from '../src/survival/layout.ts';
import { parseFrame } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { parseRoster, parseWorld } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { overlapping } from '../src/physics.ts';
import { buildStation } from '../src/survival/map.ts';
import { pickUse } from '../src/survival/use.ts';
import { BAR, CART } from '../src/survival/squaremap.ts';
import { USE_RANGE, STATIONS, doorGap } from '../src/survival/layout.ts';
import { advance, Hand } from './survivalbot.ts';
import { FakeRoom } from './room.ts';

const MODE = MODES.indexOf(SURVIVAL);

function room(): { h: Host; hand: Hand; sv: ReturnType<typeof svOf> } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'Player 0');
  h.setMode(MODE);
  hand.send(64);
  advance(h, 0.5);
  for (const e of h.ents.values()) e.protectUntil = 0;
  return { h, hand, sv: svOf(h) };
}

// Waits on the host clock until this vent is in the given state.
function until(h: Host, i: number, state: 'on' | 'warn' | 'off'): void {
  for (let n = 0; n < 4000 && steamAt(STEAM[i], h.t) !== state; n++) advance(h, 0.05);
}

test('Long Night opens on Tramway Square and the other map is a choice away', () => {
  const { h } = room();
  assert.equal(h.world.id, SQUARE_MAP);
  h.t += 5000;
  h.setMap(3);
  assert.equal(h.world.id, 3);
  assert.equal(h.mode, MODE, 'Frostline Station keeps the mode');
  h.t += 5000;
  h.setMap(SQUARE_MAP);
  assert.equal(h.world.id, SQUARE_MAP);
  assert.equal(h.mode, MODE);
});

test('a vent scalds a player over it only while it vents, and warns before it does', () => {
  const { h, hand } = room();
  const s = STEAM[0];
  const e = hand.ent;
  e.body.x = s.x;
  e.body.z = s.z;
  hand.send(64);
  until(h, 0, 'off');
  e.hp = MAX_HP;
  advance(h, 1);
  assert.equal(e.hp, MAX_HP, 'nothing while quiet');
  until(h, 0, 'warn');
  advance(h, 0.4);
  assert.equal(e.hp, MAX_HP, 'the warning does no harm');
  until(h, 0, 'on');
  advance(h, 2);
  assert.ok(e.hp < MAX_HP - 20, `scalded: ${MAX_HP} to ${e.hp}`);
});

test('a vent hurts a foe standing over it and spares one beside it', () => {
  const { h, sv } = room();
  const s = STEAM[1];
  const over = sv.spawnFoe(0, 0, [s.x, s.z], true)!;
  const near = sv.spawnFoe(0, 0, [s.x + 4, s.z], true)!;
  for (const f of [over, near]) { f.body.y = 0; f.state = 8; f.t = -100; }
  const hp = [over.hp, near.hp];
  until(h, 1, 'on');
  advance(h, 1.5);
  assert.ok(over.hp < hp[0] || over.state === ST_DYING, 'the one on the grate is scalded');
  assert.equal(near.hp, hp[1], 'the one beside it is not');
});

test('the steam clock rides every frame so all pages show a vent at the same moment', () => {
  const { h } = room();
  advance(h, 3.2);
  const z = parseFrame(JSON.parse(JSON.stringify((SURVIVAL.frame as (x: Host) => unknown)(h))));
  assert.equal(z.steam, Math.floor(h.t / 100) % 3600);
});

test('one purchase opens both doors of a gate, and a closed area has no live openings', () => {
  const { h, sv } = room();
  const west = OPENINGS.filter((o) => o.area === 2);
  assert.ok(west.length > 0 && west.every((o) => !areaOpen(o.area, sv.doors)), 'the west market starts shut');
  assert.deepEqual(DOORS[0].with, [1]);
  const p = [...sv.players.values()][0];
  p.points = 5000;
  useStation(sv, p, h.byPeer('p0')!, { kind: 'door', id: 0 });
  assert.equal(sv.doors & 3, 3, 'both halves of the gate open');
  assert.ok(areaOpen(2, sv.doors));
  assert.equal(areaAt(-20, 0), 2);
});

test('a page that joins late, and a host that hands over, stay on the square', () => {
  const r = new FakeRoom();
  const a = r.join('Ada', false);
  const b = r.join('Bea', false);
  for (const m of [a, b]) m.session.playing = true;
  r.run(2);
  const host = r.host().session.host!;
  host.setMode(MODE);
  r.run(3);
  const late = r.join('Cy', false);
  late.session.playing = true;
  r.run(3);
  assert.equal(late.session.world.id, SQUARE_MAP);
  assert.equal(late.session.mode, MODE);
  const roster = parseRoster(JSON.parse(host.buildRoster()))!;
  assert.equal(roster.o[0], SQUARE_MAP);
  const snap = parseWorld(JSON.parse(host.buildSnapshot()[0]))!;
  const next = new Host(instanceOf(0), { rnd: mulberry32(9), bots: BOTS_OFF });
  next.adopt(roster, new Map(snap.e.map((x) => [x.slot, x])), new Map([[a.id, 'Ada'], [b.id, 'Bea']]), 100, undefined, snap.z!.foes);
  assert.equal(next.world.id, SQUARE_MAP);
  assert.equal(OPENINGS.length, 21);
  r.leave(r.host());
  r.run(4);
  assert.equal(r.host().session.world.id, SQUARE_MAP);
});

test('a page still on another map can read the roster that moves it to the square', () => {
  const { h } = room();
  const wire = JSON.parse(h.buildRoster());
  activateLayout(FROSTLINE_MAP);
  const r = parseRoster(wire);
  activateLayout(SQUARE_MAP);
  assert.ok(r, 'the roster parses with the old map active');
  assert.equal(r.o[0], SQUARE_MAP);
  assert.ok((r.sv?.boards.length ?? 0) >= OPENINGS.length);
});

test('the clock strikes on every third wave only, some seconds in', () => {
  const { h, sv } = room();
  for (const wave of [1, 2, 3, 4, 6]) {
    sv.wave = wave - 1;
    (sv as unknown as { startWave(): void }).startWave();
    assert.equal(Number.isFinite(sv.strikeAt), wave % 3 === 0, `wave ${wave}`);
    if (wave % 3 === 0) assert.equal(sv.strikeAt, sv.ventClock() + STRIKE_DELAY_MS);
  }
});

test('when the clock strikes every vent erupts together, wider, and scalds a player and a foe beside it', () => {
  const { h, hand, sv } = room();
  const s = STEAM[2];
  const e = hand.ent;
  const stand = (d: number): void => { e.body.x = s.x + d; e.body.z = s.z; e.hp = MAX_HP; hand.send(64); };
  until(h, 2, 'off');
  sv.strikeAt = NO_STRIKE;
  stand(s.r * 1.3);
  advance(h, 1.2);
  assert.equal(e.hp, MAX_HP, 'just outside a quiet vent is safe');
  sv.strikeAt = sv.ventClock() + 100;
  stand(s.r * 1.3);
  const near = sv.spawnFoe(0, 0, [s.x - s.r * 1.3, s.z], true)!;
  near.body.y = 0;
  near.state = 8;
  const was = near.hp;
  advance(h, 1.5);
  assert.ok(e.hp < MAX_HP - 15, `the wider circle scalds: ${e.hp}`);
  assert.ok(near.hp < was || near.state === ST_DYING, 'and so does a foe at the same distance');
  assert.ok(STRIKE_WIDEN > 1);
});

test('the strike countdown rides the frame and survives parsing', () => {
  const { h, sv } = room();
  const frame = (): { strike: number } => parseFrame(JSON.parse(JSON.stringify((SURVIVAL.frame as (x: Host) => unknown)(h)))) as { strike: number };
  assert.equal(frame().strike, STRIKE_NONE);
  sv.strikeAt = sv.ventClock() + 5000;
  const f = frame();
  assert.ok(f.strike > 45 && f.strike < 55, `${f.strike} tenths to go`);
});

for (const map of [FROSTLINE_MAP, SQUARE_MAP]) {
  test(`a foe that is put back after being lost starts far from every player, on map ${map}`, () => {
    const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
    const hand = new Hand(h, 'p0', 'Player 0');
    h.setMode(MODE, map);
    hand.send(64);
    advance(h, 0.5);
    const sv = svOf(h);
    sv.doors = (1 << DOORS.length) - 1;
    const spots = OPENINGS.flatMap((o) => spawnSpots(o));
    const e = hand.ent;
    for (const [x, z] of spots.slice(0, 6)) {
      e.body.x = x;
      e.body.z = z;
      const foe = sv.spawnFoe(0, 0, [x, z], true)!;
      foe.lost = 99;
      putFoeBack(sv, foe);
      assert.ok(Math.hypot(foe.body.x - e.body.x, foe.body.z - e.body.z) >= PUT_BACK_CLEAR, `put back ${Math.hypot(foe.body.x - e.body.x, foe.body.z - e.body.z).toFixed(1)} m from a player standing at its old spot`);
      assert.equal(foe.lost, 0);
    }
  });
}

test('a chasing foe that moves a lot but never gets nearer is counted lost, so the put-back finds it', () => {
  const { sv, hand } = room();
  hand.ent.body.x = 20;
  hand.ent.body.z = -10;
  const foe = sv.spawnFoe(0, 0, [-20, 10], true)!;
  foe.state = ST_CHASE;
  const bx = foe.body.x;
  for (let t = 0; t < 30; t += 0.05) {
    foe.body.x = bx + Math.sin(t * 3) * 2;
    watchProgress(sv, foe, 0.05);
  }
  assert.ok(foe.lost >= LOST_SECONDS, `lost ${foe.lost}`);
});

test('a foe chasing a player who runs in circles is never taken for a lost one', () => {
  const { sv, hand } = room();
  const foe = sv.spawnFoe(0, 0, [0, 10], true)!;
  foe.state = ST_CHASE;
  for (let t = 0; t < 90; t += 0.05) {
    const p = hand.ent.body;
    [p.x, p.z] = [Math.cos(t * 0.8) * 4, 8 + Math.sin(t * 0.8) * 4];
    foe.body.x = p.x + Math.sin(t * 0.8) * 3;
    foe.body.z = p.z - Math.cos(t * 0.8) * 3;
    watchProgress(sv, foe, 0.05);
    assert.equal(foe.lost, 0, `lost after ${t.toFixed(0)} s`);
  }
});

test('nothing behind a shut gate can be bought through the wall, and the cheapest gun is in the first square', () => {
  activateLayout(SQUARE_MAP);
  const shut = { boards: OPENINGS.map(() => 5), doors: 0, downed: [] };
  for (let x = -14; x <= 14; x += 0.25) for (let z = -9.5; z <= 18.5; z += 0.25) {
    const got = pickUse(x, z, 0, shut);
    if (got?.kind === 'station') assert.equal(areaAt(STATIONS[got.id].x, STATIONS[got.id].z), 0, `station ${got.id} from ${x}, ${z}`);
  }
  const near = STATIONS.filter((s) => areaAt(s.x, s.z) === 0).map((s) => s.label);
  for (const label of ['Scatter', 'Rail current']) assert.ok(near.includes(label), label);
});

test('every part of a street gate offers the buy, from either side, and the pair is bought through the first leaf', () => {
  activateLayout(SQUARE_MAP);
  const shut = { boards: OPENINGS.map(() => 5), doors: 0, downed: [] };
  for (const [gate, side] of [[0, -1], [2, 1]] as const) {
    const g = DOORS[gate];
    for (const away of [-1.2, 1.2]) {
      for (let z = g.z - 4.0; z <= g.z + 4.0; z += 0.55) {
        const pick = pickUse(g.x + away, z, 0, shut);
        assert.deepEqual(pick, { kind: 'door', id: gate }, `gate ${gate} at z ${z.toFixed(2)}, ${away} off the line (side ${side})`);
      }
    }
  }
});

test('the four street gates are nine metres wide, solid shut, and gone once bought', () => {
  activateLayout(SQUARE_MAP);
  const spans = DOORS.filter((d) => d.span !== undefined);
  assert.deepEqual(spans.map((d) => [d.id, d.span]), [[0, 9], [1, 9], [2, 9], [3, 9]]);
  const w = buildStation({ id: SQUARE_MAP });
  const solidAt = (x: number, z: number): boolean => overlapping(w, x, 0.01, z, 1.8);
  for (const d of spans) for (let z = d.z - 3.9; z <= d.z + 3.9; z += 0.6) assert.ok(solidAt(d.x, z), `gate ${d.id} is open at z ${z.toFixed(1)} while shut`);
  w.live!.apply((1 << DOORS.length) - 1, OPENINGS.map(() => 0));
  for (const d of spans) for (let z = d.z - 3.9; z <= d.z + 3.9; z += 0.6) assert.ok(!solidAt(d.x, z), `gate ${d.id} still blocks at z ${z.toFixed(1)} once bought`);
});

test('no stand sits within reach of a street gate, so a gate prompt never competes with a stand', () => {
  activateLayout(SQUARE_MAP);
  for (const s of STATIONS) {
    for (const d of DOORS.filter((o) => o.span !== undefined)) {
      const g = doorGap(d);
      const dist = Math.hypot(s.x - Math.max(g.x0, Math.min(s.x, g.x1)), s.z - Math.max(g.z0, Math.min(s.z, g.z1)));
      assert.ok(dist > USE_RANGE + 0.8, `stand ${s.id} is ${dist.toFixed(2)} m from gate ${d.id}`);
    }
  }
});

test('the cart, the fire bowls, the tram poles and the bar are solid, as they are drawn', () => {
  activateLayout(SQUARE_MAP);
  const w = buildStation({ id: SQUARE_MAP, open: true });
  const hit = (x: number, z: number, y = 0.1): boolean => overlapping(w, x, y, z, 0.5);
  const mid = (r: number[]): [number, number] => [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2];
  assert.ok(hit(...mid(CART)), 'cart');
  assert.ok(hit(...mid(BAR)), 'bar');
  assert.ok(hit(11.5, 1.5), 'fire bowl');
  assert.ok(hit(8.25, -9.5), 'tram pole');
});

test('two players pressing at one gate on the same tick pay once', () => {
  for (const map of [SQUARE_MAP, FROSTLINE_MAP]) {
    activateLayout(map);
    const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
    h.setMode(MODE);
    h.setMap(map, true);
    const a = new Hand(h, 'p0', 'A');
    const b = new Hand(h, 'p1', 'B');
    a.send(64);
    b.send(64);
    advance(h, 0.5);
    const gate = DOORS.find((d) => d.auto !== true && d.cost > 0)!;
    const sv = svOf(h);
    for (const p of sv.players.values()) {
      p.points = gate.cost + 50;
      const e = h.ents.get(p.slot)!;
      e.body.x = gate.x + 0.5;
      e.body.z = gate.z;
      e.body.y = 0;
    }
    a.use = true;
    b.use = true;
    a.send(64);
    b.send(64);
    advance(h, 0.1);
    const left = [...sv.players.values()].map((p) => p.points).sort((x, y) => x - y);
    assert.deepEqual(left, [50, gate.cost + 50], `map ${map}: one paid, one kept their points`);
  }
});

test('a page last on either map reads a roster from the other, with every gate bought', () => {
  for (const [from, to] of [[SQUARE_MAP, FROSTLINE_MAP], [FROSTLINE_MAP, SQUARE_MAP]]) {
    activateLayout(from);
    const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
    h.setMode(MODE, from);
    new Hand(h, 'p0', 'P').send(64);
    advance(h, 0.5);
    svOf(h).doors = (1 << DOORS.length) - 1;
    const wire = JSON.parse(h.buildRoster());
    const doors = svOf(h).doors;
    activateLayout(to);
    const r = parseRoster(wire);
    assert.equal(r?.sv?.doors, doors, `map ${from} roster read on map ${to}`);
    activateLayout(SQUARE_MAP);
  }
});

test('the words on screen name the place being played', () => {
  const source = (f: string): string => readFileSync(new URL(`../src/survival/${f}`, import.meta.url), 'utf8');
  for (const f of ['hud.ts', 'client.ts', 'hudmarks.ts']) {
    const code = source(f).replace(/\/\/.*$/gm, '');
    assert.ok(!/garage gate|THE NIGHT TOOK THE STATION|waits at the garage|\$\{KIND_NAMES\[KIND_BOSS\]/.test(code), `${f} names a place or a boss that only one map has`);
  }
  activateLayout(SQUARE_MAP);
  assert.deepEqual([exitGateName(), placeName(), bossName(), windLine().includes('rooftops')], ['tram depot gate', 'square', 'The Bellringer', true]);
  activateLayout(FROSTLINE_MAP);
  assert.deepEqual([exitGateName(), placeName(), bossName(), windLine().includes('storm')], ['garage gate', 'station', 'Old Winter', true]);
  activateLayout(SQUARE_MAP);
});
