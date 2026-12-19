import * as C from './consts.ts';
import { MOD_RUSH } from './rules.ts';
import { EV_BLAST, EV_PAD, EV_PICK } from './sim.ts';
import type { Boat, Pickup, Sim } from './sim.ts';
import { round1 } from '../../../../web-shared/src/util.ts';

const HELD = [C.PICK_PAD, C.PICK_BLAST, C.PICK_ANCHOR];

export const holdsItem = (kind: number): boolean => HELD.includes(kind);

export function dropPad(sim: Sim, b: Boat): void {
  b.item = 0;
  sim.pads.push({ id: sim.nextId++, x: b.x, y: b.y, owner: b.slot, age: 0 });
  sim.events.push([EV_PAD, b.slot, ...sim.at(b.x, b.y)]);
}

// Throws every boat nearby outward, the user included only as the centre.
export function blast(sim: Sim, b: Boat): void {
  b.item = 0;
  for (const o of sim.boats) {
    if (!o?.alive || o === b) continue;
    const dx = o.x - b.x;
    const dy = o.y - b.y;
    const d = Math.hypot(dx, dy) || 0.001;
    if (d > C.BLAST_R) continue;
    const shield = o.bubble > 0 ? 0.3 : 1;
    const dv = ((C.BLAST_PUSH * (1 - d / C.BLAST_R) ** 0.6) / Math.sqrt(sim.mass(o))) * shield * (o.z > 0 ? 0.5 : 1);
    o.vx += (dx / d) * dv;
    o.vy += (dy / d) * dv;
    o.hitBy = b.slot;
    o.hitAge = 0;
  }
  sim.events.push([EV_BLAST, b.slot, ...sim.at(b.x, b.y)]);
}

export function collect(sim: Sim, b: Boat, k: Pickup): void {
  if (k.id < 0) return;
  if (holdsItem(k.kind) && b.item !== 0) return;
  if (k.kind === C.PICK_HEAVY) b.heavy = C.HEAVY_TIME;
  else if (k.kind === C.PICK_TURBO) b.turbo = C.TURBO_TIME;
  else if (k.kind === C.PICK_BUBBLE) b.bubble = C.BUBBLE_TIME;
  else if (k.kind === C.PICK_POGO) b.pogo = C.POGO_TIME;
  else if (k.kind === C.PICK_BUOY) b.buoy = C.BUOY_TIME;
  else b.item = k.kind;
  sim.events.push([EV_PICK, b.slot, k.kind, ...sim.at(k.x, k.y)]);
  k.id = -1;
}

export const pickupTimer = (sim: Sim): number => {
  const gap = C.PICKUP_EVERY * Math.max(0.6, sim.ring / C.R0) * (sim.mod === MOD_RUSH ? 0.45 : 1);
  return gap;
};

export function spawnPickup(sim: Sim): void {
  const [hw, hh] = sim.arena.half;
  const k = sim.ring / C.R0;
  for (let tries = 0; tries < 14; tries++) {
    const x = (sim.rand() * 2 - 1) * hw * k;
    const y = (sim.rand() * 2 - 1) * hh * k;
    if (sim.inside(x, y) < 3.4) continue;
    const blocked = sim.arena.rocks.some((r) => Math.hypot(r.x - x, r.y - y) < r.r + 2.4);
    const crowded = sim.boats.some((o) => o?.alive && Math.hypot(o.x - x, o.y - y) < 4) || sim.pickups.some((p) => Math.hypot(p.x - x, p.y - y) < 4);
    if (blocked || crowded) continue;
    const kind = Math.floor(sim.rand() * C.PICK_COUNT);
    sim.pickups.push({ id: sim.nextId++, kind, x: round1(x), y: round1(y), age: 0 });
    return;
  }
}
