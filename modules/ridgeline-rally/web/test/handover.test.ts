import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PHASE_RACING, PHASE_RESULTS } from '../src/consts.ts';
import { Race } from '../src/race.ts';
import { encodeMeta } from '../src/wire.ts';
import type { Session } from '../src/session.ts';
import { Relay, startRace } from './relay.ts';

const lap = (s: Session): number => s.race!.track.length;
const progOf = (s: Session, id: string): number => s.race!.racerOf(id)!.prog;
const hits = (s: Session): Set<number> => (s as unknown as { slickHits: { hit: Set<number> } }).slickHits.hit;

test('a suspended guest that lost its line retakes its kart from the host, not from where it left it', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 12 });
  const page = r.s.get('p1')!;
  r.hide('p1');
  r.run(0.2);
  r.frozen.add('p1');
  r.run(1);
  r.drop('p1');
  r.run(12);
  const host = r.s.get('p0')!;
  const bot = progOf(host, 'p1');
  r.hid.delete('p1');
  page.setHidden(false);
  r.frozen.delete('p1');
  r.run(1);
  r.resume('p1');
  r.run(0.3);
  assert.ok(page.driver.prog >= bot - lap(host) * 0.05, `page ${page.driver.prog.toFixed(0)} m, the bot had taken it to ${bot.toFixed(0)} m`);
});

test('a page that stayed visible and driving keeps its own position when its line returns', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 12 });
  const page = r.s.get('p1')!;
  r.drop('p1');
  r.run(5);
  const before = page.driver.prog;
  r.resume('p1');
  r.run(0.3);
  assert.ok(page.driver.prog >= before, 'it was not set back');
});

test('a host back in a welcome after a drop asks the room and does not overwrite it with its old race', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 2, sec: 0 });
  const old = r.s.get('p0')!;
  const next = r.s.get('p1')!;
  r.run(400, () => old.race!.racers.some((x) => x.prog > 1.75 * lap(old)));
  r.frozen.add('p0');
  r.drop('p0');
  assert.ok(r.run(60, () => next.phase === PHASE_RESULTS), 'the room reached the results without it');
  r.hide('p1');
  r.hide('p2');
  r.hid.delete('p0');
  r.frozen.delete('p0');
  r.resume('p0');
  r.run(2);
  assert.equal(old.isHost, true);
  assert.equal(old.phase, PHASE_RESULTS, 'the old host has not put the room back to racing');
  assert.equal(old.race!.phase, PHASE_RESULTS);
});

test('a forger cannot give a new host a 16-racer game or a made-up one', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Eve'], { bots: 1, laps: 2, sec: 8 });
  const real = r.s.get('p0')!.race!.racers.map((x) => x.id).join();
  const eve = r.s.get('p2')!;
  const answer = eve.onMsg.bind(eve);
  const big = '\u{1F600}';
  const sixteen = Array.from({ length: 16 }, (_, i) => [i, `f${i}`, big.repeat(24), 0, 0, i, 0, -1, 0, -1, -1, 1, 'x']);
  const two = ['p2', 'zz'].map((id, i) => [i, id, id, 0, i, i, 4, -1, 0, -1, -1, 1, '']);
  eve.onMsg = (from, d) => {
    if ((d as { t?: string } | null)?.t !== '?') return answer(from, d);
    r.inject('late', 'p2', { t: 'R', k: 'M', d: { t: 'M', p: 2, tr: 0, l: 9, b: 0, lv: 1, c: 0, q: 1e9, r: sixteen, pe: [], w: [] } });
    r.inject('late', 'p2', { t: 'R', k: 'M', d: { t: 'M', p: 2, tr: 0, l: 5, b: 0, lv: 1, c: 9e8, q: 1e9, r: two, pe: [], w: [] } });
  };
  for (const id of ['p0', 'p1', 'p2']) r.hide(id);
  const late = r.add('late', 'Late');
  r.run(3);
  assert.equal(late.isHost, true);
  assert.equal(late.race!.racers.map((x) => x.id).join(), real, 'the racers are the real ones');
  assert.ok(late.race!.seq < 1e6);
});

test('a name with an emoji at the cut is never split when a second player shares it', () => {
  const name = `${'a'.repeat(17)}\u{1F600}`;
  const race = new Race(1);
  race.join('x1', name);
  race.join('x2', name);
  const json = encodeMeta(race.meta());
  assert.equal(/\\ud[89a-f]/i.test(json), false, 'no half emoji in the meta');
});

test('new slicks after a host change are not ignored by pages that already felt an older one', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { sec: 6 });
  const a = r.s.get('p0')!;
  const c = r.s.get('p2')!;
  a.race!.dropSlick(a.race!.racerOf('p0')!);
  const first = a.race!.slicks.at(-1)!.id;
  hits(c).add(first);
  r.run(3);
  a.race!.slicks.length = 0;
  r.run(0.5);
  r.hide('p0');
  r.run(1);
  const b = r.s.get('p1')!;
  b.race!.dropSlick(b.race!.racerOf('p1')!);
  const second = b.race!.slicks.at(-1)!.id;
  r.run(1);
  assert.ok(!hits(c).has(second), `slick ${second} is still ignored by a page that hit ${first}`);
});

test('someone who reloads while the new host is taking over still gets their kart back', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { sec: 8 });
  r.drop('p0');
  r.run(1);
  r.remove('p2');
  r.run(0.1);
  r.add('p2b', 'Cy');
  r.run(4);
  const b = r.s.get('p1')!;
  assert.ok(b.race!.racerOf('p2b') !== undefined, 'seated in the race');
});

test('a host who leaves after finishing does not stop the others: the finish grace period carries on', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 2, sec: 1 });
  const a = r.s.get('p0')!;
  const b = r.s.get('p1')!;
  const c = r.s.get('p2')!;
  c.autopilot = false;
  c.input = { throttle: 1, steer: 1, drift: false };
  r.run(200, () => b.phase === PHASE_RACING && a.race!.racerOf('p0')!.finishMs >= 0);
  r.run(3);
  r.remove('p0');
  assert.ok(r.run(100, () => b.phase === PHASE_RESULTS), 'the race ends');
});

test('a host suspended for twelve seconds returns as a guest and takes its kart from the new host, not from its stale copy', () => {
  const r = new Relay();
  startRace(r, ['Ann', 'Ben', 'Cy'], { laps: 3, sec: 12 });
  const page = r.s.get('p0')!;
  page.setHidden(true);
  r.yield('p0', true);
  r.frozen.add('p0');
  r.run(12);
  const b = r.s.get('p1')!;
  const bot = progOf(b, 'p0');
  r.drop('p0');
  r.discard('p0');
  r.hid.delete('p0');
  r.frozen.delete('p0');
  page.setHidden(false);
  r.run(1);
  r.resume('p0');
  r.run(0.5);
  assert.ok(progOf(b, 'p0') >= bot - 1, 'the host kept counting from where the bot had it');
  assert.ok(Math.hypot(page.driver.k.x - b.race!.racerOf('p0')!.k.x, page.driver.k.z - b.race!.racerOf('p0')!.k.z) < 80, 'the page is back with that kart');
});
