import test from 'node:test';
import assert from 'node:assert/strict';
import { HitFeel, type HitStage } from '../src/hitfeel.ts';
import { Session, type SessionFx } from '../src/session.ts';
import type { HitInfo } from '../src/session.ts';

function stage() {
  const log: string[] = [];
  let t = 1000;
  const s: HitStage = {
    marker: (shape, guess) => log.push(`marker:${shape}${guess ? ':guess' : ''}`),
    cue: (name) => log.push(`cue:${name}`),
    burst: (_at, hex) => log.push(`burst:${hex.toString(16)}`),
    flinch: (slot) => log.push(`flinch:${slot}`),
    chest: () => [1, 1, 1],
    now: () => t,
  };
  return { log, feel: new HitFeel(s), advance: (ms: number) => void (t += ms) };
}

const info = (over: Partial<HitInfo> = {}): HitInfo => ({ victim: 3, foe: false, armored: false, ...over });

test('a guess draws a thin marker and makes no confirming sound or burst', () => {
  const { log, feel } = stage();
  feel.predicted([1, 1, 1], 3, false);
  assert.deepEqual(log, ['marker:body:guess']);
});

test('each kind of confirmed hit has its own marker, sound and burst colour', () => {
  const seen = new Map<string, string>();
  for (const [name, head, kill, over] of [['body', false, false, {}], ['head', true, false, {}], ['armor', false, false, { armored: true }], ['foe', false, false, { foe: true }], ['kill', true, true, {}]] as const) {
    const { log, feel } = stage();
    feel.confirmed(head, kill, info(over));
    const marker = log.find((l) => l.startsWith('marker'))!;
    assert.ok(!marker.endsWith('guess'));
    seen.set(name, log.filter((l) => !l.startsWith('flinch')).join(' '));
  }
  assert.equal(new Set(seen.values()).size, 5, [...seen.values()].join(' | '));
});

test('a hit on a person flinches them and a hit on a foe does not', () => {
  const a = stage();
  a.feel.confirmed(false, false, info());
  assert.ok(a.log.includes('flinch:3'));
  const b = stage();
  b.feel.confirmed(false, false, info({ foe: true }));
  assert.ok(!b.log.some((l) => l.startsWith('flinch')));
});

test('a confirmation bursts where the guess was, but only for the same victim and only for a short while', () => {
  const at: number[][] = [];
  let t = 0;
  const feel = new HitFeel({ marker: () => undefined, cue: () => undefined, burst: (p) => at.push(p), flinch: () => undefined, chest: () => [9, 9, 9], now: () => t });
  feel.predicted([1, 2, 3], 3, false);
  t = 200;
  feel.confirmed(false, false, info());
  feel.predicted([1, 2, 3], 3, false);
  feel.confirmed(false, false, info({ victim: 5 }));
  feel.predicted([1, 2, 3], 3, false);
  t = 5000;
  feel.confirmed(false, false, info());
  assert.deepEqual(at, [[1, 2, 3], [9, 9, 9], [9, 9, 9]]);
});

// The page learns what was hit from the host's events alone.
function seat(fx: SessionFx): Session {
  const s = new Session({ transport: { send: () => true }, fx });
  s.onWelcome({ you: 'me', host: 'h', peers: [{ id: 'me', name: 'Me' }, { id: 'h', name: 'Host' }] });
  s.onMsg('h', { t: 'r', k: 1, s: [[0, 0, 'me'], [1, 0, 'h']], m: [0, 300000, 1], pt: [], x: 0, o: [0, 0, 0] });
  return s;
}

const ent = (slot: number, hp = 100): number[] => [slot, 0, 0, 0, 0, 0, 1, hp, 0, 0, 0, 1, 0];
let k = 1;
const frame = (T: number, ev: number[][], ks: number[][] = []): Record<string, unknown> => ({ t: 'w', k: k++, T, part: 0, parts: 1, e: [ent(0), ent(1)], ev, sh: [], pk: 0xffffffff, m: [0, 300000, 1], ks });

test('the session tells the page who was hit, whether it was a foe, and whether armour was up', () => {
  const got: Array<{ head: boolean; kill: boolean; info: HitInfo }> = [];
  const s = seat({ hitMarker: (head, kill, i) => got.push({ head, kill, info: i }) });
  s.onMsg('h', frame(1000, [[2, 0, 1, 14, 0]]));
  s.onMsg('h', frame(1100, [[2, 0, 1, 14, 1]], [[1, 0, 0, 0, 40]]));
  s.onMsg('h', frame(1200, [[2, 0, 0, 14, 0]]));
  s.onMsg('h', frame(1300, [[2, 0, 1, 90, 1], [1, 0, 1, 0, 1]]));
  assert.deepEqual(got.map((g) => [g.info.victim, g.info.foe, g.info.armored, g.head, g.kill]), [
    [1, false, false, false, false],
    [1, false, true, true, false],
    [0, true, false, false, false],
    [1, false, false, true, true],
  ]);
});

test('a hit on someone else is never shown as yours', () => {
  const got: unknown[] = [];
  const s = seat({ hitMarker: () => got.push(1) });
  s.onMsg('h', frame(1000, [[2, 1, 0, 14, 0]]));
  assert.equal(got.length, 0);
});
