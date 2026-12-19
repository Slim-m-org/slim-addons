import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { svOf } from '../src/survival/game.ts';
import { restoreGame, saveOf } from '../src/survival/gamesave.ts';
import { parseSave, saveToWire } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { FROSTLINE_MAP, SQUARE_MAP, STRIKE_ON_MS, strikeState } from '../src/survival/layout.ts';
import { PROTO, PROTO_SQUARE, sameVersion } from '../src/wire.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand } from './survivalbot.ts';
import { FakeRoom } from './room.ts';

const MODE = MODES.indexOf(SURVIVAL);

// A page from before the Square speaks without the `sq` field.
function oldPage(h: Host, peer: string): void {
  h.addHuman(peer, 'Old');
  h.handleState(peer, { n: 1, p: [0, 0, 0, 0, 0], f: 64, w: 0, rc: h.byPeer(peer)!.rc, sh: [] });
}

function table(): Host {
  const h = new Host(instanceOf(0), { rnd: mulberry32(3), bots: BOTS_OFF });
  new Hand(h, 'new', 'New').send(64);
  return h;
}

const roster = (h: Host): { pv: number; ol?: number; nh?: number } => JSON.parse(h.buildRoster());

test('with only new pages Long Night opens on the Square and the roster says so to old pages', () => {
  const h = table();
  h.setMode(MODE);
  assert.equal(h.world.id, SQUARE_MAP);
  assert.equal(roster(h).pv, PROTO_SQUARE);
  assert.equal(roster(h).ol, undefined);
  assert.ok(sameVersion({ pv: PROTO }) && sameVersion({ pv: PROTO_SQUARE }) && !sameVersion({ pv: 8 }));
});

test('while an old page is seated Long Night opens on Frostline, and the roster tells the new pages why', () => {
  const h = table();
  oldPage(h, 'old');
  h.setMode(MODE);
  assert.equal(h.world.id, FROSTLINE_MAP);
  assert.equal(roster(h).pv, PROTO);
  assert.equal(roster(h).ol, 1);
  (h as unknown as { mapChangedAt: number }).mapChangedAt = -1e9;
  h.setMap(SQUARE_MAP);
  assert.equal(h.world.id, FROSTLINE_MAP, 'a vote for the Square does not get through either');
});

test('an old page that joins during a Square run does not end it, and the roster moves the old page to the version notice', () => {
  const h = table();
  h.setMode(MODE);
  const sv = svOf(h);
  sv.wave = 4;
  oldPage(h, 'late');
  h.step(0.1);
  assert.equal(h.world.id, SQUARE_MAP);
  assert.equal(svOf(h).wave, 4);
  assert.equal(roster(h).pv, PROTO_SQUARE, 'the old page reads this as another version and says so');
  assert.equal(roster(h).ol, 1);
});

test('the run after one an old page joined is played on Frostline, where it can join in', () => {
  const h = table();
  h.setMode(MODE);
  oldPage(h, 'late');
  (h as unknown as { newRound: () => void }).newRound();
  assert.equal(h.world.id, FROSTLINE_MAP);
  assert.equal(roster(h).pv, PROTO);
});

test('a run that went on under an old host, or a room that moved to another mode, is never rolled back', () => {
  for (const moved of [false, true]) {
    const room = new FakeRoom();
    const a = room.join('Ada', false, undefined, 'm1');
    const b = room.join('Bo', false, undefined, 'm2');
    room.run(2);
    room.choose({ mode: MODE });
    room.run(4);
    const host = a.session.host!;
    svOf(host).wave = 4;
    room.run(2);
    (host as unknown as { mapChangedAt: number; modeChangedAt: number }).mapChangedAt = -1e9;
    (host as unknown as { modeChangedAt: number }).modeChangedAt = -1e9;
    if (moved) host.setMode(0);
    else host.setMap(FROSTLINE_MAP);
    room.run(2);
    const real = host.buildRoster.bind(host);
    host.buildRoster = (...x: [boolean?]): string => JSON.stringify({ ...JSON.parse(real(...x)), nh: undefined });
    if (!moved) svOf(host).wave = 12;
    room.run(3);
    room.drop(a);
    room.run(4);
    const next = b.session.host!;
    assert.equal(next.world.id, moved ? 0 : FROSTLINE_MAP);
    if (!moved) assert.equal(svOf(next).wave, 12);
  }
});

test('when the next host is a page that cannot play the Square the new pages keep the run and restore it', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false, undefined, 'm1');
  const b = room.join('Bo', false, undefined, 'm2');
  room.run(2);
  room.choose({ mode: MODE });
  room.run(4);
  const host = a.session.host!;
  assert.equal(host.world.id, SQUARE_MAP);
  svOf(host).wave = 5;
  room.run(2);
  // From here on the host speaks like a page from before the Square: map 0, Arena, no run, no marker.
  const real = host.buildRoster.bind(host);
  host.buildRoster = (...x: [boolean?]): string => {
    const r = JSON.parse(real(...x)) as Record<string, unknown>;
    return JSON.stringify({ ...r, pv: PROTO, nh: undefined, sv: undefined, o: [0, (r.o as number[])[1], 0] });
  };
  room.run(3);
  room.drop(a);
  room.run(4);
  const next = b.session.host!;
  assert.ok(next, 'the new page hosts');
  assert.equal(next.world.id, SQUARE_MAP, 'the run came back');
  assert.equal(svOf(next).wave, 5);
});

test('a new host picks the strike and the vents up where the last host left them', () => {
  const room = new FakeRoom();
  const a = room.join('Ada', false, undefined, 'm1');
  const b = room.join('Bo', false, undefined, 'm2');
  room.run(2);
  room.choose({ mode: MODE });
  room.run(4);
  const host = a.session.host!;
  const sv = svOf(host);
  sv.wave = 3;
  room.run(3);
  sv.ventShift = 123000;
  sv.strikeAt = sv.ventClock() + 20000;
  room.run(3);
  const before = sv.ventClock();
  room.drop(a);
  room.run(4);
  const next = b.session.host!;
  assert.ok(next && next !== host, 'a different page hosts');
  const now = svOf(next);
  const drift = Math.abs(now.ventClock() - before);
  assert.ok(drift < 6000, `the vent clock moved ${drift} ms across the handover`);
  const until = now.strikeAt - now.ventClock();
  assert.ok(until > 0 && until < 20000, `${until} ms to the strike`);
});

test('a strike already under way when the host changes goes on for the rest of its time on a clock that starts at zero', () => {
  const h = new Host(instanceOf(0), { rnd: mulberry32(3), bots: BOTS_OFF });
  new Hand(h, 'new', 'New').send(64);
  h.setMode(MODE);
  const sv = svOf(h);
  const saved = parseSave(JSON.parse(JSON.stringify(saveToWire({ ...saveOf(sv), strike: -20, steam: 50 }))));
  assert.equal(saved.strike, -20);
  assert.equal(saved.steam, 50);
  assert.equal(h.t, 0);
  restoreGame(sv, saved, []);
  assert.equal(strikeState(sv.strikeAt - sv.ventClock()), 'on');
  assert.equal(Math.round(sv.ventClock() / 100), 50, 'the vents carry on from the clock they were saved at');
  assert.ok(sv.strikeAt - sv.ventClock() > -STRIKE_ON_MS && sv.strikeAt - sv.ventClock() <= -1500);
});
