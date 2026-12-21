import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WEAPONS } from '../src/combat.ts';
import { PRIMARIES, SECONDARIES } from '../src/loadout.ts';
import { ARMS_ORDER } from '../src/armsrace.ts';
import { cratePool } from '../src/survival/gameuse.ts';
import { FROSTLINE_MAP, SQUARE_MAP, STATIONS, UPGRADES, activateLayout } from '../src/survival/layout.ts';
import { frameToWire, parseFrame, parseSave, saveToWire } from '../src/survival/pack.ts';
import { promptFor } from '../src/survival/prompt.ts';
import { BOX_NONE, BOX_ROLLING } from '../src/survival/shop.ts';
import { WEAPON_LINES } from '../src/weaponlines.ts';
import { night } from './boxroom.ts';

test('on every map the crate holds only guns no wall sells, and never fewer than three', () => {
  for (const map of [SQUARE_MAP, FROSTLINE_MAP]) {
    activateLayout(map);
    const sold = STATIONS.filter((s) => s.kind === 'wall').map((s) => s.item);
    const pool = cratePool(1);
    assert.ok(pool.length >= 3, `map ${map} has ${pool.length}`);
    assert.deepEqual(pool.filter((w) => sold.includes(w)), []);
    assert.ok(pool.every((w) => WEAPON_LINES[w]), 'each has a line to say what it is');
  }
});

test('the three guns of the crate are in no kit and no ladder', () => {
  for (const w of [15, 16, 17]) assert.ok(![...PRIMARIES, ...SECONDARIES, ...ARMS_ORDER].includes(w), WEAPONS[w].name);
});

test('what the crate holds out survives the wire and a save', () => {
  const { sv, p } = night();
  for (const [box, sec] of [[BOX_NONE, 0], [BOX_ROLLING, 2], [17, 12], [1, 3]]) {
    Object.assign(p, { box, boxT: sec, owned: 1 | (1 << 17), upg: 21, tick: 9 });
    const back = parseFrame(JSON.parse(JSON.stringify(frameToWire(sv.frame())))).players[0];
    assert.deepEqual([back.box, back.boxSec, back.owned, back.upg, back.tick, back.ready], [box, sec, p.owned, 21, 9, p.ready]);
    const saved = parseSave(JSON.parse(JSON.stringify(saveToWire(sv.save())))).players[0];
    assert.deepEqual([saved.box, saved.boxSec, saved.owned, saved.upg, saved.tick], [box, sec, p.owned, 21, 9]);
  }
});

test('a save from before the crate had its own guns still reads right', () => {
  const { sv, p } = night();
  Object.assign(p, { owned: 1 | (1 << 14), upg: 0, tick: 0 });
  const wire = JSON.parse(JSON.stringify(saveToWire(sv.save())));
  delete wire.ow;
  wire.p[0][5] = (1 | (1 << 14)) | (21 << 15) | (9 << 20);
  const back = parseSave(wire).players[0];
  assert.deepEqual([back.owned, back.upg, back.tick, back.box], [1 | (1 << 14), 21, 9, BOX_NONE]);
});

test('the prompt at the crate offers, waits, then names the gun, what it replaces and how to leave it', () => {
  const { sv, p } = night();
  const s = STATIONS.find((o) => o.kind === 'crate')!;
  const ask = (): NonNullable<ReturnType<typeof promptFor>> => {
    const f = sv.frame();
    sv.doors = 255;
    return promptFor({ x: s.x - Math.sin(s.yaw) * 0.9, z: s.z - Math.cos(s.yaw) * 0.9, y: s.y }, f.players[0], f, sv.useState(), () => 'Ada', '7.62 Assault Rifle', 0)!;
  };
  p.points = 5000;
  assert.equal(ask().price, 900);
  p.box = BOX_ROLLING;
  assert.deepEqual([ask().key, ask().price], ['', null], 'nothing to press while it picks');
  Object.assign(p, { box: 16, boxT: 8, owned: 1 | (1 << 4) });
  const held = ask();
  assert.equal(held.action, 'Take the .50 Heavy Rifle');
  assert.equal(held.price, null, 'it is paid already');
  assert.equal(held.why, 'swaps your 7.62 Assault Rifle');
  assert.match(held.about!, /Walk away to leave it, 8 s/);
});

test('every perk bench says what its perk does', () => {
  const { sv, p } = night();
  p.points = 9000;
  sv.doors = 255;
  for (const s of STATIONS.filter((o) => o.kind === 'bench')) {
    const f = sv.frame();
    const said = promptFor({ x: s.x - Math.sin(s.yaw) * 0.9, z: s.z - Math.cos(s.yaw) * 0.9, y: s.y }, f.players[0], f, sv.useState(), () => 'Ada', '7.62 Assault Rifle', 0);
    assert.equal(said?.about, UPGRADES[s.item].text);
  }
});
