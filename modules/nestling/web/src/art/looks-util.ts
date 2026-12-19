// SPDX-License-Identifier: MIT
import type { ArchNumbers } from './archetypes.ts';
import type { BirdLook, Pose, Shape } from './types.ts';

type Extra = Partial<Omit<BirdLook, 'shape' | 'pose' | 'size' | 'back' | 'belly' | 'head' | 'wing' | 'beak'>>;

export interface Plumage { back: string; belly: string; head: string; wing: string; beak: string }

/** Compact constructor so each species stays a few lines of data. */
export function look(shape: Shape, pose: Pose, size: number, p: Plumage, extra: Extra = {}, build?: Partial<ArchNumbers>, beak?: Partial<BirdLook['beak']>): BirdLook {
  return { shape, pose, size, back: p.back, belly: p.belly, head: p.head, wing: p.wing, beak: { c: p.beak, ...beak }, ...(build ? { build } : {}), ...extra };
}

export const P = (back: string, belly: string, head: string, wing: string, beak: string): Plumage => ({ back, belly, head, wing, beak });
