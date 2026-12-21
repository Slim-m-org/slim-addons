import { SPECS } from '../weapons/specs.ts';
import { buildGun } from './gunkit.ts';
import type { Gun, GunMaterials } from './guns.ts';

// By weapon number; the sentry, strike and thrust (8 to 10) are never held, so they stand in with the knife.
export const GUN_MAKERS: Array<(m: GunMaterials) => Gun> = SPECS.map((s) => (m) => buildGun(s.view.look, m));
