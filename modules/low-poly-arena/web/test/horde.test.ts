import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, statSync } from 'node:fs';
import { CLIPS, SHEET_FILES } from '../src/sound/clips.ts';
import { FALLBACK } from '../src/sound/aliases.ts';
import { SOUNDS } from '../src/sound/bank.ts';
import { Atmosphere } from '../src/sound/atmosphere.ts';
import { DEATH_RATE, Horde, HEARING, MAX_TALKERS, type Stage } from '../src/sound/horde.ts';
import { KIND_BOSS, KIND_BRUTE, ST_CHASE, ST_DYING, ST_RISE, ST_WALK } from '../src/survival/foes.ts';
import type { FoeView } from '../src/survival/mirror.ts';

const SOUND_DIR = new URL('../assets/sounds/', import.meta.url);

test('the recorded sheets stay inside the byte and memory budgets', () => {
  const files = readdirSync(SOUND_DIR).filter((f) => f.endsWith('.mp3'));
  assert.deepEqual([...files].sort(), [...SHEET_FILES].sort());
  const bytes = files.reduce((n, f) => n + statSync(new URL(f, SOUND_DIR)).size, 0);
  assert.ok(bytes <= 1.2e6, `${bytes} bytes of mp3`);
  let secs = 0;
  const ends = SHEET_FILES.map(() => 0);
  for (const list of Object.values(CLIPS)) for (const [sheet, start, dur] of list) ends[sheet] = Math.max(ends[sheet], start + dur);
  for (const e of ends) secs += e;
  assert.ok(secs * 48000 * 4 <= 40e6, `${secs} s decode to more than 40 MB`);
});

test('every clip lies inside its sheet and every new name has a synth to fall back on', () => {
  for (const [name, list] of Object.entries(CLIPS)) {
    for (const [sheet, start, dur] of list) assert.ok(sheet < SHEET_FILES.length && start >= 0 && dur > 0.05, name);
  }
  const synth = new Set(SOUNDS);
  const loops = ['wind', 'gust', 'hum', 'bed-drone', 'bed-dread', 'bed-horde'];
  for (const name of Object.keys(CLIPS)) {
    if (loops.includes(name)) continue;
    assert.ok(synth.has(name) || synth.has(FALLBACK[name] ?? ''), `${name} would be silent before it is decoded`);
  }
});

test('there are at least six different deaths and the key creature sounds have several takes', () => {
  assert.ok(CLIPS['zm-die'].length >= 6);
  for (const n of ['zm-idle', 'zm-snarl', 'zm-pain', 'zm-run', 'sv-rip', 'foe', 'step-stone', 'step-wood']) assert.ok(CLIPS[n].length >= 3, n);
});

interface Played { name: string; at?: number[]; stopped: boolean; rate?: number }

function stage(): Stage & { played: Played[]; open: boolean } {
  const s = {
    played: [] as Played[],
    open: true,
    position: [0, 1.6, 0] as [number, number, number],
    get voicesOpen() {
      return s.open;
    },
    voice(name: string, o: { at?: number[]; rate?: number }) {
      const p: Played = { name, at: o.at, stopped: false, rate: o.rate };
      s.played.push(p);
      return { src: {} as AudioBufferSourceNode, stop: () => void (p.stopped = true) };
    },
  };
  return s;
}

const foe = (id: number, x: number, over: Partial<FoeView> = {}): FoeView => ({ id, kind: 0, x, y: 0, z: 0, yaw: 0, state: ST_WALK, hp: 1, phase: 0, speed: 0.4, dying: 0, cast: 0, age: 0, ...over });
const seeded = (): (() => number) => {
  let n = 1;
  return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
};
const moans = (st: { played: Played[] }): Played[] => st.played.filter((p) => p.name.startsWith('zm-') || p.name === 'sv-wail');

test('a crowd never has more than the cap speaking, and the nearest speak first', () => {
  const st = stage();
  const h = new Horde(st, () => 'stone', seeded());
  const crowd = Array.from({ length: 30 }, (_, i) => foe(i, 3 + i));
  for (let i = 0; i < 400; i++) {
    h.update(crowd, 0.05);
    assert.ok(h.talking <= MAX_TALKERS, `${h.talking} talking`);
  }
  const heard = moans(st).filter((p) => p.name === 'zm-idle');
  assert.ok(heard.length > 3, 'the crowd should be heard');
  const nearest = Math.min(...heard.map((p) => p.at![0]));
  assert.ok(nearest < 12, `the closest voice is at ${nearest} m`);
  assert.ok(!heard.some((p) => p.at![0] > HEARING + 1), 'nothing past hearing range');
});

test('a creature that dies stops its moan at once, and a closed gate is silent', () => {
  const st = stage();
  const h = new Horde(st, () => 'stone', seeded());
  const one = foe(1, 6);
  for (let i = 0; i < 200 && !moans(st).length; i++) h.update([one], 0.1);
  const first = moans(st)[0];
  assert.ok(first && !first.stopped);
  h.update([{ ...one, state: ST_DYING, hp: 0 }], 0.05);
  assert.ok(first.stopped, 'dying cuts the voice');
  const quiet = stage();
  quiet.open = false;
  const g = new Horde(quiet, () => 'stone', seeded());
  for (let i = 0; i < 300; i++) g.update([foe(1, 5, { state: ST_CHASE })], 0.1);
  assert.equal(quiet.played.length, 0);
});

test('a death event ends the nearest moan and plays a death by kind, big ones slower', () => {
  const st = stage();
  const h = new Horde(st, () => 'stone', seeded());
  const a = foe(1, 5);
  for (let i = 0; i < 200 && !moans(st).length; i++) h.update([a], 0.1);
  const mine = moans(st)[0];
  h.died(0, [5, 1, 0]);
  assert.ok(mine.stopped);
  const deaths = st.played.filter((p) => p.name === 'zm-die');
  assert.equal(deaths.length, 1);
  h.died(KIND_BRUTE, [9, 1, 0]);
  const brute = st.played.filter((p) => p.name === 'zm-die')[1];
  assert.ok(brute.rate! < deaths[0].rate!);
  assert.ok(DEATH_RATE[KIND_BOSS] < DEATH_RATE[KIND_BRUTE]);
});

test('the atmosphere rises with a crowd at the door and falls away in the quiet', () => {
  const calls: Array<[string, number]> = [];
  const room = { position: [0, 1.6, 0] as [number, number, number], bedLevel: (n: string, l: number) => void calls.push([n, l]), play: () => null };
  const a = new Atmosphere(room, seeded());
  const crowd = Array.from({ length: 12 }, (_, i) => foe(i, 6 + i));
  for (let i = 0; i < 120; i++) a.update(4, crowd, 0.1);
  const peak = a.level;
  assert.ok(peak > 0.6, `peaks at ${peak}`);
  for (let i = 0; i < 600; i++) a.update(4, [], 0.1);
  assert.ok(a.level < 0.05, `falls to ${a.level}`);
  const dread = (): number => calls.filter((c) => c[0] === 'bed-dread').at(-1)![1];
  assert.equal(dread(), 0);
});

test('a foe under the ground scratches at the earth, makes no footsteps or moans, and gives a thud and a breath when it is out', () => {
  const st = stage();
  const h = new Horde(st, () => 'stone', seeded());
  const one = foe(1, 6, { state: ST_RISE, rise: 0.3 });
  for (let i = 0; i < 60; i++) h.update([one], 0.05);
  const under = st.played.map((p) => p.name);
  assert.ok(under.filter((n) => n === 'zm-crawl').length >= 2, 'it claws at the earth');
  assert.ok(!under.some((n) => n === 'zm-idle' || n.startsWith('step-')), `${under.join(',')}`);
  const before = st.played.length;
  h.update([{ ...one, state: ST_CHASE, rise: 1 }], 0.05);
  const out = st.played.slice(before).map((p) => p.name).filter((n) => !n.startsWith('step-'));
  assert.deepEqual(out.sort(), ['sv-thud', 'zm-breath']);
});
