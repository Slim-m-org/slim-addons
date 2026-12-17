import test from 'node:test';
import assert from 'node:assert/strict';
import { Host } from '../src/host.ts';
import { SIM_DT } from '../src/consts.ts';
import { worldOf } from '../src/maps.ts';
import { LEVEL_EASY, LEVEL_HARD, LEVEL_NORMAL } from '../src/botlevel.ts';
import { parseCmd, parseRoster } from '../src/wire.ts';

function lcg(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

interface Scores { shots: number; hits: number; kills: number }
type Peek = { shots: unknown[]; events: Array<{ k: string }> };

// Six bots of one level fight for a few minutes; the host's own shot and event lists are read and emptied as it goes.
function fight(level: number): Scores {
  const out: Scores = { shots: 0, hits: 0, kills: 0 };
  for (const seed of [3, 17, 29]) {
    const host = new Host(worldOf(0), { rnd: lcg(seed), bots: 2, level });
    host.rebalanceBots();
    const peek = host as unknown as Peek;
    for (let i = 0; i < (3 * 60) / SIM_DT; i++) {
      host.step(SIM_DT);
      if (i % 30 !== 0) continue;
      out.shots += peek.shots.length;
      for (const e of peek.events) {
        if (e.k === 'hit') out.hits++;
        else if (e.k === 'kill') out.kills++;
      }
      peek.shots = [];
      peek.events = [];
    }
  }
  return out;
}

test('harder bots hit more of what they shoot and win more fights', () => {
  const [easy, normal, hard] = [LEVEL_EASY, LEVEL_NORMAL, LEVEL_HARD].map(fight);
  const rate = (s: Scores): number => s.hits / s.shots;
  assert.ok(rate(easy) < rate(hard), `hit rate easy ${rate(easy)} hard ${rate(hard)}`);
  assert.ok(rate(normal) < rate(hard), `hit rate normal ${rate(normal)} hard ${rate(hard)}`);
  assert.ok(easy.kills < normal.kills && normal.kills < hard.kills, `kills ${easy.kills} ${normal.kills} ${hard.kills}`);
});

test('the difficulty is a host command that reaches the roster, and normal is the default', () => {
  const host = new Host(worldOf(0), { rnd: lcg(1), bots: 2 });
  assert.equal(host.level, LEVEL_NORMAL);
  assert.equal(parseRoster(JSON.parse(host.buildRoster()))?.dl, undefined);
  host.handleCmd('x', { c: 'level', v: LEVEL_HARD });
  assert.equal(host.level, LEVEL_HARD);
  assert.equal(parseRoster(JSON.parse(host.buildRoster()))?.dl, LEVEL_HARD);
  assert.deepEqual(parseCmd({ t: 'c', c: 'level', v: 2 }), { c: 'level', v: 2 });
  assert.equal(parseCmd({ t: 'c', c: 'level', v: 3 }), null);
});
