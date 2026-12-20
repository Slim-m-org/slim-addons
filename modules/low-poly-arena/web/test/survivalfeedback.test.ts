import assert from 'node:assert/strict';
import { NIGHT_MAP } from './nightmap.ts';
import { test } from 'node:test';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { marksOf } from '../src/survival/hudmarks.ts';
import { OPENINGS } from '../src/survival/layout.ts';
import { ST_CHASE, ST_DYING, ST_TEAR, KIND_BRUTE } from '../src/survival/foes.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { SvMirror, type SvEvent } from '../src/survival/mirror.ts';
import { PHASE_ON, PHASE_PREP, type SvFrame } from '../src/survival/pack.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { advance, Hand } from './survivalbot.ts';

function room(): { h: Host; sv: SurvivalGame; hand: Hand } {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P0');
  h.setMode(MODES.indexOf(SURVIVAL), NIGHT_MAP);
  hand.send(64);
  advance(h, 0.5);
  return { h, sv: svOf(h), hand };
}

const kinds = (m: SvMirror): string[] => m.drain().map((e: SvEvent) => e.k);

test('the page is told when a wave is cleared, when points come in and when a heavy foe loses its plates', () => {
  const { sv, hand } = room();
  const m = new SvMirror();
  m.mine = hand.ent.slot;
  const frame = (patch: (z: SvFrame) => void): SvFrame => {
    const z = structuredClone(sv.frame());
    patch(z);
    return z;
  };
  const brute = sv.spawnFoe(KIND_BRUTE, 0, [-6, 14], true)!;
  const base = frame((z) => {
    z.phase = PHASE_ON;
    z.wave = 2;
  });
  m.apply(1000, base);
  m.drain();
  m.apply(1100, frame((z) => {
    z.phase = PHASE_PREP;
    z.wave = 2;
  }));
  assert.ok(kinds(m).includes('clear'), 'a cleared wave is announced');

  const mine = base.players.find((p) => p.slot === hand.ent.slot)!;
  m.apply(1200, frame((z) => {
    z.phase = PHASE_ON;
    z.wave = 2;
    z.players.find((p) => p.slot === mine.slot)!.points = mine.points + 60;
  }));
  const earned = m.drain().find((e) => e.k === 'earn');
  assert.equal(earned?.k === 'earn' ? earned.amount : 0, 60, 'points earned are shown');

  const hp = brute.hp;
  const withBrute = (share: number) => (z: SvFrame): void => {
    z.phase = PHASE_ON;
    z.wave = 2;
    z.foes = [{ ...z.foes[0], hp: hp * share }];
  };
  m.apply(1300, frame(withBrute(1)));
  m.drain();
  m.apply(1400, frame(withBrute(0.6)));
  const broke = m.drain().filter((e) => e.k === 'break');
  assert.equal(broke.length, 1, 'the first plate goes at two thirds');
  m.apply(1500, frame(withBrute(0.5)));
  assert.equal(m.drain().filter((e) => e.k === 'break').length, 0, 'and not again');
  m.apply(1600, frame(withBrute(0.3)));
  assert.equal(m.drain().filter((e) => e.k === 'break').length, 1, 'the last at a third');
});

test('only a window whose boards are being torn off is marked, and with an icon and no words', () => {
  const { sv, hand } = room();
  const o = OPENINGS[0];
  const open = (boards: number, tearing: boolean): string[] => {
    const z = structuredClone(sv.frame());
    z.phase = PHASE_ON;
    z.doors = 0xffff;
    z.boards = z.boards.map(() => 4);
    z.boards[o.id] = boards;
    if (tearing) z.foes = [{ id: 1, kind: 0, state: ST_TEAR, x: o.x, y: 0, z: o.z, yaw: 0, hp: 10, ph: 0 }];
    else z.foes = [];
    const me = z.players.find((p) => p.slot === hand.ent.slot)!;
    return marksOf({ frame: z, me, slot: me.slot, at: { x: o.x, y: 0, z: o.z }, name: () => 'x', where: () => null }).map((m) => m.html);
  };
  assert.ok(open(3, true).some((h) => h === '<i></i>'));
  assert.ok(!open(1, false).some((h) => h === '<i></i>'), 'a last board with nobody at it is left alone');
  assert.ok(!open(0, false).some((h) => /window|repair/i.test(h)), 'an open window carries no tag');
});

test('events that wait for a draw are bounded when the page is hidden', () => {
  const { sv, hand } = room();
  const m = new SvMirror();
  m.mine = hand.ent.slot;
  const base = structuredClone(sv.frame());
  for (let i = 0; i < 400; i++) {
    const z = structuredClone(base);
    z.wave = i;
    m.apply(1000 + i * 100, z);
  }
  assert.ok(m.drain().length <= 96);
});

test('a foe that takes the id of one that just died is drawn as alive, and falls when it dies', () => {
  const { sv } = room();
  const m = new SvMirror();
  const walker = sv.spawnFoe(KIND_BRUTE, 0, [-6, 14], true)!;
  const frame = (patch: (z: SvFrame) => void): SvFrame => {
    const z = structuredClone(sv.frame());
    patch(z);
    return z;
  };
  const foe = (state: number) => (z: SvFrame): void => {
    z.foes = [{ ...z.foes[0], id: walker.id, state }];
  };
  m.apply(1000, frame(foe(ST_DYING)));
  m.apply(2500, frame(foe(ST_DYING)));
  m.apply(2600, frame((z) => { z.foes = []; }));
  m.apply(3000, frame(foe(ST_CHASE)));
  assert.ok(m.views(2950).every((v) => v.state !== ST_DYING), 'the old corpse is not drawn again');
  m.apply(3100, frame(foe(ST_CHASE)));
  m.apply(3200, frame(foe(ST_DYING)));
  const view = m.views(3200).find((v) => v.id === walker.id);
  assert.ok(view !== undefined, 'a foe that has just died is still shown');
  assert.ok(view.dying < 0.5, `it has been dying for ${view.dying} s`);
});
