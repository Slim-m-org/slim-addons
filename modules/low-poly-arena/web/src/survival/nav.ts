import { buildNav, nearestNode, type NavNode } from '../nav.ts';
import { DOORS, OPENINGS, layoutId, doorGap, gateOfOpening, openingGap } from './layout.ts';
import { buildStation } from './map.ts';
import type { World } from '../world.ts';

// The walking graph of the station with every door and board gone, and for each link which gate it passes through, if any.
// `rev` lists, for each node, the links that arrive there; `len` is the length of each link; `cell` finds the nodes near a spot without a scan.
export interface StationNav { nodes: NavNode[]; gateOf: number[][]; rev: Array<Array<[number, number]>>; len: number[][]; cell: Map<number, number[]> }

export const CELL_SIZE = 1.5;
export const cellKey = (x: number, z: number): number => (Math.round(x / CELL_SIZE) + 512) * 1024 + (Math.round(z / CELL_SIZE) + 512);

const foeWorld = (w: World): World => w.foeView ?? w;
const cached = new Map<number, StationNav>();

function gateRects(): Array<{ x0: number; x1: number; z0: number; z1: number; gate: number }> {
  const pad = 0.1;
  const rects = DOORS.map((d) => ({ ...doorGap(d), gate: d.id }));
  for (const o of OPENINGS) rects.push({ ...openingGap(o), gate: gateOfOpening(o.id) });
  return rects.map((r) => ({ ...r, x0: r.x0 - pad, x1: r.x1 + pad, z0: r.z0 - pad, z1: r.z1 + pad }));
}

export function stationNav(): StationNav {
  const known = cached.get(layoutId());
  if (known) return known;
  const nodes = buildNav(foeWorld(buildStation({ open: true })));
  const rects = gateRects();
  const through = (a: NavNode, b: NavNode): number => {
    for (let k = 0; k <= 12; k++) {
      const x = a.x + ((b.x - a.x) * k) / 12;
      const z = a.z + ((b.z - a.z) * k) / 12;
      for (const r of rects) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.gate;
    }
    return -1;
  };
  // Nobody can be outside to be chased, so a window is a way in and never a short cut round the back.
  const wayOut = (a: NavNode, b: NavNode): boolean => {
    const gate = through(a, b);
    if (gate < DOORS.length) return false;
    const o = OPENINGS[gate - DOORS.length];
    return (b.x - a.x) * o.dx + (b.z - a.z) * o.dz <= 0;
  };
  for (const n of nodes) n.links = n.links.filter((j) => !wayOut(n, nodes[j]));
  const gateOf = nodes.map((n) => n.links.map((j) => through(n, nodes[j])));
  const rev: Array<Array<[number, number]>> = nodes.map(() => []);
  nodes.forEach((n, i) => n.links.forEach((j, k) => rev[j].push([i, k])));
  const len = nodes.map((n) => n.links.map((j) => Math.hypot(n.x - nodes[j].x, n.z - nodes[j].z, (n.y - nodes[j].y) * 0.5)));
  const cell = new Map<number, number[]>();
  nodes.forEach((n, i) => {
    if (n.links.length === 0) return;
    const k = cellKey(n.x, n.z);
    cell.set(k, [...(cell.get(k) ?? []), i]);
  });
  const made = { nodes, gateOf, rev, len, cell };
  cached.set(layoutId(), made);
  return made;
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

// The nearest node that links anywhere: looked up in the cells round the spot, with a full scan only where there is nothing close.
export function nodeAt(nav: StationNav, x: number, z: number, y = 0): number {
  const cx = Math.round(x / CELL_SIZE);
  const cz = Math.round(z / CELL_SIZE);
  let best = -1;
  let bd = Infinity;
  // The ring after the first hit is searched too, so a node on another floor in the next cell is not missed.
  let hitAt = -1;
  for (let r = 0; r <= 2 && (hitAt < 0 || r <= hitAt + 1); r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        for (const i of nav.cell.get((cx + dx + 512) * 1024 + (cz + dz + 512)) ?? []) {
          const n = nav.nodes[i];
          const d = (n.x - x) ** 2 + (n.z - z) ** 2 + ((n.y - y) * 3) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
      }
    }
    if (best >= 0 && hitAt < 0) hitAt = r;
  }
  return best >= 0 ? best : nearestNode(nav.nodes, x, y, z);
}

