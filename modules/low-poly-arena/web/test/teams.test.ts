import test from 'node:test';
import assert from 'node:assert/strict';
import { eyeHeight, SENTRY_GUN, SHOT_ANGLE } from '../src/combat.ts';
import { MAX_HP, SIM_DT } from '../src/consts.ts';
import { GRENADE_KILL } from '../src/grenades.ts';
import { Host, type HostEnt } from '../src/host.ts';
import { worldOf } from '../src/maps.ts';
import { MODES, MODE_TDM } from '../src/modes.ts';
import { SENTRY } from '../src/streaks.ts';
import { PLAYING_BIT, teamOfEnt } from '../src/teams.ts';
import { TEAM_DEFS, TEAM_LIMIT } from '../src/teamdefs.ts';
import { FLAG_PLAYING, parseRoster, parseWorld, type ShotClaim } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

function mk(bots = 0, w = worldOf(0)): Host {
  let s = 11;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const h = new Host(w, { rnd, bots });
  h.stress = false;
  return h;
}

function join(h: Host, ...names: string[]): HostEnt[] {
  const out: HostEnt[] = [];
  for (const n of names) {
    h.addHuman(n, n);
    h.handleState(n, { n: 1, p: [0, 0, 0, 0, 0], f: PLAYING_BIT, w: 0, rc: h.byPeer(n)!.rc, sh: [] });
    out.push(h.byPeer(n)!);
  }
  return out;
}

const teamsOf = (h: Host): number[] => {
  const n = [0, 0];
  for (const e of h.ents.values()) if (!e.waiting && !e.queued) n[teamOfEnt(e)]++;
  return n;
};

const advance = (h: Host, ms: number): void => {
  for (let i = 0; i < ms / 1000 / SIM_DT; i++) {
    h.step(SIM_DT);
    if (i % 3 === 0) h.buildSnapshot();
  }
};

function teamGame(...names: string[]): { h: Host; ents: HostEnt[] } {
  const h = mk();
  const ents = join(h, ...names);
  h.setMode(MODE_TDM);
  for (const e of ents) e.protectUntil = 0;
  return { h, ents };
}

// Puts two people on each side and takes the bots out, so a test controls who is who.
function fourPlayers(): { h: Host; a: HostEnt; b: HostEnt; c: HostEnt; d: HostEnt } {
  const { h, ents } = teamGame('a', 'b', 'c', 'd');
  const [a, b, c, d] = ents;
  for (const [e, t] of [[a, 0], [b, 0], [c, 1], [d, 1]] as const) {
    setTeam(h, e, t);
  }
  return { h, a, b, c, d };
}

// A team belongs to the host's own record, which a test reaches through the roster a new host adopts.
function setTeam(h: Host, e: HostEnt, team: number): void {
  const list = [...h.ents.values()];
  const tm = list.map((x) => (x === e ? team : teamOfEnt(x)));
  h.rules.adoptedRoster?.(h, { k: 0, s: list.map((x) => ({ slot: x.slot, kind: x.kind, ref: '' })), m: [0, 0, 1], pt: [], x: 0, o: [0, 0, MODE_TDM], tm, ts: [0, 0] });
}

function claim(shooter: HostEnt, tx: number, ty: number, tz: number, n: number, w = 0): ShotClaim {
  const o = [shooter.body.x, shooter.body.y + eyeHeight(shooter.body.crouch), shooter.body.z];
  const dx = tx - o[0]; const dy = ty - o[1]; const dz = tz - o[2];
  return { n, w, o: [Math.round(o[0] * 100), Math.round(o[1] * 100), Math.round(o[2] * 100)], yaw: Math.round(Math.atan2(-dx, -dz) * SHOT_ANGLE), pitch: Math.round(Math.atan2(dy, Math.hypot(dx, dz)) * SHOT_ANGLE), seed: 1, at: 0x7fffffff };
}

const hurt = (h: Host, victim: HostEnt, by: HostEnt, weapon = 0): void => {
  (h as unknown as { damage(v: HostEnt, n: number, a: HostEnt, w: number, head: boolean, o: number[]): void }).damage(victim, 100, by, weapon, false, [0, 0, 0]);
};

test('team deathmatch is the fourth mode, labelled, and the playing bit matches the wire', () => {
  assert.equal(MODE_TDM, 3);
  assert.equal(MODES[MODE_TDM].label, 'Team deathmatch');
  assert.equal(PLAYING_BIT, FLAG_PLAYING);
});

test('the duel map does not offer it', () => {
  const h = mk(0, worldOf(1));
  join(h, 'a');
  h.setMode(MODE_TDM);
  assert.deepEqual([h.mode, h.world.id], [MODE_TDM, 0], 'the room moves to a map that can host it');
});

test('a switch made too soon after the last one happens a moment later, and only the newest counts', () => {
  const h = mk(0);
  join(h, 'a');
  h.setMode(MODE_TDM);
  h.setMode(1);
  h.setMode(0);
  assert.equal(h.mode, MODE_TDM);
  advance(h, 1700);
  assert.equal(h.mode, 0);
  h.setMode(MODE_TDM);
  h.setMode(0);
  advance(h, 1700);
  assert.equal(h.mode, 0, 'picking what is already on cancels the waiting one');
});

test('people and bots are dealt out evenly as they come and go', () => {
  const h = mk(2);
  join(h, 'a');
  h.setMode(MODE_TDM);
  assert.equal(h.ents.size, 6);
  assert.deepEqual(teamsOf(h), [3, 3]);
  join(h, 'b', 'c');
  assert.equal(h.ents.size, 6, 'bots make room for people');
  assert.ok(Math.abs(teamsOf(h)[0] - teamsOf(h)[1]) <= 1);
  advance(h, 1500);
  assert.deepEqual(teamsOf(h), [3, 3]);
  h.removeHuman('a');
  h.removeHuman('b');
  advance(h, 3000);
  const [x, y] = teamsOf(h);
  assert.ok(Math.abs(x - y) <= 1, `${x} against ${y}`);
});

test('a team that is two ahead hands over a bot, or somebody who is down', () => {
  const { h, a, b, c } = fourPlayers();
  setTeam(h, c, 0);
  assert.deepEqual(teamsOf(h), [3, 1]);
  advance(h, 1200);
  assert.deepEqual(teamsOf(h), [3, 1], 'people who are alive stay put');
  b.alive = false;
  b.respawnAt = 1e9;
  advance(h, 1200);
  assert.deepEqual(teamsOf(h), [2, 2]);
  assert.equal(teamOfEnt(b), 1);
  void a;
});

test('teammates cannot hurt each other with a shot, and the shot goes on to the enemy behind', () => {
  const { h, a, b, c } = fourPlayers();
  for (const [e, x, z] of [[a, 28, 5], [b, 28, 12], [c, 28, 20]] as const) {
    e.body.x = x; e.body.y = 0; e.body.z = z; e.protectUntil = 0;
  }
  h.buildSnapshot();
  h.handleState('a', { n: 2, p: [2800, 0, 500, 0, 0], f: 4, w: 0, rc: a.rc, sh: [claim(a, 28, 1.2, 20, 1)] });
  assert.equal(b.hp, MAX_HP, 'the teammate in the way is untouched');
  assert.ok(c.hp < MAX_HP, 'the enemy behind is hit');
});

test('a grenade hurts the thrower and enemies but not teammates', () => {
  const { h, a, b, c } = fourPlayers();
  hurt(h, b, a, GRENADE_KILL);
  assert.equal(b.hp, MAX_HP);
  assert.ok(b.alive);
  hurt(h, a, a, GRENADE_KILL);
  assert.equal(a.alive, false, 'blowing yourself up still counts');
  hurt(h, c, b, GRENADE_KILL);
  assert.equal(c.alive, false);
});

test('a sentry leaves its owner team alone and shoots the other', () => {
  const { h, a, b, c, d } = fourPlayers();
  // The fourth player stands out of sight, so the sentry has one enemy to choose.
  for (const [e, x, z] of [[a, 28, 9], [b, 28, 14], [c, 28, 20], [d, -28, -28]] as const) {
    e.body.x = x; e.body.y = 0; e.body.z = z; e.protectUntil = 0;
  }
  // Set down straight ahead, clear of the cable post.
  a.yaw = Math.PI;
  a.ks = { count: 3, ready: 1 << SENTRY, radarUntil: 0, armor: 0, autoAt: 0 };
  assert.ok(h.streaks.use(a, SENTRY));
  const shot: Array<{ slot: number; victim: number }> = [];
  for (let i = 0; i < 400; i++) {
    h.step(SIM_DT);
    if (i % 3 === 0) for (const f of h.buildSnapshot()) for (const e of parseWorld(JSON.parse(f))!.ev) if (e.k === 'hurt') shot.push({ slot: e.attacker, victim: e.victim });
  }
  assert.ok(shot.some((s) => s.victim === c.slot), 'the enemy is hit');
  assert.ok(!shot.some((s) => s.victim === b.slot), 'the teammate is not');
  assert.equal(b.hp, MAX_HP);
  void SENTRY_GUN;
});

test('a teammate cannot shoot down the sentry either, an enemy can', () => {
  const { h, a, b, c } = fourPlayers();
  a.ks = { count: 3, ready: 1 << SENTRY, radarUntil: 0, armor: 0, autoAt: 0 };
  a.body.x = 28; a.body.y = 0; a.body.z = 9; a.yaw = 0;
  assert.ok(h.streaks.use(a, SENTRY));
  const s = h.streaks.sentries[0];
  assert.ok(h.streaks.rayHit(s.x, s.y + 0.5, s.z + 3, 0, 0, -1, c.slot), 'an enemy can hit it');
  assert.equal(h.streaks.rayHit(s.x, s.y + 0.5, s.z + 3, 0, 0, -1, b.slot), null, 'a teammate passes through');
});

test('a new life starts away from the enemy, not from friends', () => {
  const { h, a, b, c } = fourPlayers();
  const spawns = h.world.spawns;
  c.body.x = spawns[0].x; c.body.y = spawns[0].y; c.body.z = spawns[0].z;
  for (let i = 0; i < 40; i++) {
    h.spawn(a);
    assert.ok(Math.hypot(a.body.x - c.body.x, a.body.z - c.body.z) > 12, `spawn ${i} is ${Math.hypot(a.body.x - c.body.x, a.body.z - c.body.z)} m from the enemy`);
  }
  void b;
});

test('a friend standing on the best spawn does not spoil it', () => {
  const { h, a, b, c, d } = fourPlayers();
  const spawns = h.world.spawns;
  for (const e of [c, d]) { e.body.x = spawns[0].x; e.body.y = spawns[0].y; e.body.z = spawns[0].z; }
  const far = spawns.map((s, i) => ({ i, d: Math.hypot(s.x - c.body.x, s.z - c.body.z) })).sort((x, y) => y.d - x.d)[0].i;
  b.body.x = spawns[far].x; b.body.y = spawns[far].y; b.body.z = spawns[far].z;
  let used = 0;
  for (let i = 0; i < 80; i++) {
    h.spawn(a);
    if (Math.hypot(a.body.x - spawns[far].x, a.body.z - spawns[far].z) < 0.5) used++;
  }
  assert.ok(used > 0, 'it is still one of the places to spawn');
});

test('the first team to the limit wins, and the whole team is named the winner', () => {
  const { h, a, c } = fourPlayers();
  const last = (): void => hurt(h, c, a);
  for (let i = 0; i < TEAM_LIMIT - 1; i++) {
    c.alive = true; c.hp = MAX_HP; c.protectUntil = 0;
    last();
  }
  assert.equal(h.phase, 0);
  c.alive = true; c.hp = MAX_HP; c.protectUntil = 0;
  last();
  assert.equal(h.phase, 1);
  const ev = parseWorld(JSON.parse(h.buildSnapshot()[0]))!;
  assert.deepEqual(ev.ts, [TEAM_LIMIT, 0]);
});

function roundEnd(h: Host): { winner: number } | undefined {
  for (let i = 0; i < 60; i++) {
    h.step(SIM_DT);
    for (const f of h.buildSnapshot()) {
      const ev = parseWorld(JSON.parse(f))!.ev.find((e) => e.k === 'round' && e.phase === 1);
      if (ev && ev.k === 'round') return { winner: ev.winner };
    }
  }
  return undefined;
}

test('ahead when the clock ends wins, and level is a draw', () => {
  const { h, a, b, c } = fourPlayers();
  for (let i = 0; i < 3; i++) {
    c.alive = true; c.hp = MAX_HP; c.protectUntil = 0;
    hurt(h, c, a);
  }
  h.clockMs = 10;
  const win = roundEnd(h);
  assert.ok(win && [a.slot, b.slot].includes(win.winner), 'somebody from the team that is ahead');
  const draw = fourPlayers();
  draw.h.clockMs = 10;
  assert.equal(roundEnd(draw.h)?.winner, -1);
});

test('killstreaks are earned in the mode', () => {
  const { h, a, c } = fourPlayers();
  for (let i = 0; i < 3; i++) {
    c.alive = true; c.hp = MAX_HP; c.protectUntil = 0;
    hurt(h, c, a);
  }
  assert.equal(a.ks?.ready, 1);
});

test('the roster carries each entry and the score, and a bad one is refused', () => {
  const { h, a, c } = fourPlayers();
  hurt(h, c, a);
  const r = parseRoster(JSON.parse(h.buildRoster()))!;
  assert.equal(r.tm!.length, r.s.length);
  assert.deepEqual(r.ts, [1, 0]);
  assert.equal(parseRoster({ ...JSON.parse(h.buildRoster()), tm: [0, 2] }), null);
  assert.equal(parseRoster({ ...JSON.parse(h.buildRoster()), ts: [0, 1e9] }), null);
});

function room(n: number): { room: FakeRoom; ms: ReturnType<FakeRoom['join']>[] } {
  const r = new FakeRoom();
  const ms = Array.from({ length: n }, (_, i) => r.join(`P${i}`, false));
  for (const m of ms) m.session.playing = true;
  r.run(3);
  ms[ms.length - 1].session.setOption('mode', MODE_TDM);
  r.run(4);
  return { room: r, ms };
}

test('every page knows the teams and the score, and teammates are allies', () => {
  const { ms } = room(3);
  for (const m of ms) {
    assert.equal(m.session.mode, MODE_TDM);
    assert.ok(m.session.teams.on);
  }
  const [a, b] = ms;
  const host = a.session.host!;
  const ea = host.byPeer(a.id)!;
  const eb = host.byPeer(b.id)!;
  assert.equal(a.session.teams.allied(ea.slot, eb.slot), teamOfEnt(ea) === teamOfEnt(eb));
  assert.equal(a.session.teams.teamOf(ea.slot), teamOfEnt(ea));
  assert.equal(b.session.teams.teamOf(ea.slot), teamOfEnt(ea));
});

test('teams and score survive the host leaving', () => {
  const { room: r, ms } = room(3);
  const host = ms[0].session.host!;
  const victimEnt = host.byPeer(ms[2].id)!;
  const killerEnt = [...host.ents.values()].find((e) => teamOfEnt(e) !== teamOfEnt(victimEnt) && !e.waiting)!;
  victimEnt.alive = true; victimEnt.protectUntil = 0;
  hurt(host, victimEnt, killerEnt);
  r.run(2);
  const before = new Map(ms.slice(1).map((m) => [m.id, m.session.teams.teamOf(m.session.mySlot)]));
  const score = [...ms[1].session.teams.scores];
  assert.equal(score[teamOfEnt(killerEnt)], 1);
  r.leave(ms[0]);
  r.run(4);
  const next = ms.slice(1).find((m) => m.session.isHost)!;
  assert.equal(next.session.mode, MODE_TDM);
  for (const m of ms.slice(1)) {
    assert.equal(m.session.teams.teamOf(m.session.mySlot), before.get(m.id), `${m.name} keeps their team`);
    // The page's own fighters keep playing while the host changes, so a score may have grown but never fell.
    assert.ok(m.session.teams.scores.every((v, i) => v >= score[i]), `${m.name} keeps the score`);
    assert.deepEqual(m.session.teams.scores, next.session.teams.scores);
  }
});

test('a win goes to every member of the winning team', () => {
  const { room: r, ms } = room(4);
  const host = ms[0].session.host!;
  const seen = new Map<string, boolean>();
  for (const m of ms) {
    const fx = (m.session as unknown as { fx: { round?: (p: number, w: string, mine: boolean) => void } }).fx;
    fx.round = (phase, _w, mine) => { if (phase === 1) seen.set(m.id, mine); };
  }
  const teamOf = (m: typeof ms[number]): number => teamOfEnt(host.byPeer(m.id)!);
  const winner = teamOf(ms[0]);
  const state = host.ext.tdm as { score: [number, number] };
  state.score[winner] = TEAM_LIMIT - 1;
  const killer = [...host.ents.values()].find((e) => teamOfEnt(e) === winner && !e.waiting)!;
  const victim = [...host.ents.values()].find((e) => teamOfEnt(e) !== winner && !e.waiting)!;
  victim.alive = true; victim.protectUntil = 0; victim.hp = MAX_HP;
  hurt(host, victim, killer);
  r.run(2);
  for (const m of ms) assert.equal(seen.get(m.id), teamOf(m) === winner, `${m.name}: ${teamOf(m) === winner ? 'won' : 'lost'}`);
});

test('free for all and the other modes know no teams', () => {
  const h = mk();
  const [a, b] = join(h, 'a', 'b');
  assert.equal(h.allied(a, b), false);
  const r = parseRoster(JSON.parse(h.buildRoster()))!;
  assert.equal(r.tm, undefined);
});

// Colours as the three common kinds of colour blindness see them (Machado et al., severity 1.0, applied to linear light).
const SIMULATE: Record<string, number[][]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: number): number[] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => linear(v / 255));
const luminance = (c: number[]): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const contrast = (a: number[], b: number[]): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test('the two teams differ in brightness as well as hue, for everyone, and in shape', () => {
  const [a, b] = TEAM_DEFS.map((t) => rgb(t.color));
  assert.ok(contrast(a, b) >= 2, `normal vision: ${contrast(a, b).toFixed(2)}`);
  for (const [kind, m] of Object.entries(SIMULATE)) {
    const seen = (c: number[]): number[] => m.map((row) => row[0] * c[0] + row[1] * c[1] + row[2] * c[2]);
    assert.ok(contrast(seen(a), seen(b)) >= 1.8, `${kind}: ${contrast(seen(a), seen(b)).toFixed(2)}`);
  }
  assert.notEqual(TEAM_DEFS[0].shape, TEAM_DEFS[1].shape);
});
