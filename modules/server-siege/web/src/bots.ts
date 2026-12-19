import * as C from './consts.ts';
import { TOWERS, canUpgrade, statsOf } from './content.ts';
import { COLS, ROWS } from './consts.ts';
import { cellFree, posAt } from './levels.ts';
import type { Level } from './levels.ts';
import type { Sim } from './sim.ts';

export interface Plan {
  name: string;
  kinds: number[];
  paths: Record<number, Array<0 | 1>>;
  pace: number;
  // How far from the best spot a placement may stray, 0 to 1.
  jitter?: number;
}

// The upgrade order a sensible player picks for each tower; the first path listed gets its tiers first.
export const BEST: Record<number, Array<0 | 1>> = {
  0: [0, 0, 1, 0, 1], 1: [0, 1, 0, 1, 0], 2: [0, 0, 0, 1, 1], 3: [0, 0, 1, 0, 1], 4: [0, 0, 1, 1, 0], 5: [0, 0, 1, 1, 0], 6: [1, 0, 1, 0, 1], 7: [1, 0, 0, 1, 0],
};

const mono = (k: number): Plan => ({ name: `only ${TOWERS[k].key}`, kinds: [k], paths: BEST, pace: 0.55 });
export const MONO_PLANS: Plan[] = TOWERS.map((t) => mono(t.id));
export const MIXED: Plan = { name: 'mixed', kinds: [0, 7, 1, 2, 4, 5, 1, 6, 0, 7], paths: BEST, pace: 0.52 };
export const EXPERT: Plan = { name: 'expert', kinds: [0, 7, 4, 1, 5, 2, 6, 1, 0, 7], paths: BEST, pace: 0.4 };
export const HEAVY: Plan = { name: 'few strong', kinds: [1, 4, 5, 2], paths: BEST, pace: 0.3 };
export const ALLIES: Plan[] = [MIXED, EXPERT, { ...MIXED, name: 'mixed b', kinds: [7, 0, 3, 2, 5, 5, 6] }];

const cache = new Map<string, number[]>();

// How many points of the road a tower on each cell could reach.
export function coverage(lv: Level, range: number, air: boolean, airOnly: boolean): number[] {
  const key = `${lv.id}:${range.toFixed(2)}:${air}:${airOnly}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pts: Array<{ x: number; y: number }> = [];
  const routes = airOnly ? [lv.air] : air ? [...lv.routes, lv.air] : lv.routes;
  for (const r of routes) for (let d = 0; d < r.len; d += 0.5) pts.push(posAt(r, d));
  const out = new Array<number>(COLS * ROWS).fill(0);
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (!cellFree(lv, cx, cy)) continue;
      let n = 0;
      for (const p of pts) if (Math.hypot(p.x - cx - 0.5, p.y - cy - 0.5) <= range) n++;
      out[cy * COLS + cx] = n;
    }
  }
  cache.set(key, out);
  return out;
}

export function bestCell(s: Sim, kind: number, airOnly = false, jitter = 0): [number, number] | null {
  const def = TOWERS[kind];
  const st = statsOf(kind, 0, 0);
  const full = statsOf(kind, def.up[0].length, 2);
  const range = Math.max(st.range, def.attack === 'lob' ? st.range : full.range * 0.8);
  const cov = coverage(s.level, range, st.air > 0, airOnly);
  let best: [number, number] | null = null;
  let bv = -1;
  for (let cy = 0; cy < ROWS; cy++) {
    for (let cx = 0; cx < COLS; cx++) {
      if (!cellFree(s.level, cx, cy) || s.at(cx, cy)) continue;
      let v = def.attack === 'support' ? 0 : cov[cy * COLS + cx];
      if (def.attack === 'support') for (const t of s.towers) if (t.kind !== 3 && Math.hypot(t.x - cx - 0.5, t.y - cy - 0.5) <= range) v += 6;
      v = v * (1 - jitter * s.rng()) + s.rng() * 0.5;
      if (v > bv) { bv = v; best = [cx, cy]; }
    }
  }
  return bv > 0.4 ? best : null;
}

export interface Mind { n: number; wait: number }
export const newMind = (): Mind => ({ n: 0, wait: 0 });

const canHitAir = (kind: number): boolean => TOWERS[kind].attack !== 'support' && statsOf(kind, 0, 0).air > 0;

// How many decisions (half a second each) a bot saves for a planned tower before it buys something cheaper.
const PATIENCE = 160;
// A bot only saves for a tower this close to affordable; further off, the money goes into upgrades now.
const SAVE_REACH = 140;

const want = (wave: number, pace: number): number => Math.min(C.MAX_TOWERS, 3 + Math.floor((wave + 1) * pace * 1.2));

// One decision: buy the next tower, or put money into the weakest one. Returns what it did.
export function think(s: Sim, slot: number, plan: Plan, mind: Mind): string {
  const mine = s.towers.filter((t) => t.slot === slot);
  const money = s.players[slot].money;
  const jitter = plan.jitter ?? 0;
  const airHave = mine.filter((t) => canHitAir(t.kind)).length;
  const airWant = s.wave >= 18 ? 3 : s.wave >= 4 ? 1 : 0;
  const airKinds = plan.kinds.filter(canHitAir);
  if (airKinds.length > 0 && airHave < airWant) {
    const kind = airKinds[airHave % airKinds.length];
    const cell = money >= s.priceFor(slot, kind) ? bestCell(s, kind, s.wave >= 18, jitter) : null;
    if (cell && s.place(slot, kind, cell[0], cell[1]).ok) return 'buy';
  }
  if (mine.length < want(s.wave, plan.pace)) {
    // Early on any planned tower that is affordable will do; later the crew saves for the next one in the plan.
    const patient = plan.kinds.length > 1;
    for (let i = 0; i < plan.kinds.length; i++) {
      const kind = plan.kinds[(mind.n + i) % plan.kinds.length];
      if (money < s.priceFor(slot, kind)) {
        if (patient && i === 0 && money + SAVE_REACH + 12 * s.wave >= s.priceFor(slot, kind) && ++mind.wait < PATIENCE) return 'save';
        continue;
      }
      const cell = bestCell(s, kind, false, jitter);
      if (!cell) continue;
      const r = s.place(slot, kind, cell[0], cell[1]);
      if (r.ok) { mind.n += i + 1; mind.wait = 0; return 'buy'; }
    }
  }
  const order = [...mine].sort((a, b) => a.a + a.b - (b.a + b.b) || a.id - b.id);
  for (const t of order) {
    const seq = plan.paths[t.kind] ?? [0, 1];
    const path = seq[Math.min(t.a + t.b, seq.length - 1)];
    const pick = canUpgrade(t.a, t.b, path) ? path : ((1 - path) as 0 | 1);
    const cost = s.upgradeCost(t, pick);
    if (cost === null) continue;
    if (money < cost) return 'save';
    s.upgrade(slot, t.id, pick);
    return 'up';
  }
  return 'idle';
}
