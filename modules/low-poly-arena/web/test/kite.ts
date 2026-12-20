// Measures how a chase looks: a player runs laps and the foes behind are watched for weaving, slowing and standing.
// node --experimental-transform-types test/kite.ts
import { NIGHT_MAP } from './nightmap.ts';
import { BOTS_OFF, SIM_DT } from '../src/consts.ts';
import { Host } from '../src/host.ts';
import { instanceOf } from '../src/maps.ts';
import { MODES } from '../src/modes.ts';
import { ST_CHASE } from '../src/survival/foes.ts';
import { svOf } from '../src/survival/game.ts';
import { SURVIVAL } from '../src/survival/rules.ts';
import { wrapAngle } from '../src/util.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { Hand } from './survivalbot.ts';

export interface Lap { name: string; path: Array<[number, number]>; foes: number; kind?: number }
// `weave` is how many degrees a foe turns for each metre it covers, `pace` the share of its own speed it keeps, `still` the share of time it hardly moves, and `pops` how often one jumps more than half a metre in a step.
export interface Chase { weave: number; pace: number; still: number; pops: number }

export function kite(lap: Lap, seed = 5, secs = 30, map = NIGHT_MAP): Chase {
  const h = new Host(instanceOf(0), { rnd: mulberry32(seed), bots: BOTS_OFF });
  const hand = new Hand(h, 'p0', 'P0');
  h.setMode(MODES.indexOf(SURVIVAL), map);
  hand.send(64);
  for (let i = 0; i < 20; i++) h.step(SIM_DT);
  const sv = svOf(h);
  sv.doors = (1 << 30) - 1;
  sv.applyWorld();
  const me = hand.ent;
  me.protectUntil = Infinity;
  sv.breakMs = 1e9;
  const pts = lap.path;
  for (let i = 0; i < lap.foes; i++) {
    const a = pts[pts.length - 1];
    const f = sv.spawnFoe(lap.kind ?? 0, 0, [a[0] + (i % 3) * 0.9 - 0.9, a[1] + Math.floor(i / 3) * 0.9], true);
    if (f) f.state = ST_CHASE;
  }
  let leg = 0;
  let along = 0;
  const speed = 4.2;
  const was = new Map<number, { x: number; z: number; head: number | null }>();
  let turn = 0;
  let moved = 0;
  let could = 0;
  let still = 0;
  let count = 0;
  let pops = 0;
  for (let t = 0; t < secs; t += SIM_DT) {
    const a = pts[leg];
    const b = pts[(leg + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    along += speed * SIM_DT;
    if (along >= len) {
      along -= len;
      leg = (leg + 1) % pts.length;
      continue;
    }
    me.body.x = a[0] + ((b[0] - a[0]) * along) / len;
    me.body.z = a[1] + ((b[1] - a[1]) * along) / len;
    me.body.y = 0;
    h.step(SIM_DT);
    for (const f of sv.foes) {
      const p = was.get(f.id) ?? { x: f.body.x, z: f.body.z, head: null };
      const dx = f.body.x - p.x;
      const dz = f.body.z - p.z;
      const d = Math.hypot(dx, dz);
      was.set(f.id, p);
      if (d > 0.5) pops++;
      if (f.state !== ST_CHASE || t < 1) {
        Object.assign(p, { x: f.body.x, z: f.body.z, head: null });
        continue;
      }
      count++;
      could += f.speed * 5.2 * SIM_DT;
      moved += d;
      if (d < 0.2 * SIM_DT) still++;
      if (d > 0.025) {
        const head = Math.atan2(dx, dz);
        if (p.head !== null) turn += Math.abs(wrapAngle(head - p.head));
        p.head = head;
      }
      p.x = f.body.x;
      p.z = f.body.z;
    }
  }
  return { weave: ((turn * 180) / Math.PI) / moved, pace: moved / could, still: still / count, pops };
}

export const LAPS: Lap[] = [
  { name: 'round the clock tower', path: [[-5, 5], [5, 5], [5, -5], [-5, -5]], foes: 12 },
  { name: 'square, wide lap', path: [[-12, 16], [12, 16], [12, 11], [4.5, 8], [4.5, -6], [-6, -7], [-10, 0]], foes: 16 },
  { name: 'through the west market', path: [[-6, 6.75], [-16, 6.75], [-16, 0], [-28, 0], [-28, -3.75], [-5, -6]], foes: 12 },
  { name: 'through the depot', path: [[6, 6.75], [16, 6.75], [28, 6], [28, -5], [16, -3.75], [5, -6]], foes: 12 },
];

if (process.argv[1]?.endsWith('kite.ts')) {
  for (const l of LAPS) {
    const rs = [5, 6, 7].map((s) => kite(l, s));
    const m = (k: keyof Chase): number => rs.reduce((a, r) => a + r[k], 0) / rs.length;
    console.log(`${l.name.padEnd(26)} turns ${m('weave').toFixed(0).padStart(4)} deg/m  pace ${(m('pace') * 100).toFixed(0)}%  still ${(m('still') * 100).toFixed(1)}%  jumps ${m('pops').toFixed(1)}`);
  }
}
