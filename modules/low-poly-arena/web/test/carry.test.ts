import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANVIL, BLADE, SMG, WEAPONS } from '../src/combat.ts';
import { BOTS_OFF } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { svOf } from '../src/survival/game.ts';
import { useStation } from '../src/survival/gameuse.ts';
import { STATIONS } from '../src/survival/layout.ts';
import { promptFor } from '../src/survival/prompt.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { GUNS_CARRIED, gunsOf, ownedList, swapsOut, takeWeapon } from '../src/survival/shop.ts';
<<<<<<< HEAD
=======
import { LocalPlayer } from '../src/player.ts';
import { SvMirror } from '../src/survival/mirror.ts';
>>>>>>> origin/main
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { advance, Hand } from './survivalbot.ts';

function night() {
  const h = new Host(instanceOf(0), { rnd: mulberry32(5), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P');
  h.setMode(MODES.indexOf(SURVIVAL));
  hand.send(64);
  advance(h, 0.5);
  const sv = svOf(h);
  const p = [...sv.players.values()][0];
  p.points = 1e6;
  sv.doors = 127;
  const use = (s: (typeof STATIONS)[number]): number => {
    const was = p.points;
    useStation(sv, p, hand.ent, { kind: 'station', id: s.id });
    return was - p.points;
  };
  const ask = (s: (typeof STATIONS)[number], stocked: boolean): ReturnType<typeof promptFor> => {
    const f = sv.frame();
    return promptFor({ x: s.x - Math.sin(s.yaw) * 0.9, z: s.z - Math.cos(s.yaw) * 0.9, y: 0 }, f.players[0], f, sv.useState(), () => 'P', WEAPONS[hand.ent.weapon].name, hand.ent.weapon, stocked);
  };
  return { sv, p, ent: hand.ent, use, ask };
}

test('two guns and a blade are all anybody carries, and a third gun takes the place of the one in hand', () => {
  const p = { owned: 1 };
  takeWeapon(p, 0, SMG);
  takeWeapon(p, 0, BLADE);
  assert.deepEqual(ownedList(p.owned), [0, SMG, BLADE].sort((a, b) => a - b));
  assert.equal(swapsOut(p.owned, SMG, ANVIL), SMG);
  takeWeapon(p, SMG, ANVIL);
  assert.deepEqual(gunsOf(p.owned), [0, ANVIL]);
  takeWeapon(p, BLADE, SMG);
  assert.equal(gunsOf(p.owned).length, GUNS_CARRIED, 'also with the blade in hand');
  assert.ok((p.owned & (1 << BLADE)) !== 0, 'the blade stays');
});

test('no number of crates or wall guns gets a player a third gun', () => {
  const { p, use } = night();
  const shops = STATIONS.filter((s) => s.kind === 'crate' || s.kind === 'wall');
  for (let i = 0; i < 12; i++) for (const s of shops) {
    use(s);
    assert.ok(gunsOf(p.owned).length <= GUNS_CARRIED);
  }
});

test('ammunition costs nothing and gives nothing while every gun is full, and the prompt says so', () => {
  const { ent, use, ask } = night();
  const box = STATIONS.find((s) => s.kind === 'ammo')!;
  assert.equal(use(box), 0);
  assert.equal(ask(box, true)!.ok, false);
  assert.equal(ask(box, true)!.action, 'your guns are full');
  ent.spent = true;
  ent.mag[0] = 2;
  assert.ok(use(box) > 0);
  assert.equal(ent.mag[0], WEAPONS[0].mag);
  assert.equal(use(box), 0, 'and not twice');
});

test('nobody buys ammunition for a blade, and a blade in hand does not make ammunition cheaper', () => {
  const { p, ent, use, ask } = night();
  const wall = STATIONS.find((s) => s.kind === 'wall' && WEAPONS[s.item].melee === true);
  const box = STATIONS.find((s) => s.kind === 'ammo')!;
  takeWeapon(p, 0, BLADE);
  ent.spent = true;
  if (wall) {
    assert.equal(use(wall), 0);
    assert.equal(ask(wall, false)!.ok, false);
  }
  const rifle = ask(box, false)!.price;
  ent.weapon = BLADE;
  assert.equal(ask(box, false)!.price, rifle);
});
<<<<<<< HEAD
=======

test('somebody back on their feet has the blade in hand only when it is all they own', () => {
  const me = new LocalPlayer();
  const m = new SvMirror();
  const { sv, p } = night();
  const show = (owned: number, st: number): number => {
    p.owned = owned;
    p.st = st;
    m.players.set(0, { ...sv.frame().players[0], slot: 0 });
    m.syncMe(me, 0);
    return me.weapon;
  };
  show((1 << ANVIL) | (1 << BLADE) | 1, 0);
  show((1 << ANVIL) | (1 << BLADE) | 1, 1);
  show((1 << ANVIL) | (1 << BLADE) | 4, 1);
  assert.equal(WEAPONS[show((1 << ANVIL) | (1 << BLADE) | 4, 0)].melee === true, false);
});

test('a page with full guns keeps the use key to itself at an ammunition crate, whatever the host thinks', () => {
  const { ask } = night();
  const box = STATIONS.find((s) => s.kind === 'ammo')!;
  assert.equal(ask(box, true)!.idle, true);
  assert.notEqual(ask(box, false)!.idle, true);
});
>>>>>>> origin/main
