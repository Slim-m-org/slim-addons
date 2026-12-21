import { SCALE } from '../survival/foemodels.ts';

// How each kind of foe is cut from the one zombie: its size, its proportions, its colours and its eyes. What is built on its bones is in foekit.ts.

// Bone scales, so that a kind is built differently and not merely stretched: the head, the torso's girth and length, the arms and the legs, plus how far it hunches forward in radians.
export interface Shape {
  head: number;
  torso: [number, number];
  arms: number;
  legs: number;
  hunch: number;
}

// What a kind's cloth is dyed towards, one colour per variant, and how its skin is tinted.
export interface Palette {
  skin: number;
  cloth: number[];
}

export interface RigKind {
  scale: [number, number, number];
  shape: Shape;
  palette: Palette;
  eyes: number;
  // How far it lists and shuffles, so that the heavy ones do not move like the light ones.
  limp: number;
  // How many colourings a body is cut in, so that a crowd is not one face.
  variants: number;
}

const EMBER = 0xff6a2a;
const ACID = 0x9dff4a;

const RAGS = [0x6a3524, 0x3f4630, 0x4a3a5a, 0x2f4a52, 0x6a5a2e, 0x4a2a2a, 0x3a3a44];

export const KINDS: RigKind[] = [
  { scale: SCALE[0], shape: { head: 0.86, torso: [1, 1], arms: 1, legs: 1, hunch: 0.05 }, palette: { skin: 0xe6e2cc, cloth: RAGS }, eyes: 0xffd24a, limp: 1, variants: 4 },
  { scale: SCALE[1], shape: { head: 0.8, torso: [0.9, 0.95], arms: 1.12, legs: 1, hunch: 0 }, palette: { skin: 0xd0ccbc, cloth: [0x4a4636, 0x3a3a32] }, eyes: 0xffd24a, limp: 0.3, variants: 2 },
  { scale: SCALE[2], shape: { head: 0.72, torso: [1.24, 1.04], arms: 1.06, legs: 0.96, hunch: 0.1 }, palette: { skin: 0xa8a090, cloth: [0x4a463e, 0x57524a] }, eyes: 0xff8a2a, limp: 0.2, variants: 2 },
  { scale: SCALE[3], shape: { head: 0.86, torso: [0.92, 1.04], arms: 1, legs: 1.04, hunch: 0.02 }, palette: { skin: 0xdcd8ec, cloth: [0x4a3a6a, 0x3a3060, 0x2a3a5a] }, eyes: ACID, limp: 0.4, variants: 3 },
  { scale: SCALE[4], shape: { head: 0.98, torso: [1.1, 1.04], arms: 1.06, legs: 1, hunch: 0.03 }, palette: { skin: 0xc4a494, cloth: [0x4a2a24] }, eyes: EMBER, limp: 0.1, variants: 1 },
  { scale: SCALE[5], shape: { head: 0.8, torso: [0.8, 1.06], arms: 1.04, legs: 1.05, hunch: 0.04 }, palette: { skin: 0xc8c8d8, cloth: [0x4a4a60, 0x3a4a58] }, eyes: ACID, limp: 0.4, variants: 2 },
  { scale: SCALE[6], shape: { head: 0.8, torso: [1.4, 0.96], arms: 0.82, legs: 0.92, hunch: 0.14 }, palette: { skin: 0xd8c4b0, cloth: [0x5a4a2a, 0x4a4a2a] }, eyes: EMBER, limp: 0.3, variants: 2 },
  { scale: SCALE[7], shape: { head: 0.9, torso: [0.9, 0.95], arms: 1.06, legs: 1, hunch: 0 }, palette: { skin: 0xbcb6d4, cloth: [0x3a2e4a, 0x2e2a44] }, eyes: 0xff4adf, limp: 0.2, variants: 2 },
];
