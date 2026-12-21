import test from 'node:test';
import assert from 'node:assert/strict';
import { dropSpot } from '../src/bomb/dropspot.ts';
import { INTERMISSION_MS } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { MODE_BOMB, MODE_FFA } from '../src/modes.ts';
import { SMG, ANVIL } from '../src/combat.ts';
import { matchOf } from '../src/bomb/mode.ts';
import { SITES } from '../src/bomb/map.ts';
import { PH_BUY, PH_LIVE, PH_PLANTED, parseBombSave } from '../src/bomb/pack.ts';
import { ATTACK, DEFEND, FREEZE_MS, LOSS_STEPS, START_STREAK, PLANT_MS, ROUND_END_MS, ROUND_MS } from '../src/bomb/rules.ts';
import { botShopping, buy, freshKit, HELMET_ITEM, ITEMS, KIT_ITEM, loadoutOf, NADE_ITEM } from '../src/bomb/shop.ts';
import { workKind } from '../src/bomb/view.ts';
import { PLAYING_BIT, setTeamOfEnt, teamOfEnt } from '../src/teams.ts';
import { BOMB_REV, FLAG_GROUND, parseRoster, parseWorld, type StateMsg } from '../src/wire.ts';
import { bombHost, onTeam, run, stand } from './bombmatch.ts';

const live = (h: Host) => run(h, FREEZE_MS + 100);

// Plays on until the match is in the next round's buy phase.
function nextRound(h: Host, m: ReturnType<typeof matchOf>): void {
  const round = m.round;
  for (let i = 0; i < 400 && m.round === round; i++) run(h, 1000);
  assert.equal(m.phase, PH_BUY);
}
const press = (h: Host, peer: string, bz: number | null = BOMB_REV) => h.handleState(peer, { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer(peer)!.rc, sh: [], ...(bz === null ? {} : { bz }) });
const rifle = ITEMS.findIndex((i) => i.name.includes('7.62 Assault'));
const smg = ITEMS.findIndex((i) => i.weapon === SMG);

function duel() {
  const { h, m, ents } = bombHost(0, 'a', 'b');
  const [a, b] = ents;
  run(h, 100);
  const att = teamOfEnt(a) === m.attackers ? a : b;
  return { h, m, att, def: att === a ? b : a };
}

// A new page taking over from the last host's roster and positions, `gapMs` after they were sent.
function takeOver(h: Host, peers: string[], gapMs: number): Host {
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  const recs = new Map(parseWorld(JSON.parse(h.buildSnapshot()[0]))!.e.map((r) => [r.slot, r]));
  const next = new Host(worldOf(0), { rnd: () => 0.3, bots: h.bots });
  next.stress = false;
  next.adopt(roster, recs, new Map(peers.map((p) => [p, p])), gapMs);
  return next;
}

test('somebody opening the page in a live round never costs a bot that is still standing', () => {
  const { h, m } = bombHost(2, 'a', 'b');
  live(h);
  const standing = [...h.ents.values()].filter((e) => e.kind === 1 && e.alive).map((e) => e.slot);
  assert.equal(standing.length, 8);
  h.addHuman('late', 'late');
  press(h, 'late');
  run(h, 300);
  for (const s of standing) assert.ok(h.ents.get(s)?.alive, `bot ${s} is still in the round`);
  assert.equal(m.phase, PH_LIVE);
});

test('a bot that is already down is the one let go, and the next round settles the count', () => {
  const { h, m } = bombHost(2, 'a', 'b');
  live(h);
  const down = [...h.ents.values()].find((e) => e.kind === 1 && e.alive)!;
  h.blast(down, 900, [down.body.x, down.body.y, down.body.z]);
  assert.equal(down.alive, false);
  h.addHuman('late', 'late');
  press(h, 'late');
  assert.equal(h.ents.has(down.slot), false, 'the fallen bot made the room');
  nextRound(h, m);
  const all = [...h.ents.values()];
  assert.equal(all.filter((e) => e.kind === 1).length, 7);
  const [x, y] = [0, 1].map((t) => onTeam(h, t).length);
  assert.ok(Math.abs(x - y) <= 1, `teams ${x} v ${y}`);
});

test('another mode still lets the bot with the fewest kills go, alive or not', () => {
  const h = new Host(worldOf(0), { rnd: () => 0.4, bots: 2 });
  h.stress = false;
  h.addHuman('a', 'a');
  const n = [...h.ents.values()].filter((e) => e.kind === 1).length;
  h.addHuman('b', 'b');
  assert.equal([...h.ents.values()].filter((e) => e.kind === 1).length, n - 1);
  assert.equal(h.mode, MODE_FFA);
});

test('a queued player called in during a round waits for the next one', () => {
  const names = Array.from({ length: 11 }, (_, i) => `p${i}`);
  const { h, m, ents } = bombHost(0, ...names);
  live(h);
  const queued = ents.find((e) => e.queued)!;
  assert.ok(queued, 'the eleventh person queues');
  h.removeHuman(ents.find((e) => !e.queued && e !== queued)!.peer!);
  assert.equal(queued.queued, false);
  assert.equal(queued.alive, false, 'not on their feet mid-round');
  nextRound(h, m);
  assert.ok(queued.alive, 'in for the next round');
});

test('the host holds everybody still in the buy phase', () => {
  const { h, att } = duel();
  const [x, z] = [att.body.x, att.body.z];
  const msg = (dx: number, yaw: number): StateMsg => ({ n: 9, p: [Math.round((x + dx) * 100), 0, Math.round(z * 100), yaw, 0] as StateMsg['p'], f: PLAYING_BIT | FLAG_GROUND, w: 0, rc: att.rc, sh: [], bz: BOMB_REV });
  run(h, 2000);
  h.handleState(att.peer!, msg(5, 0));
  assert.equal(att.body.x, x, 'a step of five metres is refused');
  h.handleState(att.peer!, msg(0, 1200));
  assert.ok(Math.abs(att.yaw - 1.2) < 1e-9, 'turning round is taken');
  live(h);
  run(h, 1500);
  h.handleState(att.peer!, msg(3, 0));
  assert.notEqual(att.body.x, x, 'and once the round is live moving is taken again');
});

test('a bot that bought a gun still holds it after the host changes', () => {
  const { h, m } = bombHost(2, 'a', 'b');
  run(h, 200);
  const bot = [...h.ents.values()].find((e) => e.kind === 1)!;
  m.kitOf(bot).money = 3000;
  assert.ok(m.buy(bot, smg));
  assert.equal(bot.weapon, SMG);
  const next = takeOver(h, ['a', 'b'], 100);
  const again = next.ents.get(bot.slot)!;
  assert.deepEqual(loadoutOf(matchOf(next).kitOf(again))[0], SMG);
  assert.equal(again.weapon, SMG, 'not the map rifle it never bought');
});

test('a takeover keeps the score and the round clock, less the time the room had no host', () => {
  const { h, m } = bombHost(2, 'a', 'b');
  live(h);
  m.score = [4, 3];
  run(h, 5000);
  const saved = m.leftMs;
  const next = takeOver(h, ['a', 'b'], 3000);
  const got = matchOf(next);
  assert.deepEqual(got.score, [4, 3]);
  assert.ok(Math.abs(got.leftMs - (saved - 3000)) < 150, `${got.leftMs} vs ${saved - 3000}`);
  assert.ok(got.liveMs >= m.liveMs + 2800);
});

test('a clock that ran a hair below zero is still a save the next host can read', () => {
  const { h, m } = bombHost(2, 'a', 'b');
  live(h);
  m.score = [5, 2];
  m.leftMs = -30;
  const roster = parseRoster(JSON.parse(h.buildRoster()))!;
  assert.ok(parseBombSave(roster.rs).left >= 0);
  assert.deepEqual(matchOf(takeOver(h, ['a', 'b'], 0)).score, [5, 2]);
  m.reset();
  assert.equal(m.leftMs, 0, 'a reset clears the clock');
});

test('the takeover save is made fresh at every phase change, plant, pickup, drop and finish', () => {
  const { h, m, att, def } = duel();
  const fresh = (what: string, go: () => void): void => {
    h.buildRoster();
    go();
    assert.ok(h.rosterDue(), `${what} is saved at once`);
  };
  run(h, FREEZE_MS - 200);
  fresh('buy to live', () => run(h, 400));
  const site = SITES[0].at;
  m.using.add(att.slot);
  run(h, PLANT_MS - 300, () => stand(att, site.x, site.z));
  fresh('a plant', () => run(h, 500, () => stand(att, site.x, site.z)));
  assert.equal(m.phase, PH_PLANTED);
  m.using.delete(att.slot);
  fresh('the end of a round', () => {
    h.blast(def, 900, [def.body.x, def.body.y, def.body.z]);
    run(h, 100);
  });
  const d = duel();
  live(d.h);
  const spot = { x: d.att.body.x, z: d.att.body.z };
  d.h.buildRoster();
  d.m.fell(d.att);
  assert.ok(d.m.dropped);
  assert.ok(d.h.rosterDue(), 'a drop is saved at once');
  d.h.buildRoster();
  run(d.h, 100, () => stand(d.att, spot.x, spot.z));
  assert.equal(d.m.carrier, d.att.slot);
  assert.ok(d.h.rosterDue(), 'a pickup is saved at once');
});

test('with the bots off, two people who were both on one team before are split so the match can start', () => {
  const { h, m, ents } = bombHost(0, 'a', 'b');
  for (const e of ents) setTeamOfEnt(e, 0);
  run(h, 500);
  assert.notEqual(teamOfEnt(ents[0]), teamOfEnt(ents[1]));
  assert.equal(m.phase, PH_BUY, 'and the round starts');
});

test('a page from before the mode keeps the room out of it, and an up to date one does not', () => {
  const h = new Host(worldOf(0), { rnd: () => 0.5, bots: 0 });
  h.stress = false;
  h.addHuman('old', 'old');
  press(h, 'old', null);
  h.setMode(MODE_BOMB);
  assert.equal(h.mode, MODE_FFA, 'the old page would be sent to the wrong version screen');
  h.removeHuman('old');
  h.addHuman('new', 'new');
  press(h, 'new');
  h.setMode(MODE_BOMB);
  assert.equal(h.mode, MODE_BOMB);
});

test('an old page that turns up in a 5v5 room takes it back to free for all at the next match', () => {
  const { h } = bombHost(0, 'a', 'b');
  h.addHuman('old', 'old');
  press(h, 'old', null);
  h.endRound();
  run(h, INTERMISSION_MS + 500);
  assert.equal(h.mode, MODE_FFA);
});

test('a charge dropped by somebody who fell from the air lies on the ground, and a bot fetches it', () => {
  const { h, m } = bombHost(2, 'a');
  live(h);
  const carrier = h.ents.get(m.carrier)!;
  carrier.body.y = 3;
  carrier.body.onGround = false;
  h.blast(carrier, 900, [carrier.body.x, 0, carrier.body.z]);
  run(h, 100);
  assert.equal(m.dropped?.y, 0);
  const got = m.carrier;
  let by = -1;
  run(h, 30000, () => {
    if (by < 0 && m.carrier >= 0 && m.carrier !== got && m.phase === PH_LIVE) by = m.carrier;
  });
  assert.ok(by >= 0 || m.phase !== PH_LIVE, 'somebody took the charge up again');
});

test('the charge is planted only by somebody standing on the ground', () => {
  const { h, m, att } = duel();
  live(h);
  const s = SITES[0].at;
  m.using.add(att.slot);
  att.body.onGround = false;
  run(h, PLANT_MS + 600, () => {
    stand(att, s.x, s.z);
    att.body.onGround = false;
  });
  assert.equal(m.phase, PH_LIVE);
  run(h, PLANT_MS + 600, () => {
    stand(att, s.x, s.z);
    att.body.onGround = true;
  });
  assert.equal(m.phase, PH_PLANTED);
});

test('somebody who dies in the pause after a round loses their gear, whatever killed them', () => {
  const { h, m, att } = duel();
  live(h);
  m.kitOf(att).prim = 0;
  m.kitOf(att).armor = 100;
  run(h, ROUND_MS + 200);
  assert.ok(m.ended);
  assert.equal(m.kitOf(att).prim, 0, 'alive at the whistle keeps it');
  h.blast(att, 900, [att.body.x, att.body.y, att.body.z]);
  run(h, 100);
  assert.equal(m.kitOf(att).prim, -1);
  assert.equal(m.kitOf(att).armor, 0);
});

test('a bot that arrives in the buy phase shops like the others', () => {
  const { h, m } = bombHost(0, 'a', 'b');
  run(h, 200);
  m.round = 25;
  h.setBots(2);
  const bots = [...h.ents.values()].filter((e) => e.kind === 1);
  assert.ok(bots.length > 0);
  assert.ok(bots.some((e) => m.kitOf(e).prim >= 0), 'with ten thousand each, somebody buys a gun');
  for (const e of bots) assert.equal(e.weapon, loadoutOf(m.kitOf(e))[0], 'and holds what it bought');
});

test('only your own work on the charge is yours; a teammate is not, and the other team is a foe', () => {
  assert.equal(workKind(3, 3, true), 'mine');
  assert.equal(workKind(4, 3, true), 'team');
  assert.equal(workKind(5, 3, false), 'foe');
});

test('the loss streak steps down one level on a win, not all the way', () => {
  const { h, m, att, def } = duel();
  const dt = teamOfEnt(def);
  m.streak = [0, 0];
  m.streak[dt] = 3;
  live(h);
  run(h, ROUND_MS + 200);
  assert.deepEqual(m.ended, [dt, 3]);
  assert.equal(m.streak[dt], 2);
  assert.equal(m.streak[teamOfEnt(att)], 1);
});

test('bots on a full buy take a rifle and armour, and spend only what they have', () => {
  const k = freshKit(5200);
  const picks = botShopping(k, ATTACK, () => 0.5, 5200);
  for (const i of picks) assert.ok(buy(k, i, ATTACK), `item ${i} was legal`);
  assert.ok(k.prim >= 0 && ITEMS.find((i) => i.weapon === k.prim)!.price >= 2000, 'a rifle');
  assert.equal(k.armor, 100);
  assert.ok(k.money >= 0);
});

test('bots on a mid buy take a cheap gun and armour', () => {
  const k = freshKit(1900);
  const picks = botShopping(k, ATTACK, () => 0.3, 2400);
  for (const i of picks) assert.ok(buy(k, i, ATTACK));
  assert.ok(k.prim === SMG || k.prim === 1, `the gun was ${k.prim}`);
  assert.equal(k.armor, 100);
});

test('bots save when the team is broke, and buy a sidearm only when the team can carry it', () => {
  assert.deepEqual(botShopping(freshKit(1500), ATTACK, () => 0.1, 900), []);
  assert.deepEqual(botShopping(freshKit(800), DEFEND, () => 0.1, 800), []);
  const k = freshKit(1500);
  for (const i of botShopping(k, ATTACK, () => 0.1, 3000)) buy(k, i, ATTACK);
  assert.equal(k.sec, ANVIL);
});

test('defenders with spare money buy a kit, attackers never do, and a grenade comes up sometimes', () => {
  const rich = freshKit(6500);
  const d = botShopping(rich, DEFEND, () => 0.3, 6500);
  assert.ok(d.includes(KIT_ITEM));
  assert.ok(d.includes(NADE_ITEM));
  assert.ok(!botShopping(freshKit(6500), ATTACK, () => 0.3, 6500).includes(KIT_ITEM));
  assert.ok(!botShopping(freshKit(6500), DEFEND, () => 0.9, 6500).includes(NADE_ITEM), 'a high roll skips the grenade');
});

test('Need says what is missing, in dollars', async () => {
  const { refusal } = await import('../src/bomb/shop.ts');
  assert.equal(refusal(freshKit(1500), ITEMS[rifle], ATTACK), 'Need $1,200');
  assert.equal(refusal(freshKit(800), ITEMS[HELMET_ITEM], ATTACK), 'Need $200');
});

test('a takeover does not cost live bots when new pages join, and the round is still live', () => {
  const { h } = bombHost(2, 'a', 'b');
  live(h);
  const next = takeOver(h, ['a', 'b', 'new1', 'new2'], 100);
  assert.equal(matchOf(next).phase, PH_LIVE);
  assert.equal([...next.ents.values()].filter((e) => e.kind === 1 && e.alive).length, 8);
});

test('a bot that replaces a host who left waits for the next round instead of spawning into this one', () => {
  const { h } = bombHost(2, 'a', 'b', 'c');
  live(h);
  const before = [...h.ents.values()].filter((e) => e.kind === 1).length;
  const next = takeOver(h, ['b', 'c'], 100);
  const bots = [...next.ents.values()].filter((e) => e.kind === 1);
  assert.equal(bots.length, before + 1);
  assert.equal(bots.filter((e) => e.alive).length, before, 'only the new one is down');
});

test('a bomb vote is never offered while a page from before the mode is here', () => {
  const h = new Host(worldOf(0), { rnd: () => 0.5, bots: 0 });
  h.stress = false;
  const old = h.addHuman('old', 'old')!;
  press(h, 'old', null);
  h.addHuman('new', 'new');
  press(h, 'new');
  h.ballots.suggest(old, { mode: MODE_BOMB, map: 5, bots: 1, level: 1 });
  assert.equal(h.ballots.open, null);
});

test('a charge dropped from the air never lands inside a box', () => {
  const w = worldOf(5);
  const crate = w.boxes.find((b) => !b.ramp && b.y1 > 0.8 && b.y1 < 1.2 && b.x1 - b.x0 < 2.5 && b.y0 === 0)!;
  const at = { x: (crate.x0 + crate.x1) / 2, y: 3, z: (crate.z0 + crate.z1) / 2 };
  const got = dropSpot(w, at, false);
  const inside = w.boxes.some((b) => !b.ramp && b.y1 > 0.3 && got.x > b.x0 && got.x < b.x1 && got.z > b.z0 && got.z < b.z1);
  assert.equal(inside, false);
  assert.equal(got.y, 0);
  assert.deepEqual(dropSpot(w, { x: 1, y: 0, z: 2 }, true), { x: 1, y: 0, z: 2 });
});

test('a page that is only watching does not cost a bot', () => {
  const { h } = bombHost(2, 'a');
  h.addHuman('w', 'w');
  run(h, 300);
  assert.equal([...h.ents.values()].filter((e) => e.kind === 1).length, 9);
  assert.deepEqual([0, 1].map((t) => onTeam(h, t).length), [5, 5]);
});

test('a loss streak never counts past the top bonus, so a win steps it down from the cap', () => {
  const { h, m, att, def } = duel();
  const [at, dt] = [teamOfEnt(att), teamOfEnt(def)];
  m.streak = [0, 0];
  m.streak[at] = LOSS_STEPS;
  live(h);
  run(h, ROUND_MS + 200);
  assert.deepEqual(m.ended, [dt, 3], 'the defenders won on the clock');
  assert.equal(m.streak[at], LOSS_STEPS, 'a loss at the cap stays at the cap');
  assert.equal(m.streak[dt], 0, 'a winner with no streak stays at none');
});

test('each half and overtime starts both teams one loss in', () => {
  for (const round of [12, 24]) {
    const { h, m } = duel();
    m.round = round;
    m.streak = [3, 0];
    live(h);
    run(h, ROUND_MS + 200);
    run(h, ROUND_END_MS + 100);
    assert.equal(m.round, round + 1);
    assert.deepEqual(m.streak, [START_STREAK, START_STREAK], `round ${round + 1}`);
  }
});
