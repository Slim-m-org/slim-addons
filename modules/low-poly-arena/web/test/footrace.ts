// Measures how foes get about: time stuck, path length against the ideal, and time blocked by one another.
// node --experimental-transform-types test/footrace.ts   prints the table the pathfinding notes quote.
import { NIGHT_MAP } from './nightmap.ts';
import { OPENINGS } from '../src/survival/layout.ts';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { ST_CHASE, ST_DYING } from '../src/survival/foes.ts';
import { svOf, type SurvivalGame } from '../src/survival/game.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { findRoute, nodeAt, stationNav } from '../src/survival/nav.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand } from './survivalbot.ts';

export interface FoeRace { id: number; ideal: number; walked: number; stuck: number; blocked: number; arrived: number; at: string }
export interface RaceReport { foes: number; arrived: number; worstStuck: number; meanStuck: number; meanRatio: number; worstRatio: number; blocked: number; secs: number; where: string }

export interface Scenario { name: string; target: [number, number, number]; spawns: Array<[number, number]>; kind?: number }

const STUCK_SPEED = 0.25;

function routeLength(sv: SurvivalGame, from: [number, number], to: [number, number, number]): number {
  const nav = stationNav();
  const route = findRoute(nav, nodeAt(nav, from[0], from[1]), nodeAt(nav, to[0], to[2], to[1]), sv.gates);
  let len = 0;
  for (let i = 1; i < route.length; i++) len += Math.hypot(nav.nodes[route[i]].x - nav.nodes[route[i - 1]].x, nav.nodes[route[i]].z - nav.nodes[route[i - 1]].z);
  return len;
}

// Foes come in at the opening nearest where they appear, as they do in play.
function nearestOpening(x: number, z: number): number {
  return OPENINGS.reduce((best, o) => (Math.hypot(o.x - x, o.z - z) < Math.hypot(OPENINGS[best].x - x, OPENINGS[best].z - z) ? o.id : best), 0);
}

// A lone player stands still at the target, cannot be hurt, and every foe starts chasing from its own spot.
export function race(s: Scenario, seed = 7, maxSecs = 90, open = true, map = NIGHT_MAP): RaceReport {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P0');
  h.setMode(MODES.indexOf(SURVIVAL), map);
  hand.send(64);
  for (let i = 0; i < 20; i++) h.step(SIM_DT);
  const sv = svOf(h);
  if (open) {
    sv.doors = (1 << 30) - 1;
    sv.boards.fill(0);
    sv.applyWorld();
  }
  const e = hand.ent;
  e.body.x = s.target[0];
  e.body.y = s.target[1];
  e.body.z = s.target[2];
  e.protectUntil = Infinity;
  sv.breakMs = 1e9;
  const racers = new Map<number, FoeRace & { px: number; pz: number; win: number; wx: number; wz: number }>();
  for (const [x, z] of s.spawns) {
    const f = sv.spawnFoe(s.kind ?? 0, nearestOpening(x, z), [x, z], true);
    if (!f) continue;
    racers.set(f.id, { id: f.id, ideal: routeLength(sv, [x, z], s.target), walked: 0, stuck: 0, blocked: 0, arrived: -1, at: '', px: x, pz: z, win: 0, wx: x, wz: z });
  }
  let t = 0;
  while (t < maxSecs) {
    h.step(SIM_DT);
    t += SIM_DT;
    for (const f of sv.foes) {
      const r = racers.get(f.id);
      if (!r || r.arrived >= 0 || f.state === ST_DYING) continue;
      r.walked += Math.hypot(f.body.x - r.px, f.body.z - r.pz);
      r.px = f.body.x;
      r.pz = f.body.z;
      const left = Math.hypot(f.body.x - s.target[0], f.body.z - s.target[2]);
      if (left < 2.2) {
        r.arrived = t;
        continue;
      }
      r.win += SIM_DT;
      if (r.win >= 0.5) {
        const moved = Math.hypot(f.body.x - r.wx, f.body.z - r.wz) / r.win;
        if (moved < STUCK_SPEED && f.state === ST_CHASE) {
          r.stuck += r.win;
          r.at = `${f.body.x.toFixed(1)},${f.body.y.toFixed(1)},${f.body.z.toFixed(1)}`;
          if (sv.foes.some((o) => o !== f && o.state !== ST_DYING && Math.hypot(o.body.x - f.body.x, o.body.z - f.body.z) < 1.0)) r.blocked += r.win;
        }
        r.win = 0;
        r.wx = f.body.x;
        r.wz = f.body.z;
      }
    }
    if ([...racers.values()].every((r) => r.arrived >= 0)) break;
  }
  const all = [...racers.values()];
  const arrived = all.filter((r) => r.arrived >= 0);
  const ratios = arrived.map((r) => r.walked / Math.max(1, r.ideal));
  const sum = (a: number[]): number => a.reduce((x, y) => x + y, 0);
  return {
    foes: all.length, arrived: arrived.length, worstStuck: Math.max(0, ...all.map((r) => r.stuck)), meanStuck: sum(all.map((r) => r.stuck)) / Math.max(1, all.length),
    meanRatio: sum(ratios) / Math.max(1, ratios.length), worstRatio: Math.max(0, ...ratios), blocked: sum(all.map((r) => r.blocked)), secs: t, where: all.sort((a, b) => b.stuck - a.stuck)[0]?.at ?? '',
  };
}

export const fmt = (name: string, r: RaceReport): string =>
  `${name.padEnd(26)} arrived ${r.arrived}/${r.foes}  stuck worst ${r.worstStuck.toFixed(1)}s mean ${r.meanStuck.toFixed(2)}s  blocked ${r.blocked.toFixed(1)}s  path/ideal mean ${r.meanRatio.toFixed(2)} worst ${r.worstRatio.toFixed(2)}  ${r.secs.toFixed(0)}s`;

export async function main(scenarios: Scenario[]): Promise<void> {
  for (const s of scenarios) {
    const r = race(s);
    console.log(fmt(s.name, r));
    if (r.worstStuck > 3 && r.where) console.log(`    worst stuck near ${r.where}`);
  }
}
