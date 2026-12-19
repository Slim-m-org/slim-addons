// SPDX-License-Identifier: MIT
import type { BirdLook } from './types.ts';
import { CANOPY } from './looks-canopy.ts';
import { CRAG } from './looks-crag.ts';
import { HEATH } from './looks-heath.ts';
import { REEDS } from './looks-reeds.ts';

export const LOOKS: Record<string, BirdLook> = { ...CANOPY, ...REEDS, ...HEATH, ...CRAG };
