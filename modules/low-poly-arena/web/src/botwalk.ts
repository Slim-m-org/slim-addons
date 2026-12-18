import { lineOfSight } from './combat.ts';
import { findPath, nearestNode, type NavNode } from './nav.ts';
import type { ZipLink } from './navzip.ts';
import type { Body } from './physics.ts';
import { ZipRide } from './zipline.ts';
import type { World } from './world.ts';

export interface Spot { x: number; y: number; z: number }

// Heights are grouped by this much, so a deck and the ground under it are different places to want to be.
const LEVEL_SPAN = 3;
// A level with fewer nodes than this is a ledge, not somewhere to roam to.
const MIN_LEVEL_NODES = 6;
const MOUNT_PATIENCE = 3;

interface Reach { all: number[]; levels: number[][] }

const reaches = new WeakMap<NavNode[], Reach>();

// What a bot can walk to from the biggest connected part of the map, grouped by height.
function reachOf(nav: NavNode[]): Reach {
  let r = reaches.get(nav);
  if (r) return r;
  const comp = new Int32Array(nav.length).fill(-1);
  const sizes: number[] = [];
  nav.forEach((n, i) => {
    if (comp[i] >= 0 || n.links.length === 0) return;
    const id = sizes.length;
    sizes.push(0);
    const stack = [i];
    comp[i] = id;
    while (stack.length) {
      const c = stack.pop()!;
      sizes[id]++;
      for (const l of [...nav[c].links, ...(nav[c].zips ?? []).map((z) => z.to)]) {
        if (comp[l] < 0) {
          comp[l] = id;
          stack.push(l);
        }
      }
    }
  });
  const best = sizes.indexOf(Math.max(...sizes));
  const all = nav.map((_, i) => i).filter((i) => comp[i] === best);
  const byLevel = new Map<number, number[]>();
  for (const i of all) {
    const k = Math.round(nav[i].y / LEVEL_SPAN);
    byLevel.set(k, [...(byLevel.get(k) ?? []), i]);
  }
  r = { all, levels: [...byLevel.values()].filter((l) => l.length >= MIN_LEVEL_NODES) };
  reaches.set(nav, r);
  return r;
}

// Walking along a path of nav nodes, picking where to go next, getting onto cables, and noticing it is stuck.
export class BotWalker {
  readonly rope = new ZipRide();
  goal: Spot | null = null;
  private path: number[] = [];
  private pathIdx = 0;
  private mounting: { link: ZipLink; left: number } | null = null;
  private stuckLeft = 1.5;
  private stuckX = 0;
  private stuckZ = 0;
  private stuckCount = 0;
  private unstickLeft = 0;
  private unstickSide = 1;
  // True while the path runs through a gap only a crouched body fits.
  crawling = false;

  constructor(private readonly world: World, private readonly nav: NavNode[], private readonly rnd: () => number) {}

  get riding(): boolean {
    return this.rope.active;
  }

  get hasPath(): boolean {
    return this.goal !== null && this.pathIdx < this.path.length;
  }

  reset(): void {
    this.rope.reset();
    this.clear();
  }

  clear(): void {
    this.crawling = false;
    this.path = [];
    this.pathIdx = 0;
    this.goal = null;
    this.mounting = null;
  }

  // A different level of the map each time, so every part of it gets visited.
  roam(me: Spot): void {
    if (this.hasPath) return;
    const { all, levels } = reachOf(this.nav);
    if (all.length === 0) return;
    const zipEnds = this.nav.flatMap((n) => (n.zips ?? []).map((z) => z.to));
    let pick: number;
    if (zipEnds.length > 0 && this.rnd() < 0.12) pick = zipEnds[Math.floor(this.rnd() * zipEnds.length)];
    else if (levels.length > 1 && this.rnd() < 0.85) {
      // The lowest level is where fights already happen, so it gets half a share.
      const lowest = Math.min(...levels.map((l) => this.nav[l[0]].y));
      const weights = levels.map((l) => (this.nav[l[0]].y === lowest ? 0.5 : 1));
      let roll = this.rnd() * weights.reduce((a, b) => a + b, 0);
      const at = weights.findIndex((w) => (roll -= w) < 0);
      const lvl = levels[Math.max(0, at)];
      pick = lvl[Math.floor(this.rnd() * lvl.length)];
    } else pick = all[Math.floor(this.rnd() * all.length)];
    this.goTo(me, this.nav[pick].x, this.nav[pick].y, this.nav[pick].z, true);
  }

  goTo(me: Spot, x: number, y: number, z: number, force = false): void {
    const g = this.goal;
    if (!force && g && Math.hypot(g.x - x, g.z - z) < 4 && this.pathIdx < this.path.length) return;
    this.goal = { x, y, z };
    this.path = findPath(this.nav, this.startNode(me), nearestNode(this.nav, x, y, z));
    this.pathIdx = 0;
    this.mounting = null;
  }

  // The closest node with nothing in the way, since the closest by distance can be on the far side of a wall.
  private startNode(me: Spot): number {
    const near = this.nav
      .map((n, i) => ({ i, d: Math.hypot(n.x - me.x, n.z - me.z) + Math.abs(n.y - me.y) * 3 }))
      .filter((o) => this.nav[o.i].links.length > 0 && o.d < 6)
      .sort((a, b) => a.d - b.d)
      .slice(0, 10);
    const clear = near.find((o) => lineOfSight(this.world, me.x, me.y + 0.6, me.z, this.nav[o.i].x, this.nav[o.i].y + 0.6, this.nav[o.i].z));
    return clear ? clear.i : nearestNode(this.nav, me.x, me.y, me.z);
  }

  // The nav node nearest a spot that cannot be seen from another spot, within a few steps.
  coverFrom(me: Spot, threat: Spot, hidden: (n: NavNode) => boolean): Spot | null {
    let best: Spot | null = null;
    let bd = Infinity;
    for (const i of reachOf(this.nav).all) {
      const n = this.nav[i];
      const d = Math.hypot(n.x - me.x, n.z - me.z);
      if (d > 14 || d < 1 || Math.abs(n.y - me.y) > 1.5 || d >= bd) continue;
      if (Math.hypot(n.x - threat.x, n.z - threat.z) < 5 || !hidden(n)) continue;
      bd = d;
      best = n;
    }
    return best;
  }

  // Direction on the ground to walk next, and a request to press the grab key this frame.
  steer(dt: number, me: Spot): { dir: [number, number]; zip: boolean; yaw: number | null } {
    if (this.rope.active) return { dir: [0, 0], zip: false, yaw: null };
    const m = this.mounting;
    if (m) {
      m.left -= dt;
      const reach = ZipRide.reach(this.world, me as Body, m.link.yaw);
      if (reach && reach.line === m.link.line) {
        this.mounting = null;
        this.pathIdx += 1;
        return { dir: [0, 0], zip: true, yaw: m.link.yaw };
      }
      if (m.left <= 0) this.clear();
      else {
        const d = Math.max(0.01, Math.hypot(m.link.tx - me.x, m.link.tz - me.z));
        return { dir: [(m.link.tx - me.x) / d, (m.link.tz - me.z) / d], zip: false, yaw: m.link.yaw };
      }
    }
    return { dir: this.groundDir(me), zip: false, yaw: null };
  }

  private groundDir(me: Spot): [number, number] {
    const sp = this.world.navSpacing;
    while (this.pathIdx < this.path.length) {
      const n = this.nav[this.path[this.pathIdx]];
      const d = Math.hypot(n.x - me.x, n.z - me.z);
      const next = this.nav[this.path[this.pathIdx + 1]];
      this.crawling = n.low === true || next?.low === true || this.nav[this.path[this.pathIdx - 1]]?.low === true;
      // A node before a ramp or a step is only walkable from its centre, so it is reached exactly.
      const gate = next !== undefined && Math.abs(next.y - n.y) > 0.2;
      const arrived = d < (gate ? 0.3 : Math.max(0.7, sp * 0.3)) && Math.abs(n.y - me.y) < Math.max(0.8, sp * 0.4);
      if (!arrived) return [(n.x - me.x) / d, (n.z - me.z) / d];
      const link = n.zips?.find((z) => z.to === this.path[this.pathIdx + 1]);
      if (link) {
        this.mounting = { link, left: MOUNT_PATIENCE };
        return [0, 0];
      }
      this.pathIdx++;
    }
    this.crawling = false;
    const g = this.goal;
    if (g) {
      const d = Math.hypot(g.x - me.x, g.z - me.z);
      // The last node can be a step short of the goal, and a health pack is only picked up from close by.
      if (d > (this.path.length === 0 ? 1 : 0.4) && (this.path.length === 0 || (d < 3 && Math.abs(g.y - me.y) < 1))) return [(g.x - me.x) / d, (g.z - me.z) / d];
    }
    return [0, 0];
  }

  // Counts a stuck bot: after a stretch of trying to move and going nowhere it drops the path and jumps sideways for a moment.
  watch(dt: number, me: Spot, moving: boolean): { jump: boolean; side: number } {
    this.unstickLeft -= dt;
    this.stuckLeft -= dt;
    if (this.stuckLeft <= 0 && !this.rope.active) {
      this.stuckLeft = 1.5;
      if (moving && Math.hypot(me.x - this.stuckX, me.z - this.stuckZ) < 0.35) {
        this.stuckCount++;
        // A node can sit tight against a wall, so the first time it is skipped before the whole route is given up.
        if (this.stuckCount % 2 === 1 && this.pathIdx + 1 < this.path.length) this.pathIdx++;
        else this.clear();
        this.unstickLeft = 0.5 + this.stuckCount * 0.15;
        this.unstickSide = this.rnd() < 0.5 ? -1 : 1;
      } else this.stuckCount = Math.max(0, this.stuckCount - 1);
      this.stuckX = me.x;
      this.stuckZ = me.z;
    }
    return this.unstickLeft > 0 ? { jump: true, side: this.unstickSide } : { jump: false, side: 0 };
  }
}
