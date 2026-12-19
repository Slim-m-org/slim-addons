import { overlapping, newBody, stepBody } from './physics.ts';
import { CROUCH_H, SIM_DT, STAND_H } from './consts.ts';
import { groundAt, type World } from './world.ts';
import { addZipLinks, type ZipLink } from './navzip.ts';

// `low` marks a spot only a crouched body fits, so walking to or from it is done crouched.
export interface NavNode { x: number; y: number; z: number; links: number[]; zips?: ZipLink[]; low?: boolean }

function candidateHeights(w: World, x: number, z: number): Array<{ h: number; low: boolean }> {
  const g = groundAt(w, x, z);
  const hs = new Set<number>([g]);
  for (const b of w.query(x, z, x, z)) {
    // Nobody walks along the top of a handrail.
    if (b.hidden && Math.min(b.x1 - b.x0, b.z1 - b.z0) < 0.14) continue;
    if (b.x0 <= x && b.x1 >= x && b.z0 <= z && b.z1 >= z && b.y1 > g && b.y1 < g + (w.tall ? 12 : 4)) hs.add(Math.round(b.y1 * 1000) / 1000);
  }
  const out: Array<{ h: number; low: boolean }> = [];
  for (const h of hs) {
    if (!overlapping(w, x, h + 0.31, z, STAND_H - 0.31)) out.push({ h, low: false });
    else if (!overlapping(w, x, h + 0.31, z, CROUCH_H - 0.31)) out.push({ h, low: true });
  }
  return out;
}

// A link that climbs is only kept when the walk also works from a body that starts a little to either side, so an approach that is slightly off does not fail.
const ROBUST_RISE = 0.25;
const ROBUST_SIDE = 0.3;
const walkable3 = (walk: (a: NavNode, b: NavNode, side?: number) => boolean, a: NavNode, b: NavNode): boolean => walk(a, b, ROBUST_SIDE) && walk(a, b, -ROBUST_SIDE);

// Nodes sit on every standable spot of a coarse grid; a link exists only when the real movement code can walk it.
export function buildNav(w: World): NavNode[] {
  const nodes: NavNode[] = [];
  const SPACING = w.navSpacing;
  const rise = w.navRise ?? (w.terrain ? SPACING * 0.7 : (w.tall ? Math.max(0.75, SPACING * 0.56) : 0.75));
  const byXZ = new Map<string, number[]>();
  const half = w.navHalf ?? w.half - 1.5;
  for (let x = -half; x <= half + 0.01; x += SPACING) {
    for (let z = -half; z <= half + 0.01; z += SPACING) {
      for (const { h, low } of candidateHeights(w, x, z)) {
        const key = `${x},${z}`;
        byXZ.set(key, [...(byXZ.get(key) ?? []), nodes.length]);
        nodes.push(low ? { x, y: h, z, links: [], low } : { x, y: h, z, links: [] });
      }
    }
  }
  const walk = (a: NavNode, b: NavNode, side = 0): boolean => {
    if (Math.abs(a.y - b.y) > rise) return false;
    const yaw = Math.atan2(a.x - b.x, a.z - b.z);
    const body = newBody(a.x + Math.cos(yaw) * side, a.y, a.z - Math.sin(yaw) * side);
    const move = { fwd: 1, side: 0, yaw, jump: false, sprint: false, crouch: a.low === true || b.low === true };
    for (let i = 0; i < 120; i++) {
      stepBody(w, body, move, SIM_DT);
      const near = Math.hypot(body.x - b.x, body.z - b.z) < 0.35;
      // Tall maps have decks to step down off: keep walking until the body lands on the node.
      if (near && (!w.tall || (body.onGround && Math.abs(body.y - b.y) < 0.35))) return Math.abs(body.y - b.y) < 0.35 && body.onGround;
    }
    return false;
  };
  for (const a of nodes) {
    for (const dx of [-SPACING, 0, SPACING]) {
      for (const dz of [-SPACING, 0, SPACING]) {
        if (dx === 0 && dz === 0) continue;
        for (const j of byXZ.get(`${a.x + dx},${a.z + dz}`) ?? []) {
          if (Math.abs(nodes[j].y - a.y) <= rise && walk(a, nodes[j]) && (!w.navRobust || Math.abs(nodes[j].y - a.y) < ROBUST_RISE || walkable3(walk, a, nodes[j]))) a.links.push(j);
        }
      }
    }
  }
  addZipLinks(w, nodes);
  return nodes;
}

export function nearestNode(nodes: NavNode[], x: number, y: number, z: number): number {
  let best = -1;
  let bd = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.links.length === 0) continue;
    const d = (n.x - x) ** 2 + (n.z - z) ** 2 + ((n.y - y) * 3) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best;
}

export function findPath(nodes: NavNode[], from: number, to: number): number[] {
  if (from < 0 || to < 0) return [];
  if (from === to) return [to];
  const g = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const open: Array<[number, number]> = [[0, from]];
  const closed = new Set<number>();
  const h = (i: number): number => Math.hypot(nodes[i].x - nodes[to].x, nodes[i].z - nodes[to].z, nodes[i].y - nodes[to].y);
  while (open.length) {
    const [, cur] = open.pop()!;
    if (cur === to) {
      const path = [cur];
      let c = cur;
      while (prev.has(c)) {
        c = prev.get(c)!;
        path.push(c);
      }
      return path.reverse();
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const edges: Array<[number, number]> = nodes[cur].links.map((nb) => [nb, Math.hypot(nodes[cur].x - nodes[nb].x, nodes[cur].z - nodes[nb].z, nodes[cur].y - nodes[nb].y)]);
    for (const z of nodes[cur].zips ?? []) edges.push([z.to, z.cost]);
    for (const [nb, step] of edges) {
      const ng = g.get(cur)! + step;
      if (ng < (g.get(nb) ?? Infinity)) {
        g.set(nb, ng);
        prev.set(nb, cur);
        const f = ng + h(nb);
        let lo = 0;
        let hi = open.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (open[mid][0] > f) lo = mid + 1;
          else hi = mid;
        }
        open.splice(lo, 0, [f, nb]);
      }
    }
  }
  return [];
}
