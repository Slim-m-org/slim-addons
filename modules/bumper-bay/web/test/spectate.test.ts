import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.ts';
import { calledIt, isSpectating, matchPoint, nextPick, outPrompt, reasonText, rematchText } from '../src/hud_notes.ts';
import { verdict } from '../src/modes.ts';
import { MODE_HILL, MODE_TEAMS } from '../src/rules.ts';
import { BOTS_OFF, PH_COUNTDOWN, PH_MATCH_END, PH_PLAYING, PH_ROUND_END, RR_LAST, RR_LIMIT, RR_RAFT_LIMIT } from '../src/wire.ts';

function rig(ids: string[] = ['me', 'b', 'c']): Host {
  const host = new Host('me', { send: () => true, events: () => {}, seed: 5 });
  host.settings.arena = 0;
  host.settings.mod = 0;
  host.settings.bots = BOTS_OFF;
  for (const id of ids) host.addHuman(id, id.toUpperCase());
  return host;
}

const advance = (h: Host, secs: number): void => {
  for (let i = 0; i < secs * 60; i++) {
    if (i % 20 === 0) for (const m of h.humans()) h.input(m.id, { x: 0, y: 0, d: 0, u: 0, h: 0 });
    h.update(1 / 60);
  }
};
const slotOf = (h: Host, id: string): number => h.byId(id)!.slot;

function playing(h: Host): void {
  h.command({ c: 'start' });
  assert.equal(h.ph, PH_COUNTDOWN);
  advance(h, 3.2);
  assert.equal(h.ph, PH_PLAYING);
}

const sink = (h: Host, id: string): void => { h.sim.boats[slotOf(h, id)]!.alive = false; };

test('someone who is out can back a boat afloat, and someone afloat cannot', () => {
  const h = rig();
  playing(h);
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  assert.equal(h.backs[slotOf(h, 'b')], -1, 'a boat afloat backs nobody');
  sink(h, 'b');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  assert.equal(h.backs[slotOf(h, 'b')], slotOf(h, 'c'));
  h.command({ c: 'back', s: slotOf(h, 'b') }, 'b');
  assert.equal(h.backs[slotOf(h, 'b')], slotOf(h, 'c'), 'not yourself');
  sink(h, 'c');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  h.command({ c: 'back', s: 7 }, 'b');
  assert.equal(h.backs[slotOf(h, 'b')], slotOf(h, 'c'), 'not a boat that is out, nor an empty seat');
});

test('backing is refused in the countdown, on the raft and by bots or strangers', () => {
  const h = rig();
  h.command({ c: 'start' });
  sink(h, 'b');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  assert.equal(h.backs[slotOf(h, 'b')], -1);
  advance(h, 3.2);
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'stranger');
  assert.ok(h.backs.every((v) => v === -1));
  h.settings.mode = MODE_HILL;
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  assert.equal(h.backs[slotOf(h, 'b')], -1);
});

test('a late joiner watching the round may back a boat', () => {
  const h = rig(['me', 'b']);
  playing(h);
  h.addHuman('c', 'C');
  assert.equal(h.byId('c')!.late, true);
  h.command({ c: 'back', s: slotOf(h, 'b') }, 'c');
  assert.equal(h.backs[slotOf(h, 'c')], slotOf(h, 'b'));
});

test('backing the winner counts a call, backing anyone else does not, and the tally resets for a new match', () => {
  const h = rig();
  h.settings.target = 7;
  playing(h);
  sink(h, 'b');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  sink(h, 'me');
  h.command({ c: 'back', s: slotOf(h, 'b') }, 'me');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'me');
  advance(h, 0.1);
  assert.equal(h.ph, PH_ROUND_END);
  assert.equal(h.rr, RR_LAST);
  assert.equal(h.byId('b')!.calls, 1);
  assert.equal(h.byId('me')!.calls, 1, 'the last pick before the end counts');
  assert.equal(h.byId('c')!.calls ?? 0, 0);
  assert.match(calledIt(h.state()), /^Called it: B and ME|^Called it: ME and B/);
  h.toLobby();
  assert.equal(h.byId('b')!.calls, 0);
});

test('a wrong pick earns nothing', () => {
  const h = rig();
  playing(h);
  sink(h, 'b');
  h.command({ c: 'back', s: slotOf(h, 'me') }, 'b');
  sink(h, 'me');
  advance(h, 0.1);
  assert.equal(h.rw, slotOf(h, 'c'));
  assert.equal(h.byId('b')!.calls ?? 0, 0);
  assert.equal(calledIt(h.state()), '');
});

test('in teams a pick counts when the boat is on the winning team', () => {
  const h = rig(['me', 'b', 'c', 'd']);
  h.settings.mode = MODE_TEAMS;
  playing(h);
  const mates = h.members.filter((m) => m.team === h.byId('c')!.team && m.id !== 'c').map((m) => m.id);
  const foes = h.members.filter((m) => m.team !== h.byId('c')!.team).map((m) => m.id);
  for (const id of foes) sink(h, id);
  for (const id of foes) h.command({ c: 'back', s: slotOf(h, 'c') }, id);
  advance(h, 0.1);
  assert.equal(h.ph, PH_ROUND_END);
  assert.ok(mates.length === 1);
  for (const id of foes) assert.equal(h.byId(id)!.calls, 1, 'the winning team counts for a pick on any of its boats');
});

test('picks are cleared for the next round and carried to a new host', () => {
  const h = rig();
  h.settings.target = 7;
  playing(h);
  sink(h, 'b');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  const st = h.state();
  const next = new Host('c', { send: () => true, events: () => {}, seed: 9 });
  next.restore(JSON.parse(JSON.stringify(st)), h.snap(), new Set(['me', 'b', 'c']));
  assert.equal(next.backs[slotOf(h, 'b')], slotOf(h, 'c'));
  sink(h, 'me');
  advance(h, 0.1);
  advance(h, 3.5);
  assert.equal(h.ph, PH_COUNTDOWN);
  assert.ok(h.backs.every((v) => v === -1));
});

test('a seat that leaves takes its pick away, and so does a pick of a boat that left', () => {
  const h = rig();
  playing(h);
  sink(h, 'b');
  h.command({ c: 'back', s: slotOf(h, 'c') }, 'b');
  const c = slotOf(h, 'c');
  h.removeHuman('c');
  assert.equal(h.backs.includes(c), false);
});

test('a guest can ask for another match only on the results, and starting clears the asks', () => {
  const h = rig();
  h.settings.target = 3;
  h.command({ c: 'ready', on: true }, 'b');
  assert.equal(h.ready.size, 0);
  playing(h);
  for (const m of h.members) m.wins = 2;
  h.members[0].wins = 3;
  h.win = h.members[0].slot;
  h.ph = PH_MATCH_END;
  h.command({ c: 'ready', on: true }, 'b');
  h.command({ c: 'ready', on: true }, 'bot-nobody');
  assert.deepEqual([...h.ready], [slotOf(h, 'b')]);
  assert.deepEqual(h.state().rdy, [slotOf(h, 'b')]);
  h.command({ c: 'ready', on: false }, 'b');
  assert.equal(h.ready.size, 0);
  h.command({ c: 'ready', on: true }, 'c');
  h.command({ c: 'again' });
  assert.equal(h.ready.size, 0);
});

test('a round decided by the clock says so', () => {
  const h = rig();
  playing(h);
  h.sim.t = 91;
  const v = verdict(0, h.sim, h.members);
  assert.equal(v.over, true);
  assert.equal(v.reason, RR_LIMIT);
  assert.equal(verdict(0, Object.assign(h.sim, { t: 10 }), h.members).over, false);
  assert.match(reasonText(RR_LIMIT, false), /Time ran out/);
  assert.equal(reasonText(RR_LAST, true), 'Last team afloat');
  assert.equal(reasonText(RR_RAFT_LIMIT, false), 'Held the raft the longest');
});

test('match point names whoever is one round short', () => {
  const h = rig();
  h.settings.target = 3;
  h.byId('b')!.wins = 2;
  assert.equal(matchPoint(h.state()), 'B');
  h.byId('c')!.wins = 2;
  assert.equal(matchPoint(h.state()), 'B and C');
  h.byId('me')!.wins = 2;
  assert.equal(matchPoint(h.state()), 'ME, B and 1 more');
  h.settings.mode = MODE_TEAMS;
  h.byId('b')!.team = 1;
  assert.equal(matchPoint(h.state()), 'Navy team');
  h.win = 0;
  assert.equal(matchPoint(h.state()), '');
});

test('the prompt for someone out says what to do and then who they back', () => {
  const h = rig();
  const st = h.state();
  const b = slotOf(h, 'b');
  const c = slotOf(h, 'c');
  assert.equal(outPrompt(st, b, [c, 3], true, false), 'You are out. Tap a boat to back it.');
  assert.equal(outPrompt(st, b, [c, 3], false, true), 'You are watching. Click a boat or press Q to back it.');
  assert.match(outPrompt(st, b, [], true, false), /Watch the rest of the round/);
  st.bk[b] = c;
  assert.equal(outPrompt(st, b, [c, 3], false, false), 'You back C. Click another boat to switch.');
  assert.equal(outPrompt(st, b, [3], true, false), 'C is out. Tap a boat to back another.');
  st.settings.mode = MODE_HILL;
  assert.equal(outPrompt(st, b, [c], true, false), 'You are back in a moment.');
});

test('raft players are never spectators, so a thumb put down while sunk still steers', () => {
  assert.equal(isSpectating(true, MODE_HILL, { late: false }, { alive: false }), false);
  assert.equal(isSpectating(true, 0, { late: false }, { alive: false }), true);
  assert.equal(isSpectating(true, 0, { late: true }, { alive: true }), true);
  assert.equal(isSpectating(true, 0, { late: false }, { alive: true }), false);
  assert.equal(isSpectating(false, 0, { late: false }, { alive: false }), false);
});

test('the pick steps through the boats afloat, round the table', () => {
  assert.equal(nextPick([4, 2, 6], -1), 2);
  assert.equal(nextPick([4, 2, 6], 2), 4);
  assert.equal(nextPick([4, 2, 6], 6), 2);
  assert.equal(nextPick([4, 2, 6], 3), 4);
  assert.equal(nextPick([], 3), -1);
});

test('in teams, match point names every team that is one round short', () => {
  const h = rig(['me', 'b', 'c', 'd']);
  h.settings.mode = MODE_TEAMS;
  h.settings.target = 5;
  h.members.forEach((m, i) => { m.team = i % 2; m.wins = 4; });
  assert.equal(matchPoint(h.state()), 'Gold team and Navy team');
});

test('"everyone wants another" leaves the host out of the count, also after a handover', () => {
  const h = rig();
  const st = h.state();
  const bea = slotOf(h, 'b');
  st.rdy = [bea];
  assert.equal(rematchText(st, 'me', true), 'B wants another match.');
  st.rdy = [bea, slotOf(h, 'c')];
  assert.equal(rematchText(st, 'me', true), 'Everyone wants another match.');
  st.rdy = [bea];
  assert.equal(rematchText(st, 'b', true), '', 'b is host now: c and me are the guests and nobody else asked');
  assert.equal(rematchText(st, 'b', false), 'Only the host starts the next match.');
});

test('a new host drops picks and asks of seats that left, and sinks the old host\'s empty boat', () => {
  const old = rig(['me', 'b', 'c']);
  old.settings.target = 7;
  playing(old);
  sink(old, 'c');
  old.command({ c: 'back', s: slotOf(old, 'me') }, 'c');
  sink(old, 'b');
  old.command({ c: 'back', s: slotOf(old, 'me') }, 'b');
  old.ready.add(slotOf(old, 'me'));
  const st = JSON.parse(JSON.stringify(old.state()));
  const next = new Host('b', { send: () => true, events: () => {}, seed: 9 });
  next.restore(st, old.snap(), new Set(['b', 'c']));
  assert.ok(next.backs.every((v) => v === -1), 'both picks were on the old host, who left');
  assert.equal(next.ready.size, 0);
  assert.equal(next.sim.boats[slotOf(old, 'me')]!.alive, false, 'nobody steers the old host boat');
  next.sim.boats[slotOf(old, 'b')]!.alive = true;
  next.sim.boats[slotOf(old, 'c')]!.alive = true;
  advance(next, 0.1);
  assert.notEqual(next.rw, slotOf(old, 'me'));
});

test('the host who starts the match sends the new phase at once', () => {
  const sent: string[] = [];
  const h = new Host('me', { send: (_to, t) => { sent.push(t); return true; }, events: () => {}, seed: 5 });
  h.settings.bots = BOTS_OFF;
  h.addHuman('me', 'ME');
  h.addHuman('b', 'B');
  sent.length = 0;
  h.command({ c: 'start' });
  const last = JSON.parse(sent[sent.length - 1]);
  assert.equal(last.m, 'st');
  assert.equal(last.ph, PH_COUNTDOWN);
});
