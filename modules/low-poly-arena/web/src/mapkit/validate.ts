import { lineOfSight } from '../combat.ts';
import { buildNav, nearestNode, type NavNode } from '../nav.ts';
import { overlapping } from '../physics.ts';
import { groundAt, type PickupDef, type Ramp, type Spawn, type World } from '../world.ts';
import { distancesFrom, components, mainComponent } from './graph.ts';
import { CLIMB_MAX, EYE_STAND, PLAYER_R, STAND_H, STEP_H, secondsAt } from './limits.ts';
import { asymmetric, coverShare, openWallTops, sightlines } from './sense.ts';
import type { Objective, RuleSet, Symmetry } from './spec.ts';

export interface Finding { check: string; severity: 'error' | 'warn'; message: string; at?: { x: number; y: number; z: number } }
export interface ObjectiveTime { name: string; seconds: number[]; ratio: number }

export interface Metrics {
  boxes: number; navNodes: number; mainNodes: number; strandedNodes: number; sealedNodes: number; islands: number; oneWayLinks: number; deadEnds: number; lowNodes: number;
  spawnsBlocked: number; spawnsOffFloor: number; spawnsOutside: number; spawnsOffNav: number; spawnsStranded: number; spawnMinGap: number; spawnSight: number; spawnPathMin: number;
  objectives: ObjectiveTime[]; objectivesStranded: number;
  sightMax: number; sightP90: number; sightOverCap: number; coverShare: number;
  ledgesJump: number; ledgesTooHigh: number; rampsBlocked: number;
  outOfBounds: number; trapNodes: number; rampsOneWay: number; openWallTops: number; pickupsBad: number; pickupMinGap: number; symmetryMismatch: number;
}

export interface Report { metrics: Metrics; findings: Finding[] }

export interface ValidateOpts {
  rules: RuleSet;
  symmetry?: Symmetry;
  teams?: readonly (readonly Spawn[])[];
  objectives?: Objective[];
  nav?: NavNode[];
  seed?: number;
  sightSamples?: number;
  // Where the slower team's time to an objective may sit against the faster team's.
  fairness?: { min: number; max: number };
  minCover?: number;
  allowLow?: boolean;
  // The shortest walk, in metres, between two sides' spawns.
  minSpawnPath?: number;
}

const TEAM_RULES: RuleSet[] = ['team', 'bomb'];
const MIN_COVER: Record<RuleSet, number> = { ffa: 0.2, duel: 0.01, team: 0.25, bomb: 0.15, survival: 0 };

// The floor under a point: the ground, or the highest top that a body at this height could be standing on.
export function floorUnder(w: World, x: number, y: number, z: number): number {
  let f = groundAt(w, x, z);
  for (const b of w.query(x - PLAYER_R, z - PLAYER_R, x + PLAYER_R, z + PLAYER_R)) {
    if (b.x0 < x + PLAYER_R && b.x1 > x - PLAYER_R && b.z0 < z + PLAYER_R && b.z1 > z - PLAYER_R && b.y1 <= y + 0.05 && b.y1 > f && !b.pane) f = b.y1;
  }
  return f;
}

const gapMin = (pts: Array<{ x: number; z: number; y: number }>): number => {
  let m = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.abs(pts[i].y - pts[j].y) < 1) m = Math.min(m, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
  return m;
};

export function validateMap(w: World, o: ValidateOpts): Report {
  const nodes = o.nav ?? buildNav(w);
  const findings: Finding[] = [];
  const add = (check: string, severity: Finding['severity'], message: string, at?: Finding['at']): void => void findings.push({ check, severity, message, at });
  const comp = components(nodes);
  const main = mainComponent(comp);
  const mainIdx = nodes.map((_, i) => i).filter((i) => comp[i] === main);
  const snap = (x: number, y: number, z: number): number => {
    const i = nearestNode(nodes, x, y, z);
    return i >= 0 && Math.hypot(nodes[i].x - x, nodes[i].z - z) <= w.navSpacing * 1.2 && Math.abs(nodes[i].y - y) < 0.8 ? i : -1;
  };
  const view = w.foeView ?? w;
  const m = {} as Metrics;
  m.boxes = w.boxes.length;
  m.navNodes = nodes.length;
  m.mainNodes = mainIdx.length;
  m.strandedNodes = nodes.length - mainIdx.length;
  m.islands = new Set(Array.from(comp).filter((c) => c !== main)).size;
  m.lowNodes = mainIdx.filter((i) => nodes[i].low).length;
  m.deadEnds = mainIdx.filter((i) => nodes[i].links.length + (nodes[i].zips?.length ?? 0) <= 1).length;
  m.oneWayLinks = nodes.reduce((s, n, i) => s + n.links.filter((j) => !nodes[j].links.includes(i)).length, 0);
  if (m.lowNodes > 0 && !o.allowLow) add('low-ceiling', 'warn', `${m.lowNodes} spots where only a crouched body fits`);

  const inMain = (i: number): boolean => i >= 0 && comp[i] === main;
  spawnChecks(w, o, nodes, snap, inMain, m, add);
  objectiveChecks(w, view, o, nodes, snap, inMain, m, add);
  pickupChecks(w, view, snap, inMain, m, add);
  geometryChecks(w, nodes, comp, main, mainIdx, snap, m, add);
  if (m.sealedNodes > 0) add('island', 'warn', `${m.sealedNodes} standable spots that nobody can walk or jump to`);

  const s = sightlines(w, nodes, mainIdx, o.sightSamples ?? 120, o.seed ?? 1);
  m.sightMax = Math.round(s.max);
  m.sightP90 = Math.round(s.p90);
  m.sightOverCap = s.overCap;
  if (s.max >= w.sight) add('sightline', 'warn', `a sight line of ${Math.round(s.max)} m, past the ${w.sight} m a bot sees`);
  m.coverShare = Math.round(coverShare(w, nodes, mainIdx) * 1000) / 1000;
  if (m.coverShare < (o.minCover ?? MIN_COVER[o.rules])) add('cover', 'warn', `only ${(m.coverShare * 100).toFixed(1)}% of the floor has cover within reach`);

  m.symmetryMismatch = 0;
  if (o.symmetry && o.symmetry !== 'none') {
    const a = asymmetric(w, o.symmetry);
    m.symmetryMismatch = a.mismatched;
    if (a.mismatched > 0) add('symmetry', 'error', `${a.mismatched} of ${a.cells} cells of the field differ from their partner under ${o.symmetry}`);
  }
  return { metrics: m, findings };
}

type Add = (check: string, severity: Finding['severity'], message: string, at?: Finding['at']) => void;
type Snap = (x: number, y: number, z: number) => number;

function spawnChecks(w: World, o: ValidateOpts, nodes: NavNode[], snap: Snap, inMain: (i: number) => boolean, m: Metrics, add: Add): void {
  m.spawnsBlocked = m.spawnsOffFloor = m.spawnsOutside = m.spawnsOffNav = m.spawnsStranded = 0;
  for (const s of w.spawns) {
    const at = { x: s.x, y: s.y, z: s.z };
    if (overlapping(w, s.x, s.y + 0.31, s.z, STAND_H - 0.31)) (m.spawnsBlocked++, add('spawn-blocked', 'error', 'a spawn is inside a wall', at));
    if (Math.abs(s.y - floorUnder(w, s.x, s.y, s.z)) > 0.1) (m.spawnsOffFloor++, add('spawn-floor', 'error', 'a spawn is not on the floor', at));
    if (Math.abs(s.x) > w.half - PLAYER_R || Math.abs(s.z) > w.half - PLAYER_R) (m.spawnsOutside++, add('spawn-bounds', 'error', 'a spawn is outside the map', at));
    const i = snap(s.x, s.y, s.z);
    if (i < 0) (m.spawnsOffNav++, add('spawn-nav', 'warn', 'a spawn has no walking node beside it', at));
    else if (!inMain(i)) (m.spawnsStranded++, add('spawn-island', 'error', 'a spawn is on an island', at));
  }
  const sgap = gapMin(w.spawns);
  m.spawnMinGap = Number.isFinite(sgap) ? Math.round(sgap * 100) / 100 : -1;
  if (m.spawnMinGap >= 0 && m.spawnMinGap < 2 * PLAYER_R) add('spawn-gap', 'error', `two spawns ${m.spawnMinGap} m apart overlap`);
  m.spawnSight = 0;
  m.spawnPathMin = -1;
  if (!TEAM_RULES.includes(o.rules) || !o.teams || o.teams.length < 2) return;
  m.spawnPathMin = Infinity;
  const [a, b] = o.teams;
  for (const p of a) for (const q of b) if (lineOfSight(w, p.x, p.y + EYE_STAND, p.z, q.x, q.y + EYE_STAND, q.z)) m.spawnSight++;
  if (m.spawnSight > 0) add('spawn-sight', 'error', `${m.spawnSight} pairs of opposing spawns see each other`);
  const from = a.map((s) => snap(s.x, s.y, s.z)).filter((i) => i >= 0);
  const d = distancesFrom(nodes, from);
  for (const s of b) {
    const i = snap(s.x, s.y, s.z);
    if (i >= 0) m.spawnPathMin = Math.min(m.spawnPathMin, d[i]);
  }
  m.spawnPathMin = Number.isFinite(m.spawnPathMin) ? Math.round(m.spawnPathMin) : -1;
  if (m.spawnPathMin < 0) add('spawn-path', 'error', 'the spawns of two sides have no walk between them');
  else if (m.spawnPathMin < (o.minSpawnPath ?? 40)) add('spawn-path', 'error', `the spawns of two sides are only ${m.spawnPathMin} m apart on foot`);
}

function objectiveChecks(w: World, view: World, o: ValidateOpts, nodes: NavNode[], snap: Snap, inMain: (i: number) => boolean, m: Metrics, add: Add): void {
  m.objectives = [];
  m.objectivesStranded = 0;
  const sources = (o.teams ?? [w.spawns]).map((t) => {
    const cx = t.reduce((s, p) => s + p.x, 0) / t.length;
    const cz = t.reduce((s, p) => s + p.z, 0) / t.length;
    return nearestNode(nodes, cx, 0, cz);
  });
  const dist = sources.map((s) => distancesFrom(nodes, [s]));
  for (const ob of o.objectives ?? []) {
    const at = { x: ob.x, y: ob.y, z: ob.z };
    if (overlapping(view, ob.x, ob.y + 0.31, ob.z, STAND_H - 0.31)) add('objective-blocked', 'error', `${ob.name} is inside a wall`, at);
    const i = snap(ob.x, ob.y, ob.z);
    if (!inMain(i)) {
      m.objectivesStranded++;
      add('objective-island', 'error', `${ob.name} cannot be walked to`, at);
      continue;
    }
    const seconds = dist.map((d) => Math.round(secondsAt(d[i]) * 10) / 10);
    if (seconds.some((t) => !Number.isFinite(t))) {
      m.objectivesStranded++;
      add('objective-unreachable', 'error', `${ob.name} cannot be walked to from every side's spawns`, at);
      continue;
    }
    const ratio = seconds.length > 1 && seconds[1] > 0 ? Math.round((seconds[0] / seconds[1]) * 100) / 100 : 1;
    m.objectives.push({ name: ob.name, seconds, ratio });
    if (o.fairness && (ratio < o.fairness.min || ratio > o.fairness.max)) add('objective-fair', 'error', `${ob.name} takes the sides ${seconds.join(' s and ')} s: ratio ${ratio} is outside ${o.fairness.min} to ${o.fairness.max}`, at);
  }
}

function pickupChecks(w: World, view: World, snap: Snap, inMain: (i: number) => boolean, m: Metrics, add: Add): void {
  m.pickupsBad = 0;
  const bad = (p: PickupDef, check: string, why: string): void => void (m.pickupsBad++, add(check, 'error', `a pickup ${why}`, { x: p.x, y: p.y, z: p.z }));
  for (const p of w.pickups) {
    if (Math.abs(p.y - floorUnder(view, p.x, p.y, p.z)) > 0.15) bad(p, 'pickup-floor', 'does not rest on a floor');
    else if (overlapping(view, p.x, p.y + 0.31, p.z, STAND_H - 0.31)) bad(p, 'pickup-blocked', 'is inside a wall');
    else if (!inMain(snap(p.x, p.y, p.z))) bad(p, 'pickup-island', 'cannot be walked to');
  }
  const gap = gapMin(w.pickups);
  m.pickupMinGap = Number.isFinite(gap) ? Math.round(gap * 100) / 100 : -1;
  if (m.pickupMinGap >= 0 && m.pickupMinGap < 2) add('pickup-gap', 'error', `two pickups ${m.pickupMinGap} m apart`);
}

// Islands a body can still reach by jumping up from the main floor beside them: a crate top or a ledge, not a sealed room.
function perchIslands(w: World, nodes: NavNode[], comp: Int32Array, main: number, at: Map<string, number[]>): Set<number> {
  const sp = w.navSpacing;
  const out = new Set<number>();
  nodes.forEach((n, i) => {
    if (comp[i] === main || out.has(comp[i])) return;
    for (const dx of [-sp, 0, sp]) for (const dz of [-sp, 0, sp]) {
      for (const j of at.get(`${n.x + dx},${n.z + dz}`) ?? []) if (comp[j] === main && n.y - nodes[j].y > 0 && n.y - nodes[j].y <= CLIMB_MAX) out.add(comp[i]);
    }
  });
  return out;
}

export type NodeClass = 'main' | 'trap' | 'perch' | 'sealed';

// Each node as the walk sees it: in the main floor, enterable but not leavable, a ledge a jump reaches, or sealed off.
export function nodeClasses(w: World, nodes: NavNode[]): NodeClass[] {
  const comp = components(nodes);
  const main = mainComponent(comp);
  const at = new Map<string, number[]>();
  nodes.forEach((n, i) => at.set(`${n.x},${n.z}`, [...(at.get(`${n.x},${n.z}`) ?? []), i]));
  const perch = perchIslands(w, nodes, comp, main, at);
  const reach = distancesFrom(nodes, nodes.map((_, i) => i).filter((i) => comp[i] === main));
  return nodes.map((_, i) => (comp[i] === main ? 'main' : Number.isFinite(reach[i]) ? 'trap' : perch.has(comp[i]) ? 'perch' : 'sealed'));
}

// A point a little in from each end of a flight, at the height of the tread there.
function rampEnds(r: Ramp): Array<{ x: number; y: number; z: number }> {
  const z = r.axis === 'z';
  const len = z ? r.z1 - r.z0 : r.x1 - r.x0;
  const inset = Math.min(0.6, len / 3);
  const sign = (z ? r.hiAt === r.z0 : r.hiAt === r.x0) ? 1 : -1;
  const rise = ((r.yHi - r.yLo) * inset) / len;
  const at = (u: number, y: number): { x: number; y: number; z: number } => (z ? { x: (r.x0 + r.x1) / 2, y, z: u } : { x: u, y, z: (r.z0 + r.z1) / 2 });
  const loEnd = r.hiAt + (sign === 1 ? len : -len);
  return [at(loEnd - sign * inset, r.yLo + rise), at(r.hiAt + sign * inset, r.yHi - rise)];
}

function geometryChecks(w: World, nodes: NavNode[], comp: Int32Array, main: number, mainIdx: number[], snap: Snap, m: Metrics, add: Add): void {
  const sp = w.navSpacing;
  const at = new Map<string, number[]>();
  nodes.forEach((n, i) => at.set(`${n.x},${n.z}`, [...(at.get(`${n.x},${n.z}`) ?? []), i]));
  m.ledgesJump = m.ledgesTooHigh = 0;
  const perch = perchIslands(w, nodes, comp, main, at);
  m.sealedNodes = nodes.filter((_, i) => comp[i] !== main && !perch.has(comp[i])).length;
  const linked = (a: number, b: number): boolean => nodes[a].links.includes(b) || nodes[b].links.includes(a) || !!nodes[a].zips?.some((z) => z.to === b) || !!nodes[b].zips?.some((z) => z.to === a);
  nodes.forEach((a, i) => {
    for (const [dx, dz] of [[sp, 0], [-sp, 0], [0, sp], [0, -sp]]) {
      for (const j of at.get(`${a.x + dx},${a.z + dz}`) ?? []) {
        const d = nodes[j].y - a.y;
        if (d <= STEP_H || linked(i, j)) continue;
        if (d <= CLIMB_MAX) m.ledgesJump += comp[j] === main ? 1 : 0;
        else if (d <= 8 && comp[i] === main && comp[j] !== main && !perch.has(comp[j])) m.ledgesTooHigh++;
      }
    }
  });
  m.rampsBlocked = 0;
  m.rampsOneWay = 0;
  for (const r of w.ramps) {
    const [lo, hi] = rampEnds(r).map((e) => snap(e.x, e.y, e.z));
    if (lo < 0 || hi < 0) continue;
    const up = distancesFrom(nodes, [lo])[hi];
    if (!Number.isFinite(up)) m.rampsBlocked++;
    else if (!Number.isFinite(distancesFrom(nodes, [hi])[lo])) m.rampsOneWay++;
  }
  if (m.rampsBlocked > 0) add('ramp-blocked', 'error', `${m.rampsBlocked} ramps whose head cannot be walked up to`);
  if (m.rampsOneWay > 0) add('ramp-one-way', 'warn', `${m.rampsOneWay} ramps that lead up to a place with no walk back down`);
  const reach = distancesFrom(nodes, mainIdx);
  m.trapNodes = nodes.filter((_, i) => comp[i] !== main && Number.isFinite(reach[i])).length;
  if (m.trapNodes > 0) add('trap', 'warn', `${m.trapNodes} spots a body can walk onto but not off`);
  if (m.ledgesTooHigh > 0) add('ledge-too-high', 'warn', `${m.ledgesTooHigh} ledges taller than a jump and a mantle (${CLIMB_MAX.toFixed(2)} m) between floor and something stranded above it`);
  m.outOfBounds = nodes.filter((n) => Math.abs(n.x) > w.half + 0.01 || Math.abs(n.z) > w.half + 0.01).length;
  if (m.outOfBounds > 0) add('out-of-bounds', 'error', `${m.outOfBounds} standable spots outside the map`);
  m.openWallTops = openWallTops(w, nodes, nodes.map((_, i) => i).filter((i) => comp[i] === main || perch.has(comp[i])));
  if (m.openWallTops > 0) add('wall-top', 'error', `${m.openWallTops} edge walls whose top a jump reaches and nothing caps`);
}
