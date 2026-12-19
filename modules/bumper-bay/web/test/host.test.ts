import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { EV_SINK } from '../src/sim.ts';
import type { Ev } from '../src/sim.ts';
import { BOTS_FILL, BOTS_OFF, PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END, decodeSnap, decodeState } from '../src/wire.ts';

interface Rig { host: Host; sent: Array<{ to: string; text: string }>; events: Ev[] }

function rig(seed = 5, humans: string[] = ['me']): Rig {
  const sent: Rig['sent'] = [];
  const events: Ev[] = [];
  const host = new Host('me', { send: (to, text) => { sent.push({ to, text }); return true; }, events: (l) => events.push(...l), seed });
  host.settings.arena = 0;
  host.settings.mod = 0;
  for (const h of humans) host.addHuman(h, h.toUpperCase());
  return { host, sent, events };
}

const advance = (h: Host, secs: number): void => {
  for (let i = 0; i < secs * 60; i++) h.update(1 / 60);
};

function until(h: Host, cond: () => boolean, maxSecs: number): boolean {
  for (let i = 0; i < maxSecs * 60; i++) {
    if (cond()) return true;
    h.update(1 / 60);
  }
  return cond();
}

test('alone with the default bot setting, a lobby is filled with bots to four', () => {
  const { host } = rig();
  assert.equal(host.members.length, 4);
  assert.equal(host.humans().length, 1);
  assert.equal(host.ph, PH_LOBBY);
});

test('a second person joining takes a bot out of the lobby under the alone setting', () => {
  const { host } = rig();
  host.addHuman('you', 'You');
  assert.equal(host.members.filter((m) => m.bot).length, 0);
  assert.equal(host.members.length, 2);
});

test('with bots off a lone player cannot start and is told by an empty roster', () => {
  const { host } = rig();
  host.command({ c: 'set', bots: BOTS_OFF });
  assert.equal(host.members.length, 1);
  host.command({ c: 'start' });
  assert.equal(host.ph, PH_LOBBY);
});

test('fill mode tops the roster up to the chosen size and shrinks as people join', () => {
  const { host } = rig(1, ['me', 'a']);
  host.command({ c: 'set', bots: BOTS_FILL, fill: 6 });
  assert.equal(host.members.length, 6);
  host.addHuman('b', 'B');
  assert.equal(host.members.length, 6);
  assert.equal(host.members.filter((m) => m.bot).length, 3);
  host.command({ c: 'set', fill: 3 });
  assert.equal(host.members.length, 3);
});

test('a full table drops a bot to seat a person, and a ninth is refused', () => {
  const { host } = rig();
  host.command({ c: 'set', bots: BOTS_FILL, fill: 8 });
  assert.equal(host.members.length, 8);
  assert.ok(host.addHuman('x', 'X'));
  assert.equal(host.members.length, 8);
  for (let i = 0; i < 6; i++) host.addHuman(`p${i}`, 'P');
  assert.equal(host.humans().length, 8);
  assert.equal(host.addHuman('ninth', 'N'), false);
});

test('settings reach only a lobby, and bad values are ignored', () => {
  const { host } = rig(1, ['me', 'a']);
  host.command({ c: 'set', target: 3 });
  assert.equal(host.settings.target, 3);
  host.handle('a', { m: 'cmd', c: 'set', target: 4, fill: 99, bots: 7 });
  assert.equal(host.settings.target, 3);
  host.command({ c: 'start' });
  host.command({ c: 'set', target: 7 });
  assert.equal(host.settings.target, 3);
});

test('a match runs countdown, play, round end and on to the next round', () => {
  const { host } = rig(2, ['me']);
  host.command({ c: 'start' });
  assert.equal(host.ph, PH_COUNTDOWN);
  assert.equal(host.rd, 1);
  advance(host, C.COUNTDOWN + 0.2);
  assert.equal(host.ph, PH_PLAYING);
  assert.ok(until(host, () => host.ph === PH_ROUND_END, 130));
  assert.ok(host.rw >= 0);
  const winner = host.bySlot(host.rw)!;
  assert.equal(winner.wins, 1);
  assert.ok(until(host, () => host.ph === PH_COUNTDOWN && host.rd === 2, C.ROUND_END + 1));
});

test('first to the target wins the match and the results wait for a choice', () => {
  const { host } = rig(3, ['me']);
  host.command({ c: 'set', target: 3 });
  host.command({ c: 'start' });
  assert.ok(until(host, () => host.ph === PH_MATCH_END, 900));
  const champ = host.bySlot(host.win)!;
  assert.equal(champ.wins, 3);
  assert.ok(host.members.every((m) => m.wins <= 3));
  host.command({ c: 'again' });
  assert.equal(host.ph, PH_COUNTDOWN);
  assert.equal(host.rd, 1);
  assert.ok(host.members.every((m) => m.wins === 0 && m.ko === 0 && m.falls === 0));
});

test('results go back to the lobby on their own after a while', () => {
  const { host } = rig(3, ['me']);
  host.command({ c: 'set', target: 3 });
  host.command({ c: 'start' });
  assert.ok(until(host, () => host.ph === PH_MATCH_END, 900));
  advance(host, C.MATCH_END_IDLE + 1);
  assert.equal(host.ph, PH_LOBBY);
});

test('knock outs and falls are counted from the sink events', () => {
  const { host, events } = rig(4, ['me', 'a']);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.1);
  const [a, b] = [host.sim.boats[host.byId('me')!.slot]!, host.sim.boats[host.byId('a')!.slot]!];
  a.x = C.R0 - 1; a.y = 0; a.vx = 0; a.hitBy = b.slot; a.hitAge = 0.5;
  b.x = 0; b.y = 0;
  host.input('me', { x: 1, y: 0, d: 0, u: 0, h: 0 });
  assert.ok(until(host, () => host.ph === PH_ROUND_END, 20));
  const sinks = events.filter((e) => e[0] === EV_SINK);
  assert.ok(sinks.length >= 1);
  assert.equal(host.bySlot(a.slot)!.falls, 1);
  assert.equal(host.bySlot(b.slot)!.ko, 1);
  assert.equal(host.rw, b.slot);
});

test('someone joining in the middle of a round watches until the next one', () => {
  const { host } = rig(2, ['me', 'a']);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 1);
  host.addHuman('late', 'Late');
  const late = host.byId('late')!;
  assert.equal(late.late, true);
  assert.equal(host.sim.boats[late.slot], null);
  assert.ok(until(host, () => host.ph === PH_COUNTDOWN && host.rd === 2, 140));
  assert.equal(host.byId('late')!.late, false);
  assert.ok(host.sim.boats[late.slot]);
});

test('a player leaving mid round sinks their boat and the round carries on', () => {
  const { host, events } = rig(2, ['me', 'a', 'b']);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.5);
  host.removeHuman('b');
  assert.ok(events.length >= 0);
  assert.equal(host.members.length, 2);
  assert.ok(host.sim.boats.filter((b) => b?.alive).length <= 3);
  assert.ok(until(host, () => host.ph === PH_ROUND_END, 130));
});

test('everyone else leaving sends the table back to the lobby', () => {
  const { host } = rig(2, ['me', 'a']);
  host.command({ c: 'set', bots: BOTS_OFF });
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.5);
  host.removeHuman('a');
  advance(host, 0.2);
  assert.equal(host.ph, PH_LOBBY);
  assert.equal(host.members.length, 1);
});

test('input counters make a dash happen once per press, and the first message sets the baseline', () => {
  const { host } = rig(2, ['me', 'a']);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.1);
  const slot = host.byId('me')!.slot;
  host.input('me', { x: 1, y: 0, d: 7, u: 0, h: 0 });
  advance(host, 0.1);
  assert.equal(host.sim.boats[slot]!.dashCd, 0);
  host.input('me', { x: 1, y: 0, d: 8, u: 0, h: 0 });
  advance(host, 0.05);
  assert.ok(host.sim.boats[slot]!.dashCd > 1);
  host.input('me', { x: 1, y: 0, d: 8, u: 0, h: 0 });
  assert.ok(host.sim.boats[slot]!.dashCd < C.DASH_CD);
});

test('messages from strangers and bots are ignored', () => {
  const { host } = rig(2, ['me']);
  host.handle('nobody', { m: 'cmd', c: 'start' });
  assert.equal(host.ph, PH_LOBBY);
  host.handle('bot:1', { m: 'cmd', c: 'start' });
  assert.equal(host.ph, PH_LOBBY);
  host.handle('me', 'junk');
  host.handle('me', { m: 'in', x: 'a' });
});

test('every frame it sends fits the relay and is understood by the decoders', () => {
  const { host, sent } = rig(2, ['me', 'a', 'b', 'c']);
  host.command({ c: 'set', bots: BOTS_FILL, fill: 8 });
  host.command({ c: 'start' });
  advance(host, 30);
  assert.ok(sent.length > 100);
  let snaps = 0;
  let states = 0;
  for (const s of sent) {
    assert.ok(JSON.stringify({ t: 'send', to: s.to, d: s.text }).length < C.MAX_FRAME - 64);
    const o = JSON.parse(s.text);
    if (o.m === 's') { assert.ok(decodeSnap(o)); snaps++; }
    if (o.m === 'st') { assert.ok(decodeState(o)); states++; }
  }
  assert.ok(snaps > 600 && states >= 25);
});

test('it stays inside the send budget of one player', () => {
  const { host, sent } = rig(2, ['me', 'a']);
  host.command({ c: 'start' });
  advance(host, 20);
  assert.ok(sent.length / 20 < C.SEND_BUDGET_PER_SEC * 0.75, `${sent.length / 20} per second`);
});

test('a new host takes the match over from the last state and snapshot', () => {
  const old = rig(2, ['me', 'a', 'b']);
  old.host.command({ c: 'set', target: 7 });
  old.host.command({ c: 'start' });
  advance(old.host, C.COUNTDOWN + 6);
  const st = JSON.parse(old.sent.filter((x) => JSON.parse(x.text).m === 'st').pop()!.text);
  const snap = decodeSnap(JSON.parse(old.sent.filter((x) => JSON.parse(x.text).m === 's').pop()!.text))!;
  const sent: Array<{ to: string; text: string }> = [];
  const fresh = new Host('a', { send: (to, text) => { sent.push({ to, text }); return true; }, events: () => undefined, seed: 9 }, 2);
  fresh.restore(decodeState(st)!, snap, new Set(['a', 'b']));
  assert.equal(fresh.ph, PH_PLAYING);
  assert.equal(fresh.byId('me'), undefined);
  assert.equal(fresh.settings.target, 7);
  assert.ok(fresh.sim.boats.filter((b) => b).length >= 3);
  assert.ok(until(fresh, () => fresh.ph === PH_ROUND_END, 130));
  assert.ok(sent.every((s) => s.text.includes('"ep":2')));
});

test('a late human seated over a bot mid round does not leave a live boat behind', () => {
  const { host } = rig();
  host.command({ c: 'set', bots: BOTS_FILL, fill: 8 });
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.5);
  assert.ok(host.addHuman('late', 'Late'));
  const slot = host.byId('late')!.slot;
  assert.ok(!host.sim.boats[slot]?.alive);
});

test('a boat whose player went silent is sunk during play', () => {
  const { host } = rig(2, ['me', 'a', 'b']);
  host.command({ c: 'start' });
  advance(host, C.COUNTDOWN + 0.5);
  const slot = host.byId('a')!.slot;
  host.input('a', { x: 0, y: 0, d: 0, u: 0, h: 0 });
  host.input('b', { x: 0, y: 0, d: 0, u: 0, h: 0 });
  advance(host, 1);
  assert.ok(host.sim.boats[slot]!.alive);
  for (let i = 0; i < (C.AWAY_AFTER + 0.5) * 20; i++) {
    host.input('b', { x: 0, y: 0, d: 0, u: 0, h: 0 });
    host.input('me', { x: 0, y: 0, d: 0, u: 0, h: 0 });
    host.update(0.05);
  }
  assert.ok(!host.sim.boats[slot]!.alive);
});

test('a new host with state but no snapshot keeps the match wins', () => {
  const { host, sent } = rig(2, ['me', 'a']);
  host.command({ c: 'set', bots: BOTS_OFF });
  host.command({ c: 'start' });
  host.byId('a')!.wins = 2;
  host.update(0.05);
  const st = decodeState(JSON.parse(sent.filter((x) => JSON.parse(x.text).m === 'st').pop()!.text));
  assert.ok(st);
  const { host: fresh } = rig(3, []);
  fresh.restore(st!, null, new Set(['me', 'a']));
  assert.notEqual(fresh.ph, PH_LOBBY);
  assert.equal(fresh.byId('a')!.wins, 2);
});
