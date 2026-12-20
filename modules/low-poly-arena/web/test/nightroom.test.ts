import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Career } from '../src/career.ts';
import { MODES } from '../src/modes.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { NightWatch, type Night } from '../src/survival/nights.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { FakeRoom } from './room.ts';

// A room in the middle of a night, with a watch on every member's page as the real page has it.
function night() {
  const room = new FakeRoom();
  const pages = ['p0', 'p1'].map((name) => room.join(name, false, undefined, `m-${name}`));
  const got: Array<[string, Night]> = [];
  for (const m of pages) {
    const watch = new NightWatch();
    m.session.playing = true;
    m.session.sv.heard = (z) => {
      const n = watch.step(m.session.world.id, z, m.session.mySlot);
      if (n) got.push([m.name, n]);
    };
  }
  const run = (secs: number): void => { for (let i = 0; i < secs * 60; i++) room.step(1 / 60); };
  const game = (): SurvivalGame => {
    const s = svOf(room.host().session.host!);
    s.hurt = () => undefined;
    return s;
  };
  run(2);
  room.choose({ mode: MODES.indexOf(SURVIVAL) });
  run(3);
  return { room, pages, run, game, got };
}

// Makes a host speak like a page from before the clock existed.
function older(host: object): void {
  const h = host as { buildRoster: (...a: unknown[]) => string; buildSnapshot: () => string[] };
  const [roster, shot] = [h.buildRoster.bind(h), h.buildSnapshot.bind(h)];
  const strip = (text: string, at: string): string => {
    const m = JSON.parse(text);
    if (m[at]) {
      delete m[at].rt;
      delete m[at].cr;
    }
    return JSON.stringify(m);
  };
  h.buildRoster = (...a) => strip(roster(...a), 'sv');
  h.buildSnapshot = () => shot().map((t) => strip(t, 'z'));
}

test('a run an older page led for a while has no time, so it leaves no record', () => {
  const { room, pages, run, game, got } = night();
  game().breakMs = 1;
  run(2);
  older(pages[0].session.host!);
  Object.assign(game(), { wave: 10, runSecs: 900 });
  run(3);
  room.leave(pages[0]);
  run(4);
  const sv = game();
  assert.equal(sv.wave, 10);
  Object.assign(sv, { runSecs: 200, won: true });
  sv.finish();
  run(1);
  assert.deepEqual(got, []);
});

test('a host that leaves just after a wave began costs nobody the record', () => {
  for (const gap of [0.2, 0.9]) {
    const { room, pages, run, game, got } = night();
    let sv = game();
    sv.breakMs = 1;
    run(2);
    Object.assign(sv, { wave: 4, foes: [], queue: [] });
    run(1.5);
    sv.breakMs = 1;
    run(gap);
    room.leave(pages[0]);
    run(3);
    sv = game();
    Object.assign(sv, { wave: 10, won: true });
    run(0.5);
    sv.finish();
    run(1);
    assert.deepEqual(got.map(([name, n]) => [name, n.won, n.wave]), [['p1', true, 10]], `left ${gap} s in`);
  }
});

test('somebody who pressed Play and left before the first wave is not part of the team', () => {
  const { room, pages, run, game, got } = night();
  run(1);
  room.leave(pages[1]);
  run(2);
  const sv = game();
  sv.breakMs = 1;
  run(2);
  sv.finish();
  run(1);
  assert.deepEqual(got.map(([name, n]) => [name, n.crew]), [['p0', 1]]);
});

test('a night that could not be saved goes out again while the start screen is up', async () => {
  let refused = 1;
  const held = new Map<string, unknown>();
  const shared = {
    list: async () => [],
    update: async (key: string, change: (old: unknown) => unknown) => {
      if (key === 'nights' && refused-- > 0) throw new Error('busy');
      held.set(key, change(held.get(key)));
    },
  };
  const career = new Career(() => null, () => undefined);
  Object.assign(career, { store: { limits: { shared: true }, shared } });
  career.nights.add({ map: 4, crew: 1, won: true, time: 5000, wave: 10, kills: 300 });
  career.save(1000, true);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(held.has('nights'), false);
  career.refresh(8000);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(held.has('nights'), true);
});
