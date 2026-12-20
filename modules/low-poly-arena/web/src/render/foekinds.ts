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
export const TOWN = [0x8a8470, 0x6f7160, 0x7d6e62, 0x5f6454];
export const FROST = [0xb8d2e0, 0xa4c4d6, 0xc4dce8];

export const KINDS: RigKind[] = [
  { scale: SCALE[0], head: 0.72, tints: TOWN, eyes: 0xffd24a, hung: [], limp: 1 },
  { scale: SCALE[1], head: 0.72, tints: [0x7a6a48, 0x6a5c40], eyes: 0xffd24a, hung: [], limp: 0.3 },
  {
    scale: SCALE[2], head: 0.72, tints: [0x5e5a52, 0x67604e], eyes: 0xff8a2a, limp: 0.2,
    hung: [
      { bone: 'Torso', size: [0.5, 0.12, 0.34], at: [0, 0.05, 0.08], color: 0x59554c },
      { bone: 'UpperArmL', size: [0.16, 0.14, 0.2], at: [0.05, 0.02, 0], color: 0x4a463e },
      { bone: 'UpperArmR', size: [0.16, 0.14, 0.2], at: [-0.05, 0.02, 0], color: 0x4a463e },
      { bone: 'Torso', size: [0.28, 0.2, 0.1], at: [0, 0.12, -0.2], color: EMBER, glow: true },
    ],
  },
  {
    scale: SCALE[3], head: 0.72, tints: [0x5a5070, 0x4a4264], eyes: 0x9dff4a, limp: 0.4,
    hung: [{ bone: 'LowerArmR', size: [0.025, 0.025, 1.3], at: [0, 0, 0.25], color: 0x59626b }, { bone: 'LowerArmR', size: [0.08, 0.08, 0.08], at: [0, 0, 0.92], color: 0x9dff4a, glow: true }],
  },
  {
    scale: SCALE[4], head: 0.85, tints: [0x7a5a4a], eyes: EMBER, limp: 0.1,
    hung: [
      { bone: 'Head', size: [0.04, 0.2, 0.04], at: [0.06, 0.18, 0.03], color: BONE },
      { bone: 'Head', size: [0.04, 0.2, 0.04], at: [-0.06, 0.18, 0.03], color: BONE },
      { bone: 'Torso', size: [0.3, 0.2, 0.06], at: [0, 0.08, 0.14], color: EMBER, glow: true },
    ],
  },
  {
    scale: SCALE[5], head: 0.72, tints: [0x8a8a98, 0x7a7a8a], eyes: 0x9dff4a, limp: 0.4,
    hung: [{ bone: 'Head', size: [0.03, 1.1, 0.03], at: [0, 0.65, 0], color: 0x9dff4a, glow: true }],
  },
  {
    scale: SCALE[6], head: 0.72, tints: [0x8a8e4e, 0x7e8244], eyes: EMBER, limp: 0.3,
    hung: [
      { bone: 'Torso', size: [0.2, 0.18, 0.1], at: [0.15, 0.02, 0.14], color: EMBER, glow: true },
      { bone: 'Torso', size: [0.2, 0.18, 0.1], at: [-0.15, 0.02, 0.14], color: EMBER, glow: true },
    ],
  },
  { scale: SCALE[7], head: 0.72, tints: [0x6a5a86, 0x5a4a78], eyes: 0xff4adf, hung: [], limp: 0.2 },
];

export const CASTER_GLOW = CYAN;
