import type { Sound } from './audio.ts';
import { POD_TINT } from './render/pods.ts';
import type { Scene3D } from './render/scene.ts';
import { ITEM_FLARE, ITEM_MINE, ITEM_QUAKE, ITEM_SEEKER } from './wire.ts';

export const HIT_TEXT: Record<number, (by: string) => string> = {
  [ITEM_FLARE]: (by) => (by ? `Flared by ${by}` : 'Hit by a flare'),
  [ITEM_SEEKER]: (by) => (by ? `Seeker from ${by}` : 'Hit by a seeker'),
  [ITEM_MINE]: () => 'Mine',
  [ITEM_QUAKE]: (by) => (by ? `Quake from ${by}` : 'Quake'),
};

// The flash and the thud of a pod going off at a spot on the road, louder the closer it is to the camera.
export function blast(scene: Scene3D, sound: Sound, kind: number, x: number, z: number): void {
  const cam = scene.camera.position;
  const near = Math.max(0, 1 - Math.hypot(x - cam.x, z - cam.z) / 90);
  if (near <= 0) return;
  const y = scene.groundAt(x, z) + 0.6;
  scene.fx.burst(x, y, z, POD_TINT[kind] ?? 0xffffff, kind === ITEM_MINE ? 46 : 26);
  if (kind !== ITEM_SEEKER) for (let i = 0; i < 5; i++) scene.fx.soft.spawn(x + (Math.random() - 0.5) * 3, y, z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, 1.2, (Math.random() - 0.5) * 3, 0.8, 0.9, 0x9a9488, 0.4, 1.4, 0);
  sound.boom(near);
  if (near > 0.6) scene.kick(0.3 * near);
}

// What a launch looks and sounds like: the player's own at full volume, a rival's only when it is close.
export function launchFx(scene: Scene3D, sound: Sound, item: number, at: { x: number; z: number } | null, mine: boolean): void {
  const cam = scene.camera.position;
  const dist = at ? Math.hypot(at.x - cam.x, at.z - cam.z) : Infinity;
  if (mine) sound.use(item);
  else if (dist < 70) sound.use(item, true);
  if (!at || dist >= 70 || item < ITEM_FLARE) return;
  scene.fx.burst(at.x, scene.groundAt(at.x, at.z) + 0.8, at.z, POD_TINT[item] ?? 0xffffff, item === ITEM_QUAKE ? 8 : 16);
  if (mine) scene.kick(item === ITEM_QUAKE ? 0.7 : 0.25);
}
