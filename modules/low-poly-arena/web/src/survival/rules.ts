import type { GameMode } from '../modes.ts';
import { SURVIVAL_MAP } from './layout.ts';
import { frameToWire, saveToWire, type FoeRec, type SvSave } from './pack.ts';
import { svOf } from './game.ts';
import { ownedList, reloadShare } from './shop.ts';

// Long Night: the host runs the waves; pages draw them from the frames.
export const SURVIVAL: GameMode = {
  label: 'Long Night (co-op waves)',
  map: SURVIVAL_MAP,
  noBots: true,
  noPvp: true,
  coop: true,
  seats: 4,
  loadoutFor: (host, ent) => ownedList(svOf(host).players.get(ent.slot)?.owned ?? 1),
  weaponFor: (host, ent) => ownedList(svOf(host).players.get(ent.slot)?.owned ?? 1)[0],
  reloadScale: (host, ent) => reloadShare(svOf(host).players.get(ent.slot) ?? { upg: 0, cards: 0 }),
  onRoundStart: (host) => svOf(host).reset(),
  step: (host, dt) => svOf(host).step(dt),
  onState: (host, ent, msg) => svOf(host).onState(ent, msg),
  pellet: (host, shooter, o, d, limit, seen, weapon) => svOf(host).pellet(shooter, o, d, limit, seen, weapon),
  blast: (host, by, at) => svOf(host).blast(by, at),
  shotEnd: (host, shooter) => svOf(host).shotEnd(shooter),
  frame: (host) => frameToWire(svOf(host).frame()),
  save: (host) => saveToWire(svOf(host).save()),
  adopted: (host, saved, seen) => svOf(host).restore(saved as SvSave | undefined, (seen as FoeRec[] | undefined) ?? []),
};
