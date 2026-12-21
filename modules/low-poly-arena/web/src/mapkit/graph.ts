import type { NavNode } from '../nav.ts';

const edgesOf = (nodes: NavNode[], i: number): Array<[number, number]> => {
  const n = nodes[i];
  const out: Array<[number, number]> = n.links.map((j) => [j, Math.hypot(n.x - nodes[j].x, n.z - nodes[j].z, n.y - nodes[j].y)]);
  for (const z of n.zips ?? []) out.push([z.to, z.cost]);
  return out;
};

// Strongly connected components of the walking graph (links and zip rides), numbered in discovery order; Tarjan, with no recursion.
export function components(nodes: NavNode[]): Int32Array {
  const index = new Int32Array(nodes.length).fill(-1);
  const low = new Int32Array(nodes.length);
  const comp = new Int32Array(nodes.length).fill(-1);
  const onStack = new Uint8Array(nodes.length);
  const stack: number[] = [];
  let counter = 0;
  let comps = 0;
  const adj = nodes.map((_, i) => edgesOf(nodes, i).map(([j]) => j));
  for (let root = 0; root < nodes.length; root++) {
    if (index[root] >= 0) continue;
    const work: Array<[number, number]> = [[root, 0]];
    index[root] = low[root] = counter++;
    stack.push(root);
    onStack[root] = 1;
    while (work.length) {
      const top = work[work.length - 1];
      const [v, k] = top;
      if (k < adj[v].length) {
        top[1]++;
        const w = adj[v][k];
        if (index[w] < 0) {
          index[w] = low[w] = counter++;
          stack.push(w);
          onStack[w] = 1;
          work.push([w, 0]);
        } else if (onStack[w]) low[v] = Math.min(low[v], index[w]);
        continue;
      }
      work.pop();
      if (work.length) low[work[work.length - 1][0]] = Math.min(low[work[work.length - 1][0]], low[v]);
      if (low[v] === index[v]) {
        for (;;) {
          const w = stack.pop()!;
          onStack[w] = 0;
          comp[w] = comps;
          if (w === v) break;
        }
        comps++;
      }
    }
  }
  return comp;
}

// The component that holds the most nodes: where a player is meant to be.
export function mainComponent(comp: Int32Array): number {
  const size = new Map<number, number>();
  for (const c of comp) size.set(c, (size.get(c) ?? 0) + 1);
  let best = -1;
  let n = 0;
  for (const [c, s] of size) if (s > n) [best, n] = [c, s];
  return best;
}

// Shortest walking distance in metres from the nearest of `sources` to every node, with a binary heap.
export function distancesFrom(nodes: NavNode[], sources: number[]): Float64Array {
  const dist = new Float64Array(nodes.length).fill(Infinity);
  const heap: Array<[number, number]> = [];
  const push = (d: number, v: number): void => {
    heap.push([d, v]);
    let i = heap.length - 1;
    while (i > 0 && heap[(i - 1) >> 1][0] > heap[i][0]) {
      [heap[(i - 1) >> 1], heap[i]] = [heap[i], heap[(i - 1) >> 1]];
      i = (i - 1) >> 1;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  for (const s of sources) if (s >= 0) {
    dist[s] = 0;
    push(0, s);
  }
  while (heap.length) {
    const [d, v] = pop();
    if (d > dist[v]) continue;
    for (const [w, c] of edgesOf(nodes, v)) {
      if (d + c < dist[w]) {
        dist[w] = d + c;
        push(d + c, w);
      }
    }
  }
  return dist;
}
