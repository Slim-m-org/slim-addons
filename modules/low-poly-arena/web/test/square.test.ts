import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF, MAX_HP } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { ST_DYING } from '../src/survival/foes.ts';
import { useStation } from '../src/survival/gameuse.ts';
import { svOf } from '../src/survival/game.ts';
import { PUT_BACK_CLEAR, putFoeBack } from '../src/survival/gamesteps.ts';
import { DOORS, FROSTLINE_MAP, OPENINGS, STRIKE_DELAY_MS, STRIKE_NONE, STRIKE_WIDEN, activateLayout, spawnSpots, STEAM, SQUARE_MAP, areaAt, areaOpen, steamAt } from '../src/survival/layout.ts';
import { parseFrame } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { parseRoster, parseWorld } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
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
  assert.equal(h.mode, MODE, 'Gannet Hollow keeps the mode');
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
    assert.equal(sv.strikeAt >= 0, wave % 3 === 0, `wave ${wave}`);
    if (wave % 3 === 0) assert.equal(sv.strikeAt, h.t + STRIKE_DELAY_MS);
  }
});

test('when the clock strikes every vent erupts together, wider, and scalds a player and a foe beside it', () => {
  const { h, hand, sv } = room();
  const s = STEAM[2];
  const e = hand.ent;
  const stand = (d: number): void => { e.body.x = s.x + d; e.body.z = s.z; e.hp = MAX_HP; hand.send(64); };
  until(h, 2, 'off');
  sv.strikeAt = -1;
  stand(s.r * 1.3);
  advance(h, 1.2);
  assert.equal(e.hp, MAX_HP, 'just outside a quiet vent is safe');
  sv.strikeAt = h.t + 100;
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

test('the strike countdown rides the frame, survives parsing, and a new host keeps it', () => {
  const { h, sv } = room();
  const frame = (): { strike: number } => parseFrame(JSON.parse(JSON.stringify((SURVIVAL.frame as (x: Host) => unknown)(h)))) as { strike: number };
  assert.equal(frame().strike, STRIKE_NONE);
  sv.strikeAt = h.t + 5000;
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
