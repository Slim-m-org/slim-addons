// Plays many scripted runs of Long Night and prints how far each got: node --experimental-transform-types test/nightsim.ts [players] [runs] [maxMinutes]
import { NIGHT_MAP } from './nightmap.ts';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { FOES, KIND_NAMES } from '../src/survival/foes.ts';
import { svOf } from '../src/survival/game.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { MODES } from '../src/modes.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand } from './survivalbot.ts';

export interface SimResult { longest: number; longestWave: number; wave: number; secs: number; won: boolean; kills: number; hurt: number[]; doors: number; grid: number; owned: number }

const bits = (n: number): number => n.toString(2).split('1').length - 1;

export function playRun(players: number, seed: number, maxSecs: number): SimResult {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const hands = Array.from({ length: players }, (_, i) => new Hand(h, `p${i}`, `P${i}`));
  h.setMode(MODES.indexOf(SURVIVAL), NIGHT_MAP);
  for (const hand of hands) hand.send(64);
  const sv = svOf(h);
  const hurt = FOES.map(() => 0);
  const hit = sv.hurt.bind(sv);
  sv.hurt = (slot, amount, from) => {
    hurt[from.kind] += amount;
    hit(slot, amount, from);
  };
  let acc = 0;
  let over = false;
  let waveAt = 0;
  let seenWave = -1;
  let longest = 0;
  let longestWave = 0;
  const stopAt = Number(process.env.STOP_WAVE ?? 0);
  for (let i = 0; i < maxSecs / SIM_DT; i++) {
    acc += SIM_DT;
    if (acc >= 0.05) {
      for (const hand of hands) hand.tick(acc);
      acc = 0;
    }
    h.step(SIM_DT);
    if (sv.wave !== seenWave) { seenWave = sv.wave; waveAt = h.t; }
    if (h.t - waveAt > longest) { longest = h.t - waveAt; longestWave = sv.wave; }
    if (sv.runOver() || (stopAt > 0 && sv.wave >= stopAt)) { over = true; break; }
  }
  if (!over) console.log(`stuck: wave ${sv.wave} phase ${sv.phase} queue ${sv.queue.length} breakMs ${Math.round(sv.breakMs)} foes ${sv.foes.map((f) => `${f.kind}:s${f.state}@${f.body.x.toFixed(1)},${f.body.y.toFixed(1)},${f.body.z.toFixed(1)} op${f.op} lost${f.lost.toFixed(0)}`).join(' | ')} players ${[...sv.players.values()].map((p) => `st${p.st} lives${p.lives}`).join(',')}`);
  const first = [...sv.players.values()][0];
  return { longest: Math.round(longest / 1000), longestWave, wave: sv.wave, secs: Math.round(h.t / 1000), won: sv.won, kills: sv.kills, hurt, doors: bits(sv.doors), grid: sv.grid, owned: bits(first?.owned ?? 0) };
}

if (process.argv[1]?.endsWith('nightsim.ts')) {
  const players = Number(process.argv[2] ?? 1);
  const runs = Number(process.argv[3] ?? 8);
  const maxSecs = Number(process.argv[4] ?? 30) * 60;
  const out: SimResult[] = [];
  for (let s = 1; s <= runs; s++) out.push(playRun(players, Number(process.env.SEED0 ?? 0) + s * 101, maxSecs));
  const avg = (f: (r: SimResult) => number): number => Math.round((out.reduce((a, r) => a + f(r), 0) / out.length) * 10) / 10;
  const total = FOES.map((_, k) => Math.round(out.reduce((a, r) => a + r.hurt[k], 0) / out.length));
  console.log(`damage per run by kind: ${total.map((n, k) => `${KIND_NAMES[k]} ${n}`).join(', ')}`);
  console.log(`doors open at the end: ${out.map((r) => r.doors).join(',')}; generator/lamp: ${out.map((r) => r.grid).join(',')}; weapons: ${out.map((r) => r.owned).join(',')}`);
  console.log(`${players}p x${runs}: wave avg ${avg((r) => r.wave)} (${out.map((r) => r.wave).join(',')}), minutes avg ${avg((r) => r.secs / 60)} (${out.map((r) => Math.round(r.secs / 60)).join(',')}), wins ${out.filter((r) => r.won).length}`);
}
