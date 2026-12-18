import { newBody, stepBody } from './physics.ts';
import { SIM_DT } from './consts.ts';
import type { World } from './world.ts';
import { cableOf, ZIP_ENDS, ZIP_HANG, ZIP_SPEED, ZipRide } from './zipline.ts';
import type { NavNode } from './nav.ts';

export interface ZipLink { to: number; line: number; yaw: number; cost: number; tx: number; tz: number }

// How far from a cable end a grab may still count as the start of its ride.
const MOUNT_SLACK = 3;
const LAND_REACH = 4;

function nearestWalkable(nodes: NavNode[], x: number, y: number, z: number, maxXz: number, maxY: number): number {
  let best = -1;
  let bd = Infinity;
  nodes.forEach((n, i) => {
    if (n.links.length === 0) return;
    const dxz = Math.hypot(n.x - x, n.z - z);
    const dy = Math.abs(n.y - y);
    if (dxz > maxXz || dy > maxY) return;
    const d = dxz + dy * 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

// Where a body let go at the end of a ride comes down.
function landing(w: World, x: number, y: number, z: number, vx: number, vy: number, vz: number): [number, number, number] | null {
  const b = newBody(x, y, z);
  b.onGround = false;
  b.vx = vx;
  b.vy = vy;
  b.vz = vz;
  for (let i = 0; i < 480; i++) {
    stepBody(w, b, { fwd: 0, side: 0, yaw: 0, jump: false, sprint: false, crouch: false }, SIM_DT);
    if (b.onGround) return [b.x, b.y, b.z];
  }
  return null;
}

// The walkable node, among the closest few, from which walking at the cable start gets the hands on the cable.
function findMount(w: World, nodes: NavNode[], line: number, dir: 1 | -1, yaw: number, mx: number, my: number, mz: number): { from: number } | null {
  const near = nodes
    .map((n, from) => ({ from, d: Math.hypot(n.x - mx, n.z - mz) + Math.abs(n.y - my) }))
    .filter((o) => nodes[o.from].links.length > 0 && o.d < 8)
    .sort((a, b) => a.d - b.d)
    .slice(0, 6);
  for (const o of near) {
    const n = nodes[o.from];
    const body = newBody(n.x, n.y, n.z);
    for (let i = 0; i < 90; i++) {
      const r = ZipRide.reach(w, body, yaw);
      if (r && r.line === line && r.dir === dir) return { from: o.from };
      stepBody(w, body, { fwd: 1, side: 0, yaw: Math.atan2(n.x - mx, n.z - mz), jump: false, sprint: false, crouch: false }, SIM_DT);
    }
  }
  return null;
}

// A rider grabs at one cable end and lets go at the other, so each cable is two one-way links between walkable nodes.
export function addZipLinks(w: World, nodes: NavNode[]): void {
  w.ziplines.forEach((line, li) => {
    const c = cableOf(line);
    for (const dir of [1, -1] as const) {
      const s0 = dir > 0 ? ZIP_ENDS : c.len - ZIP_ENDS;
      const s1 = dir > 0 ? c.len - ZIP_ENDS : ZIP_ENDS;
      const yaw = Math.atan2(-c.ux * dir, -c.uz * dir);
      const at = (s: number): [number, number, number] => [c.ax + c.ux * s, c.ay + c.uy * s - ZIP_HANG, c.az + c.uz * s];
      const [mx, my, mz] = at(s0 + 0.5);
      const mount = findMount(w, nodes, li, dir, yaw, mx, my, mz);
      if (!mount) continue;
      const [ex, ey, ez] = at(s1);
      const down = landing(w, ex, ey, ez, c.ux * ZIP_SPEED * dir, c.uy * ZIP_SPEED * dir, c.uz * ZIP_SPEED * dir);
      if (!down) continue;
      const to = nearestWalkable(nodes, down[0], down[1], down[2], LAND_REACH, 2);
      if (to < 0 || to === mount.from) continue;
      (nodes[mount.from].zips ??= []).push({ to, line: li, yaw, cost: c.len * 0.35, tx: mx, tz: mz });
    }
  });
}
