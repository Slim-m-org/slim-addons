import { buildNav, nearestNode, type NavNode } from '../nav.ts';
import { DOORS, GAP_W, OPENINGS, WALL_T, doorGap, gateOfOpening, openingGap } from './layout.ts';
import { buildStation } from './map.ts';

// The walking graph of the station with every door and board gone, and for each link which gate it passes through, if any.
export interface StationNav { nodes: NavNode[]; gateOf: number[][] }

let cached: StationNav | null = null;

function gateRects(): Array<{ x0: number; x1: number; z0: number; z1: number; gate: number }> {
  const pad = 0.1;
  const rects = DOORS.map((d) => ({ ...doorGap(d), gate: d.id }));
  for (const o of OPENINGS) rects.push({ ...openingGap(o), gate: gateOfOpening(o.id) });
  return rects.map((r) => ({ ...r, x0: r.x0 - pad, x1: r.x1 + pad, z0: r.z0 - pad, z1: r.z1 + pad }));
}

export function stationNav(): StationNav {
  if (cached) return cached;
  const nodes = buildNav(buildStation({ open: true }));
  const rects = gateRects();
  const through = (a: NavNode, b: NavNode): number => {
    for (let k = 0; k <= 12; k++) {
      const x = a.x + ((b.x - a.x) * k) / 12;
      const z = a.z + ((b.z - a.z) * k) / 12;
      for (const r of rects) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.gate;
    }
    return -1;
  };
  const gateOf = nodes.map((n) => n.links.map((j) => through(n, nodes[j])));
  cached = { nodes, gateOf };
  return cached;
}

export interface GateView { open(gate: number): boolean }

// A* over the graph where a link through a shut gate does not exist. Returns node indices, or [] when there is no way.
export function findRoute(nav: StationNav, from: number, to: number, gates: GateView): number[] {
  const { nodes, gateOf } = nav;
  if (from < 0 || to < 0) return [];
  if (from === to) return [to];
  const g = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const open: Array<[number, number]> = [[0, from]];
  const closed = new Set<number>();
  const h = (i: number): number => Math.hypot(nodes[i].x - nodes[to].x, nodes[i].z - nodes[to].z);
  while (open.length) {
    const [, cur] = open.pop() as [number, number];
    if (cur === to) {
      const path = [cur];
      let c = cur;
      while (prev.has(c)) {
        c = prev.get(c) as number;
        path.push(c);
      }
      return path.reverse();
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const links = nodes[cur].links;
    for (let k = 0; k < links.length; k++) {
      const nb = links[k];
      const gate = gateOf[cur][k];
      if (gate >= 0 && !gates.open(gate)) continue;
      const ng = (g.get(cur) as number) + Math.hypot(nodes[cur].x - nodes[nb].x, nodes[cur].z - nodes[nb].z);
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

export const nodeAt = (nav: StationNav, x: number, z: number, y = 0): number => nearestNode(nav.nodes, x, y, z);

export const GATE_WIDTH = GAP_W + WALL_T;
