import { cometFlag } from './items.ts';
import type { Kart } from './kart.ts';
import { FLAG_BOOST, FLAG_DRIFT_L, FLAG_DRIFT_R, FLAG_SHIELD, FLAG_SPIN, type Report } from './wire.ts';

// The bits of a kart's state that other pages draw: drift, boost, shield, spin and comet.
export function reportFlags(k: Kart): number {
  const drift = k.drift < 0 ? FLAG_DRIFT_L : k.drift > 0 ? FLAG_DRIFT_R : 0;
  return drift | (k.boostT > 0 ? FLAG_BOOST : 0) | (k.shieldT > 0 ? FLAG_SHIELD : 0) | (k.spinT > 0 ? FLAG_SPIN : 0) | cometFlag(k);
}

// The kart as a page tells the host where it is.
export const reportOf = (k: Kart): Report => ({ x: k.x, z: k.z, yaw: k.yaw, vx: k.vx, vz: k.vz, flags: reportFlags(k) });
