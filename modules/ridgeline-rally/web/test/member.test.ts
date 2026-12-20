import assert from 'node:assert/strict';
import { cleanName } from '../src/util.ts';
import { encodeMeta, parseMeta } from '../src/wire.ts';
import { test } from 'node:test';
import { adopt } from '../src/adopt.ts';
import { Race } from '../src/race.ts';

function started(members: Array<string | undefined>, names: string[]): Race {
  const race = new Race(7);
  race.setBots(0);
  names.forEach((n, i) => race.join(`id${i}`, n, -1, members[i]));
  assert.equal(race.start(), true);
  return race;
}

const seatOf = (race: Race, id: string): number => race.racerOf(id)?.slot ?? -1;

test('two people called Ada are told apart on every screen', () => {
  const race = started(['m-one', 'm-two'], ['Ada', 'Ada']);
  const names = race.racers.map((r) => r.name);
  assert.equal(new Set(names).size, 2, names.join());
  assert.deepEqual(race.meta().people.map((p) => p.name), names);
});

for (const order of [[0, 1], [1, 0]]) {
  test(`both Adas reload, back in order ${order}: each gets their own kart`, () => {
    const race = started(['m-one', 'm-two'], ['Ada', 'Ada']);
    const own = [seatOf(race, 'id0'), seatOf(race, 'id1')];
    race.leave('id0');
    race.leave('id1');
    for (const i of order) race.join(`new${i}`, 'Ada', -1, i === 0 ? 'm-one' : 'm-two');
    assert.equal(seatOf(race, 'new0'), own[0]);
    assert.equal(seatOf(race, 'new1'), own[1]);
  });
}

test('a new Ada never takes the seat of an Ada who is away while she is not that person', () => {
  const race = started(['m-one', 'm-two'], ['Ada', 'Ada']);
  const away = seatOf(race, 'id0');
  race.leave('id0');
  race.join('fresh', 'Ada', -1, 'm-three');
  assert.notEqual(seatOf(race, 'fresh'), away);
  assert.ok(race.racerOf('fresh') === undefined);
});

test('a reload after the host changed still finds the right seat', () => {
  const race = started(['m-one', 'm-two', 'm-three'], ['Ada', 'Ada', 'Bo']);
  const own = seatOf(race, 'id1');
  race.leave('id1');
  const meta = JSON.parse(JSON.stringify(race.meta()));
  const next = adopt(meta, null, new Set(['id0', 'id2']), 1000, new Map([['id0', 'Ada'], ['id2', 'Bo']]), new Map([['id0', 'm-one'], ['id2', 'm-three']]));
  next.join('back', 'Ada', -1, 'm-two');
  assert.equal(seatOf(next, 'back'), own);
});

test('an older relay without a member key: one away Ada gets her seat back, two are not guessed', () => {
  const one = started([undefined, undefined], ['Ada', 'Bo']);
  const seat = seatOf(one, 'id0');
  one.leave('id0');
  one.join('again', 'Ada');
  assert.equal(seatOf(one, 'again'), seat);

  const two = started([undefined, undefined], ['Ada', 'Ada']);
  two.leave('id0');
  two.leave('id1');
  two.join('x', 'Ada');
  assert.ok(two.racerOf('x') === undefined, 'two away seats with one name: a fresh seat');

  const present = started([undefined, undefined], ['Ada', 'Bo']);
  present.leave('id0');
  present.join('other', 'Bo');
  present.join('ada2', 'Ada');
  assert.ok(present.racerOf('ada2'), 'the one away Ada is taken back');
});

test('names are cut by code point, so an emoji is never split and the frame stays valid JSON', () => {
  const face = '\u{1F600}';
  const name = cleanName(`${'a'.repeat(17)}${face}${face}`);
  assert.equal([...name].length, 18);
  assert.equal(name.endsWith(face), true);
  assert.equal(/\\ud[89a-f]/i.test(JSON.stringify(name)), false);
  const lone = cleanName(`ab\ud83d`);
  assert.equal(lone, 'ab');
  const meta = parseMeta(JSON.parse(encodeMeta({ phase: 0, track: 0, laps: 3, bots: 0, level: 1, clock: 0, top: 46, seq: 1, racers: [], people: [{ id: 'x', name: `${'b'.repeat(24)}${face}`, color: 0, member: '', ver: 2 }], watchers: [] })));
  assert.equal(meta?.people[0].name, 'b'.repeat(24));
});
