import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { WEAPONS } from '../src/combat.ts';
import { IDLE_INPUT, type PlayerInput } from '../src/player.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { FakeRoom, type Member } from './room.ts';

const SCATTER = 1;
const PISTOL = 3;
const LINES = { good: { delay: 20, jitter: 5, stall: 0, stallMs: 0 }, poor: { delay: 70, jitter: 35, stall: 0.01, stallMs: 180 } };

interface Seat { r: FakeRoom; guest: Member; press(p: Partial<PlayerInput>, secs: number): void; fired(): number; refused(): number; taken(): number }

function seat(line: keyof typeof LINES, gun: number): Seat {
  const r = new FakeRoom();
  const host = r.join('Ada', false);
  const guest = r.join('Bea', false);
  for (const m of [host, guest]) m.session.playing = true;
  r.run(1);
  const h = host.session.host!;
  h.setBots(BOTS_OFF);
  guest.session.setKit([gun, PISTOL]);
  guest.manual = { ...IDLE_INPUT, weapon: gun };
  r.run(4);
  h.byPeer(guest.id)!.protectUntil = 0;
  r.link = LINES[line];
  let fired = 0;
  const me = guest.session.me;
  const step = me.step.bind(me);
  me.step = (...a) => {
    const res = step(...a);
    fired += res.shots.length;
    return res;
  };
  const was = { no: h.stats.shotsRejected, yes: h.stats.shotsAccepted };
  return {
    r, guest, fired: () => fired, refused: () => h.stats.shotsRejected - was.no, taken: () => h.stats.shotsAccepted - was.yes,
    press(p, secs) {
      guest.manual = { ...IDLE_INPUT, ...p };
      r.run(secs);
    },
  };
}

for (const line of ['good', 'poor'] as const) {
  test(`on a ${line} line the host takes every shell of a shotgun emptied, reloaded and emptied again`, () => {
    const s = seat(line, SCATTER);
    for (let shell = 0; shell < WEAPONS[SCATTER].mag * 3; shell++) {
      s.press({ fire: true }, 0.1);
      s.press({}, 0.6);
      if ((shell + 1) % WEAPONS[SCATTER].mag === 0) s.press({}, 2.6);
    }
    s.press({}, 1);
    assert.ok(s.fired() >= 18, `${s.fired()} fired`);
    assert.equal(s.refused(), 0, `${s.refused()} of ${s.fired()} shots were only seen by the one who fired them`);
    assert.equal(s.taken(), s.fired());
  });

  test(`on a ${line} line the host takes every shot that cuts a reload short, over and over`, () => {
    const s = seat(line, SCATTER);
    for (let i = 0; i < 6; i++) {
      s.press({ fire: true }, 0.1);
      s.press({}, 0.55);
    }
    for (let i = 0; i < 12; i++) {
      s.press({}, 0.75 + (i % 4) * 0.21);
      s.press({ fire: true }, 0.1);
    }
    s.press({}, 1);
    assert.ok(s.fired() >= 14, `${s.fired()} fired`);
    assert.equal(s.refused(), 0, `${s.refused()} of ${s.fired()} refused`);
  });
}

test('whatever a player does with two guns on a poor line, next to no shot is refused', () => {
  let fired = 0;
  let refused = 0;
  for (const gun of [SCATTER, 0, 5]) {
    const s = seat('poor', gun);
    const rnd = mulberry32(gun + 40);
    for (let i = 0; i < 90; i++) {
      const k = rnd();
      if (k < 0.55) s.press({ fire: true }, 0.05 + rnd() * 0.6);
      else if (k < 0.7) s.press({ reload: true }, 0.05);
      else if (k < 0.85) s.press({ weapon: rnd() < 0.5 ? gun : PISTOL }, 0.05);
      s.press({}, rnd() * 0.9);
    }
    fired += s.fired();
    refused += s.refused();
  }
  assert.ok(fired > 200, `${fired} fired`);
  assert.ok(refused <= fired * 0.005, `${refused} of ${fired} refused`);
});
