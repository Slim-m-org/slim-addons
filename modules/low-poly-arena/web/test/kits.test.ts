import test from 'node:test';
import assert from 'node:assert/strict';
import { ANVIL, BLADE, eyeHeight, HUSH, LMG, MARKSMAN, PISTOL, SHOT_ANGLE, SMG, SNIPER, SPINDLE, TRIAD, WEAPONS } from '../src/combat.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { cleanKit, DEFAULT_KIT, PRIMARIES, SECONDARIES, validKit } from '../src/loadout.ts';
import { worldOf } from '../src/maps.ts';
import { MODES, MODE_TDM } from '../src/modes.ts';
import { cleanSettings } from '../src/prefs.ts';
import { PLAYING_BIT } from '../src/teams.ts';
import { DUEL_MAPS, mapsFor, MAP_INFO, MODE_INFO, works } from '../src/ui/start.ts';
import { parseCmd, type ShotClaim } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

function mk(w = worldOf(0)): Host {
  let s = 3;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(w, { rnd, bots: 0 });
  h.stress = false;
  return h;
}

function pair(mode = 0): { h: Host; a: HostEnt; b: HostEnt } {
  const h = mk();
  for (const n of ['a', 'b']) {
    h.addHuman(n, n);
    h.handleState(n, { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer(n)!.rc, sh: [] });
  }
  if (mode) h.setMode(mode);
  const a = h.byPeer('a')!;
  const b = h.byPeer('b')!;
  a.body.x = 28; a.body.y = 0; a.body.z = 9;
  b.body.x = 28; b.body.y = 0; b.body.z = 19;
  for (const e of [a, b]) e.protectUntil = 0;
  return { h, a, b };
}

function shoot(h: Host, e: HostEnt, weapon: number, n: number, target: HostEnt): void {
  const o = [e.body.x, e.body.y + eyeHeight(false), e.body.z];
  const dx = target.body.x - o[0]; const dy = target.body.y + 1.2 - o[1]; const dz = target.body.z - o[2];
  const claim: ShotClaim = { n, w: weapon, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: 1, at: 0x7fffffff };
  h.handleState(e.peer, { n, p: [Math.round(e.body.x * 100), Math.round(e.body.y * 100), Math.round(e.body.z * 100), 0, 0], f: 4, w: weapon, rc: e.rc, sh: [claim] });
}

test('the choices are the nine newer weapons, and the default is what the Arena always gave', () => {
  assert.deepEqual([...PRIMARIES, ...SECONDARIES].sort((x, y) => x - y), [0, 1, PISTOL, SMG, MARKSMAN, LMG, BLADE, TRIAD, ANVIL, HUSH, SPINDLE].sort((x, y) => x - y));
  assert.deepEqual(DEFAULT_KIT, worldOf(0).loadout);
  assert.equal(validKit(SNIPER, 1), false, 'the sniper stays on its own map');
  assert.equal(validKit(0, 0), false, 'a secondary must come from the secondary list');
  assert.equal(validKit(1, 0), false);
});

test('a page may only fire what it chose, and a choice takes hold at the next spawn', () => {
  const { h, a, b } = pair();
  h.handleCmd('a', { c: 'kit', p: LMG, s: PISTOL });
  assert.deepEqual(h.loadoutOf(a), [LMG, PISTOL], 'a player the host has no record of is covered at once');
  shoot(h, a, SMG, 1, b);
  assert.equal(b.hp, 100, 'a weapon that was not chosen does nothing');
  assert.equal(h.stats.shotsRejected + h.stats.shotsAccepted, 0, 'it is not even counted as a shot');
  shoot(h, a, LMG, 2, b);
  assert.ok(b.hp < 100);
  h.handleCmd('a', { c: 'kit', p: MARKSMAN, s: BLADE });
  assert.deepEqual(h.loadoutOf(a), [LMG, PISTOL], 'not mid-life');
  h.spawn(a);
  assert.deepEqual(h.loadoutOf(a), [MARKSMAN, BLADE]);
  assert.equal(a.weapon, MARKSMAN);
});

test('a kit that is not on the lists is ignored, and so is one for a bot or a duel', () => {
  const { h, a } = pair();
  h.handleCmd('a', { c: 'kit', p: SNIPER, s: PISTOL });
  h.handleCmd('a', { c: 'kit', p: 0, s: 0 });
  assert.deepEqual(h.loadoutOf(a), worldOf(0).loadout);
  const duel = mk(worldOf(1));
  duel.addHuman('a', 'a');
  duel.handleCmd('a', { c: 'kit', p: LMG, s: PISTOL });
  assert.deepEqual(duel.loadoutOf(duel.byPeer('a')!), worldOf(1).loadout);
});

test('arms race and survival keep their own weapons', () => {
  const { h, a } = pair(1);
  h.handleCmd('a', { c: 'kit', p: LMG, s: PISTOL });
  assert.equal(h.loadoutOf(a).length, 1);
  assert.equal(MODES[1].kits, undefined);
  assert.equal(MODES[2].kits, undefined);
});

test('the kit command parses, and a weapon out of range is refused', () => {
  assert.deepEqual(parseCmd({ t: 'c', c: 'kit', p: 4, s: 3 }), { c: 'kit', p: 4, s: 3 });
  assert.equal(parseCmd({ t: 'c', c: 'kit', p: 99, s: 3 }), null);
  assert.equal(parseCmd({ t: 'c', c: 'kit', p: 'x', s: 3 }), null);
  assert.equal(parseCmd({ t: 'c', c: 'kit', p: 4 }), null);
});

test('a page that chose gets its weapons at the next spawn, in free for all and in teams, and again after a new host', () => {
  for (const mode of [0, MODE_TDM]) {
    const r = new FakeRoom();
    const a = r.join('Ada', false);
    const b = r.join('Bea', false);
    const c = r.join('Cy', false);
    for (const m of [a, b, c]) m.session.playing = true;
    r.run(3);
    if (mode) r.choose({ mode: mode });
    c.session.setKit([LMG, PISTOL]);
    r.run(4);
    const host = a.session.host!;
    const ent = host.byPeer(c.id)!;
    ent.hp = 1;
    ent.protectUntil = 0;
    (host as unknown as { damage(v: HostEnt, n: number, a: HostEnt, w: number, h: boolean, o: number[]): void }).damage(ent, 50, ent, 0, false, [0, 0, 0]);
    r.run(5);
    assert.equal(c.session.me.weapon, LMG, `mode ${mode}: in hand at the spawn`);
    assert.deepEqual(c.session.me.loadout, [LMG, PISTOL]);
    assert.deepEqual(host.loadoutOf(ent), [LMG, PISTOL]);
    r.leave(a);
    r.run(6);
    const next = [b, c].find((m) => m.session.isHost)!;
    assert.deepEqual(next.session.host!.loadoutOf(next.session.host!.byPeer(c.id)!), [LMG, PISTOL], `mode ${mode}: the new host knows the kit`);
  }
});

test('saved settings: an older save loads, a bad kit is dropped, a good one is kept', () => {
  assert.deepEqual(cleanSettings({ sens: 2, quality: 1 }), { sens: 2, quality: 1 });
  assert.deepEqual(cleanSettings({ sens: 2, primary: SNIPER, secondary: PISTOL }), { sens: 2 });
  assert.deepEqual(cleanSettings({ primary: LMG }), {});
  assert.deepEqual(cleanSettings({ primary: LMG, secondary: BLADE }), { primary: LMG, secondary: BLADE });
  assert.equal(cleanKit('4', 3), null);
  assert.equal(cleanKit(NaN, 3), null);
});

test('the start screen only offers what the host accepts', () => {
  assert.deepEqual(mapsFor(0).map((m) => m.id), [0, 1, 2]);
  assert.deepEqual(mapsFor(MODE_TDM).map((m) => m.id), [0, 2]);
  assert.deepEqual(mapsFor(1).map((m) => m.id), [0, 2]);
  assert.deepEqual(mapsFor(2).map((m) => m.id), [4, 3]);
  assert.deepEqual(MODE_INFO.map((m) => m.id).sort(), MODES.map((_, i) => i));
});

test('every offered pair is one the host really runs, and the duel list matches the maps', () => {
  for (let id = 0; id < MAP_INFO.length; id++) assert.equal(worldOf(id).duel, DUEL_MAPS.includes(id), `map ${id}`);
  for (const m of MODE_INFO) for (const map of mapsFor(m.id)) {
    const h = mk(worldOf(map.id >= 3 ? 0 : map.id));
    h.addHuman('a', 'a');
    h.setMode(m.id, map.id);
    assert.equal(h.mode, m.id, `${m.title} is accepted`);
    assert.equal(h.world.id, map.id, `${m.title} is played on ${map.title}`);
  }
});

test('every pair the screen hides is one the host would not run as chosen', () => {
  for (const m of MODE_INFO) for (const map of MAP_INFO) {
    if (works(m.id, map.id)) continue;
    const h = mk(worldOf(0));
    h.addHuman('a', 'a');
    h.setMode(m.id);
    h.t += 5000;
    h.setMap(map.id);
    assert.ok(h.mode !== m.id || h.world.id !== map.id, `${m.title} on ${map.title} is not offered`);
  }
});

test('the weapons all have a gun to draw', () => {
  for (const w of [...PRIMARIES, ...SECONDARIES]) assert.ok(WEAPONS[w].name.length > 0);
});

function claimAt(e: HostEnt, target: HostEnt, weapon: number, n: number): ShotClaim {
  const o = [e.body.x, e.body.y + eyeHeight(false), e.body.z];
  const dx = target.body.x - o[0]; const dy = target.body.y + 1.2 - o[1]; const dz = target.body.z - o[2];
  return { n, w: weapon, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: n, at: 0x7fffffff };
}

test('a gun that fires faster than a state message can put two shots in one', () => {
  const { h, a, b } = pair();
  h.handleCmd('a', { c: 'kit', p: SMG, s: PISTOL });
  const send = (claims: ShotClaim[]): void => h.handleState('a', { n: 9, p: [2800, 0, 900, 0, 0], f: 4, w: SMG, rc: a.rc, sh: claims });
  send([claimAt(a, b, SMG, 1), claimAt(a, b, SMG, 2)]);
  assert.equal(h.stats.shotsAccepted, 2);
  assert.equal(h.stats.shotsRejected, 0);
  for (let i = 0; i < 40; i++) h.step(1 / 60);
  send([claimAt(a, b, SMG, 4)]);
  assert.equal(h.stats.shotsAccepted, 3, 'after a pause the next one counts');
});

test('a blade still gets only one blow in a message', () => {
  const { h, a, b } = pair();
  h.handleCmd('a', { c: 'kit', p: SMG, s: BLADE });
  h.handleState('a', { n: 9, p: [2800, 0, 900, 0, 0], f: 4, w: BLADE, rc: a.rc, sh: [claimAt(a, b, BLADE, 1), claimAt(a, b, BLADE, 2)] });
  assert.equal(h.stats.shotsAccepted, 1);
});

test('the page that is the host gets its own chosen kit at its next spawn, like any other page', () => {
  const r = new FakeRoom();
  const a = r.join('Ada', false);
  const b = r.join('Bea', false);
  for (const m of [a, b]) m.session.playing = true;
  r.run(3);
  a.session.setKit([LMG, PISTOL]);
  r.run(4);
  const host = a.session.host!;
  const ent = host.byPeer(a.id)!;
  ent.hp = 1;
  ent.protectUntil = 0;
  (host as unknown as { damage(v: HostEnt, n: number, a: HostEnt, w: number, h: boolean, o: number[]): void }).damage(ent, 50, ent, 0, false, [0, 0, 0]);
  r.run(5);
  assert.ok(a.session.me.weapon === LMG, 'in hand at the spawn');
  assert.ok(a.session.me.loadout[0] === LMG && a.session.me.loadout[1] === PISTOL, 'both guns are held');
  const held = host.loadoutOf(ent);
  assert.ok(held[0] === LMG && held[1] === PISTOL, 'and the host lets it fire them');
});
