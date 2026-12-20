import { FOES, type FoePart } from '../survival/foes.ts';

// What the night map draws in place of the ice-blue kit: the same boxes a shot is tested against, recoloured as ragged townsfolk, plus dressing that carries no hit.
export interface Drawn { box: FoePart['box']; color: number; glow: boolean; joint?: FoePart['joint'] }

// The eyes are the one weak spot drawn at this multiplier; the chest embers and sacs use 2.2.
const EYE_MUL = 2.5;
const SKIN = 0xb9b56a;
const SICK = 0xa3ad55;
const EYE = 0xffe14a;

// Colours by part index for each kind; the arms differ on purpose so that no two sides match.
const PAINT: number[][] = [
  [0x3b2e26, 0xa4562c, 0x6b4a32, SKIN, 0x5e4a2a, 0x3b2e26, SKIN, EYE],
  [0x9a7a3c, 0x4a3a28, 0xc9b36a, EYE],
  [0x4a3226, 0xcbbf98, 0x7a2a22, 0x8a3a22, 0x9aa65a, 0xb09a5a, 0xa8b060, EYE, 0xff8a2a],
  [0x2a2236, 0x6a2f7a, 0x55306a, SKIN, 0xc9d08a, 0x9dff4a, 0x59626b, 0x9dff4a],
  [0x35262a, 0x7a3a2a, 0xc29a4a, 0x8a6a3a, 0x5a3a2a, 0x7a3a2a, 0xb8b66a, 0xd8c27a, 0xd8c27a, 0xff6a2a, 0xff6a2a, 0xff6a2a],
  [0x4a3a50, 0xd8cdb0, 0xc9bf9a, 0xa89a74, 0xb9b56a, 0x9dff4a, 0x9dff4a, 0x9dff4a],
  [0xb3b84a, 0x5a4a2a, 0x9aa04a, 0xc0b060, 0xcfd080, 0xff6a2a, 0xff6a2a],
  [0x7a6a48, 0x3a2e22, 0xb5a870, EYE, 0x5a4a34, 0x6a5a40],
];

// Two eyes wider than the weak spot they sit on, so that a face still reads when the head is a few pixels across.
function eyes(p: FoePart, color: number): Drawn[] {
  const [x0, y0, z0, x1, y1, z1] = p.box;
  const mid = (x0 + x1) / 2;
  const wide = x1 - x0;
  const pair = (from: number, to: number): Drawn => ({ box: [mid + from * wide, y0, z0, mid + to * wide, y1, z1], color, glow: true, joint: 'head' });
  return [pair(-1, -0.22), pair(0.22, 1)];
}

export function townsfolk(kind: number): Drawn[] {
  const out: Drawn[] = [];
  FOES[kind].parts.forEach((p, i) => {
    const color = PAINT[kind][i] ?? p.color;
    if (p.glow && p.weak && p.mul === EYE_MUL) out.push(...eyes(p, color));
    else out.push({ box: p.box, color, glow: p.glow === true, joint: p.joint });
  });
  return out;
}
