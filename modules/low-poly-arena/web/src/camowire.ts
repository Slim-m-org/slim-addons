import { CAMO_MAX } from './camo.ts';
import type { HostEnt } from './host.ts';

const chosen = new WeakMap<HostEnt, number>();

// A player's camo is theirs to choose and the host only carries it, so out-of-range values are dropped.
export function setCamo(ent: HostEnt, id: number): void {
  if (ent.kind === 0 && Number.isInteger(id) && id >= 0 && id <= CAMO_MAX) chosen.set(ent, id);
}

export const camoOf = (ent: HostEnt): number => chosen.get(ent) ?? 0;
