import { SCALE } from '../survival/foemodels.ts';

// How each kind of foe is cut from the one zombie: its size, its colour, and what is hung on its bones. The model faces +z, so a
// thing hung at negative z sits on a foe's back.

export interface Hung {
  bone: string;
  // Box size and where its centre sits in the bone's own frame, in model units.
  size: [number, number, number];
  at: [number, number, number];
  color: number;
  glow?: boolean;
}

export interface RigKind {
  scale: [number, number, number];
  head: number;
  // Multiplied into the vertex colours; one per variant so a crowd is not one face.
  tints: number[];
  eyes: number;
  hung: Hung[];
  // How far it lists and shuffles, so that the heavy ones do not move like the light ones.
  limp: number;
}

const EMBER = 0xff6a2a;
const CYAN = 0x7fe9ff;
const BONE = 0xcfc7ac;

// Night map tints: rotten skin, grave dirt, wet cloth.
export const TOWN = [0xb4b8bc, 0xa0a6a8, 0xb6aea6, 0x9298a2, 0xa8aca4, 0x8e9498, 0xb0a8a0];
export const FROST = [0xb8d2e0, 0xa4c4d6, 0xc4dce8];

export const KINDS: RigKind[] = [
  { scale: SCALE[0], head: 0.86, tints: TOWN, eyes: 0xffd24a, hung: [], limp: 1 },
  { scale: SCALE[1], head: 0.86, tints: [0x9c9488, 0x8a8478], eyes: 0xffd24a, hung: [], limp: 0.3 },
  {
    scale: SCALE[2], head: 0.86, tints: [0x5e5a52, 0x67604e], eyes: 0xff8a2a, limp: 0.2,
    hung: [
      { bone: 'Torso', size: [0.5, 0.12, 0.34], at: [0, 0.05, 0.08], color: 0x59554c },
      { bone: 'UpperArmL', size: [0.16, 0.14, 0.2], at: [0.05, 0.02, 0], color: 0x4a463e },
      { bone: 'UpperArmR', size: [0.16, 0.14, 0.2], at: [-0.05, 0.02, 0], color: 0x4a463e },
      { bone: 'Torso', size: [0.16, 0.12, 0.06], at: [0, 0.12, -0.2], color: EMBER, glow: true },
    ],
  },
  {
    scale: SCALE[3], head: 0.86, tints: [0x5a5070, 0x4a4264], eyes: 0x9dff4a, limp: 0.4,
    hung: [{ bone: 'LowerArmR', size: [0.025, 0.025, 1.3], at: [0, 0, 0.25], color: 0x59626b }, { bone: 'LowerArmR', size: [0.08, 0.08, 0.08], at: [0, 0, 0.92], color: 0x9dff4a, glow: true }],
  },
  {
    scale: SCALE[4], head: 0.95, tints: [0x8c7468], eyes: EMBER, limp: 0.1,
    hung: [
      { bone: 'Head', size: [0.04, 0.2, 0.04], at: [0.06, 0.18, 0.03], color: BONE },
      { bone: 'Head', size: [0.04, 0.2, 0.04], at: [-0.06, 0.18, 0.03], color: BONE },
      { bone: 'Torso', size: [0.14, 0.1, 0.04], at: [0, 0.08, 0.14], color: EMBER, glow: true },
    ],
  },
  {
    scale: SCALE[5], head: 0.86, tints: [0x8a8a98, 0x7a7a8a], eyes: 0x9dff4a, limp: 0.4,
    hung: [{ bone: 'Head', size: [0.03, 1.1, 0.03], at: [0, 0.65, 0], color: 0x9dff4a, glow: true }],
  },
  {
    scale: SCALE[6], head: 0.86, tints: [0xc0aca0, 0xb09c92], eyes: EMBER, limp: 0.3,
    hung: [
      { bone: 'Torso', size: [0.11, 0.1, 0.06], at: [0.15, 0.02, 0.14], color: EMBER, glow: true },
      { bone: 'Torso', size: [0.11, 0.1, 0.06], at: [-0.15, 0.02, 0.14], color: EMBER, glow: true },
    ],
  },
  { scale: SCALE[7], head: 0.86, tints: [0x8a84a0, 0x7c7694], eyes: 0xff4adf, hung: [], limp: 0.2 },
];

// What each of the three bodies has on that the model lacks, in metres in the bone's own frame: a scarf, a conductor's cap, a coat's hem.
export const CLOTHES: Hung[][] = [
  [{ bone: 'Neck', size: [0.17, 0.06, 0.17], at: [0, 0.02, 0.03], color: 0x3a2f35 }],
  [],
  [{ bone: 'Head', size: [0.2, 0.05, 0.21], at: [0, 0.255, 0.02], color: 0x23262e }, { bone: 'Head', size: [0.17, 0.015, 0.08], at: [0, 0.235, 0.14], color: 0x16181d }],
];

export const CASTER_GLOW = CYAN;
