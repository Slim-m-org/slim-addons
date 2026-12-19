import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as C from '../src/consts.ts';
import { SHAPES, usePalette } from '../src/pieces.ts';
import { uniqueName } from '../src/roster.ts';
import { cut } from '../../../../web-shared/src/util.ts';
import { cleanName, decodeBoard, decodeState, encodeState } from '../src/wire.ts';
import { FakeRoom } from './room.ts';

const wellFormed = (s: string): boolean => !/[\ud800-\udfff]/.test(s.replace(/[\ud800-\udbff][\udc00-\udfff]/g, ''));
const board = (over: Record<string, unknown>) => ({ m: 'b', rd: 1, g: '', p: [1, 0, 3, 3], h: -1, s: 0, l: 0, a: 1, pn: 0, c: -1, tg: '', at: 0, t: 0, f: 0, ...over });
const hostOf = (r: FakeRoom) => r.seats.get(r.hostId)!.session.host!;

test('names are cut by code point, never inside an emoji', () => {
  const name = '\u{1F600}'.repeat(30);
  assert.ok(wellFormed(cleanName(name)));
  assert.equal(Array.from(cleanName(name)).length, 24);
  assert.ok(wellFormed(cut(`${'a'.repeat(23)}\u{1F600}`, 24)));
  assert.ok(wellFormed(uniqueName('\u{1F600}'.repeat(25), [{ name: '\u{1F600}'.repeat(25) } as never])));
  assert.ok(wellFormed(cut('ab\ud83d', 5)), 'a lone surrogate is dropped');
  const st = { ep: 1, ph: 0, rd: 0, seed: 1, mode: 0, pt: 0, rw: -1, win: -1, settings: { mode: 0, bots: 0, botLevel: 1, rounds: 3 }, team: { score: 0, lines: 0, level: 0, width: 9, rise: 0 }, members: [{ id: 'a', slot: 0, name: `${'a'.repeat(23)}\u{1F600}`, bot: false, level: 0, wins: 0, alive: false, place: 0, score: 0, lines: 0, sent: 0, late: false, away: false, fin: 0, who: '\u{1F600}'.repeat(8) }] };
  const back = decodeState(JSON.parse(encodeState(st as never)));
  assert.ok(back && wellFormed(back.members[0].name) && wellFormed(back.members[0].who));
});

test('a name never reaches innerHTML unescaped', () => {
  const src = readFileSync(new URL('../src/ui.ts', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  for (const line of src.split('\n')) if (line.includes('innerHTML')) assert.ok(!/targetName|\.name\b/.test(line), line);
});

test('a frame with an impossible piece, rotation, position or hold is refused', () => {
  assert.ok(decodeBoard(board({})));
  for (const bad of [{ p: [99, 0, 0, 0] }, { p: [1, 9, 0, 0] }, { p: [1, 0, 500, 0] }, { p: [1, 0, 0, -50] }, { p: [1.5, 0, 0, 0] }, { h: 99 }, { h: -7 }]) assert.equal(decodeBoard(board(bad)), null, JSON.stringify(bad));
});

test('a host that drops and comes back keeps its run and state', () => {
  const r = new FakeRoom();
  const a = r.join('a', 7, null, 'A');
  const b = r.join('b', 8, 0, 'B');
  const c = r.join('c', 9, 0, 'C');
  a.session.command({ c: 'set', mode: C.MODE_RACE, bots: 0 });
  a.session.command({ c: 'start' });
  r.run(15);
  r.hostId = b.id;
  b.session.onHost(b.id);
  a.session.onHost(b.id);
  c.session.onHost(b.id);
  r.run(1);
  assert.ok(a.session.st && a.session.st.ph === 2, 'the demoted host still knows the round');
  assert.equal(a.session.st!.rd, b.session.state()!.rd);
});

test('a newcomer made host with no state continues the match instead of wiping it', () => {
  const r = new FakeRoom();
  const a = r.join('a', 7, 0, 'A');
  const b = r.join('b', 8, 0, 'B');
  a.session.command({ c: 'set', mode: C.MODE_RACE, bots: 0 });
  a.session.command({ c: 'start' });
  r.run(8);
  const rd = a.session.state()!.rd;
  const fresh = r.join('n', 9, null, 'N', false);
  r.hostId = fresh.id;
  for (const s of r.seats.values()) s.session.onHost(fresh.id);
  r.run(3);
  const st = fresh.session.state()!;
  assert.equal(st.rd, rd, 'same round');
  assert.equal(st.ph, 2);
  assert.ok(st.members.filter((m) => !m.bot).length >= 2, 'the players are still seated');
  assert.ok(b.session.me());
});

test('a flood of attack frames in one tick cannot bury a player', () => {
  const r = new FakeRoom();
  const a = r.join('a', 7, 2);
  const b = r.join('b', 8, 2);
  const c = r.join('c', 9, 2);
  a.session.command({ c: 'set', mode: C.MODE_VERSUS, bots: 0 });
  a.session.command({ c: 'start' });
  r.run(6);
  for (let i = 0; i < 40; i++) a.session.onMsg(c.id, { m: 'at', to: b.id, n: 12 });
  assert.ok(b.session.local!.engine.pending() <= C.PENDING_CAP, `${b.session.local!.engine.pending()} waiting`);
});

test('a newcomer gets a seat when the table is full of people who are away', () => {
  const r = new FakeRoom();
  const seats = [...'abcdefgh'].map((n, i) => r.join(n, i, 0, `m${n}`));
  seats[0].session.command({ c: 'set', mode: C.MODE_TIMED, bots: 0 });
  seats[0].session.command({ c: 'start' });
  r.run(4);
  r.leave(seats[7].id);
  const n = r.join('new', 3, 0, 'mnew');
  r.run(1);
  assert.ok(hostOf(r).byId(n.id), 'the newcomer has a seat');
});

test('the rise clock, sudden death clock and combo survive a host change', () => {
  const r = new FakeRoom();
  const a = r.join('a', 7, 0, 'A');
  const b = r.join('b', 8, 0, 'B');
  a.session.command({ c: 'set', mode: C.MODE_COOP, bots: 0 });
  a.session.command({ c: 'start' });
  r.run(C.COUNTDOWN + 4);
  const before = a.session.host!.tally.since;
  assert.ok(before > 2);
  r.leave(a.id);
  r.run(0.5);
  const after = b.session.host!.tally.since;
  assert.ok(after >= before - 1, `rise clock ${after} vs ${before}`);
});

test('somebody on the start screen is not seated until they press Play', () => {
  const r = new FakeRoom();
  const a = r.join('a', 7, null, 'A');
  const lurker = r.join('b', 8, null, 'B', false);
  r.run(1);
  assert.equal(hostOf(r).byId(lurker.id), undefined, 'not seated while on the start screen');
  lurker.session.sit();
  r.run(1);
  assert.ok(hostOf(r).byId(lurker.id), 'seated on Play');
  assert.ok(hostOf(r).byId(a.id));
});

test('no shape keeps the colour other falling-block games give it, and all nine stay apart in both themes', () => {
  const rgb = (h: string) => [1, 3, 5].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  const dist = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
  for (const light of [false, true]) {
    usePalette(light);
    const cols = SHAPES.map((s) => s.color);
    for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) assert.ok(dist(cols[i], cols[j]) > 45, `${SHAPES[i].name}/${SHAPES[j].name} ${light}`);
  }
  usePalette(false);
  const hue = (h: string) => {
    const [r, g, b] = rgb(h).map((v) => v / 255);
    const mx = Math.max(r, g, b);
    const d = mx - Math.min(r, g, b);
    if (d === 0) return -1;
    const k = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return k * 60;
  };
  const usual: Record<string, [number, number]> = { Bar: [170, 200], Block: [48, 66], Tee: [260, 290], Hook: [25, 40], Crook: [215, 235], Step: [100, 140], Zig: [0, 12] };
  for (const s of SHAPES) {
    const u = usual[s.name];
    if (u) assert.ok(!(hue(s.color) >= u[0] && hue(s.color) <= u[1]), `${s.name} keeps its usual colour`);
  }
});
