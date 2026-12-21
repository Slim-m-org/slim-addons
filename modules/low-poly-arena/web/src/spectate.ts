import { raycastWorld } from './combat.ts';
import type { ViewEnt } from './interp.ts';
import { dirFrom } from './util.ts';
import type { World } from './world.ts';

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }

const BEHIND = 4.2;
const ORBIT_MS = 26000;

// Who a player who is out can watch: everybody who is on their feet or on the floor, and not waiting for a seat themselves.
export const watchable = (views: readonly ViewEnt[], mySlot: number): ViewEnt[] =>
  views.filter((v) => v.alive && !v.watching && v.slot !== mySlot).sort((a, b) => a.slot - b.slot);

// Follows one living player, moves to the next or the one before on request, and keeps the choice while that player lives.
export class Spectator {
  private slot = -1;
  private first = false;
  private lookAt = 0;

  // The player to watch now, or null when nobody is left.
  target(views: readonly ViewEnt[], mySlot: number): ViewEnt | null {
    const pool = watchable(views, mySlot);
    if (pool.length === 0) {
      this.slot = -1;
      return null;
    }
    const kept = pool.find((v) => v.slot === this.slot);
    if (kept) return kept;
    this.slot = pool[0].slot;
    return pool[0];
  }

  // A step of 1 goes to the next player, -1 to the one before.
  step(views: readonly ViewEnt[], mySlot: number, by: number): void {
    const pool = watchable(views, mySlot);
    if (pool.length === 0 || by === 0) return;
    const at = pool.findIndex((v) => v.slot === this.slot);
    this.slot = pool[(Math.max(0, at) + (at < 0 ? 0 : by) + pool.length * 4) % pool.length].slot;
  }

  toggleView(): void {
    this.first = !this.first;
  }

  // Behind the shoulder of the watched player, or through their eyes.
  follow(v: ViewEnt, world: World): Pose {
    const eye = v.y + (v.crouch ? 1.15 : 1.65);
    if (this.first) return { x: v.x, y: eye, z: v.z, yaw: v.yaw, pitch: v.pitch, roll: 0 };
    const d = dirFrom(v.yaw, v.pitch * 0.5);
    const wall = raycastWorld(world, v.x, eye + 0.3, v.z, -d[0], -d[1], -d[2], BEHIND);
    const back = Math.max(0.4, (wall?.t ?? BEHIND) - 0.3);
    return { x: v.x - d[0] * back, y: eye + 0.3 - d[1] * back, z: v.z - d[2] * back, yaw: v.yaw, pitch: v.pitch * 0.5, roll: 0 };
  }

  // With nobody left: a slow turn around the spot where the player fell.
  lastLook(at: { x: number; y: number; z: number }, timeMs: number): Pose {
    const a = (timeMs / ORBIT_MS) * Math.PI * 2;
    const r = 5.5;
    const x = at.x + Math.sin(a) * r;
    const z = at.z + Math.cos(a) * r;
    const y = at.y + 2.6;
    return { x, y, z, yaw: Math.atan2(-(at.x - x), -(at.z - z)), pitch: -Math.atan2(y - (at.y + 0.8), r), roll: 0 };
  }

  get firstPerson(): boolean {
    return this.first;
  }

  // Stamp of the last time the page asked for a switch, so one press is one step.
  swallow(now: number): boolean {
    if (now - this.lookAt < 160) return false;
    this.lookAt = now;
    return true;
  }
}

// What the line at the top says: who is watched, and when the watcher is back.
export function watchLine(name: string | null, out: boolean, unit = 'wave'): string {
  if (name === null) return out ? `Out - back next ${unit}` : `Waiting for the next ${unit}`;
  return out ? `Watching ${name} - back next ${unit}` : `Watching ${name} - in next ${unit}`;
}
