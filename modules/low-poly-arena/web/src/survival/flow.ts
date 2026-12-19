import type { GateView, StationNav } from './nav.ts';

// A cost-to-goal map over the walking graph: every foe heading for the same place reads the same field, so a wave costs one search, not one per foe.
export interface Field { goal: number; cost: Float64Array; shut: boolean }

class Heap {
  private keys: number[] = [];
  private ids: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, id: number): void {
    let i = this.keys.length;
    this.keys.push(key);
    this.ids.push(id);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      this.keys[i] = this.keys[p];
      this.ids[i] = this.ids[p];
      i = p;
    }
    this.keys[i] = key;
    this.ids[i] = id;
  }

  pop(): [number, number] {
    const top: [number, number] = [this.keys[0], this.ids[0]];
    const key = this.keys.pop() as number;
    const id = this.ids.pop() as number;
    const n = this.keys.length;
    if (n === 0) return top;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= n) break;
      if (c + 1 < n && this.keys[c + 1] < this.keys[c]) c++;
      if (this.keys[c] >= key) break;
      this.keys[i] = this.keys[c];
      this.ids[i] = this.ids[c];
      i = c;
    }
    this.keys[i] = key;
    this.ids[i] = id;
    return top;
  }
}

// Dijkstra backwards from the goal along the links that lead to each node. A link through a shut gate does not exist; `gates` null shuts them all.
export function buildField(nav: StationNav, goal: number, gates: GateView | null): Field {
  const cost = new Float64Array(nav.nodes.length).fill(Infinity);
  if (goal < 0) return { goal, cost, shut: gates === null };
  cost[goal] = 0;
  const heap = new Heap();
  heap.push(0, goal);
  while (heap.size > 0) {
    const [d, at] = heap.pop();
    if (d > cost[at]) continue;
    for (const [from, k] of nav.rev[at]) {
      const gate = nav.gateOf[from][k];
      if (gate >= 0 && !(gates?.open(gate) ?? false)) continue;
      const nd = d + nav.len[from][k];
      if (nd < cost[from]) {
        cost[from] = nd;
        heap.push(nd, from);
      }
    }
  }
  return { goal, cost, shut: gates === null };
}

// The neighbour of a node that is closest to the goal, or -1 when it is the goal or cannot get there.
export function stepDown(nav: StationNav, field: Field, at: number, gates: GateView | null): number {
  let best = -1;
  let bc = field.cost[at];
  const links = nav.nodes[at].links;
  for (let k = 0; k < links.length; k++) {
    const gate = nav.gateOf[at][k];
    if (gate >= 0 && !(gates?.open(gate) ?? false)) continue;
    const c = field.cost[links[k]];
    if (c < bc) {
      bc = c;
      best = links[k];
    }
  }
  return best;
}

const KEEP = 3;

// The fields in use, shared by every foe heading for the same node: one for each spot somebody stands on, redone when a gate opens, dropped once nobody has asked for it in a few seconds. Fields to a waiting spot outside an opening do not depend on the gates, so they stay.
export class FieldCache {
  private readonly chase = new Map<number, { field: Field; gates: string; used: number }>();
  private readonly spots = new Map<number, Field>();
  private clock = 0;

  constructor(private readonly nav: StationNav) {}

  tick(dt: number): void {
    this.clock += dt;
    for (const [k, v] of this.chase) if (this.clock - v.used > KEEP) this.chase.delete(k);
  }

  forTarget(node: number, gates: GateView, gateKey: string): Field {
    const have = this.chase.get(node);
    if (have && have.gates === gateKey) {
      have.used = this.clock;
      return have.field;
    }
    const field = buildField(this.nav, node, gates);
    this.chase.set(node, { field, gates: gateKey, used: this.clock });
    return field;
  }

  forSpot(node: number): Field {
    let f = this.spots.get(node);
    if (!f) {
      f = buildField(this.nav, node, null);
      this.spots.set(node, f);
    }
    return f;
  }
}
