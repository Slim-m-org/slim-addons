import { FOES, type FoePart } from '../survival/foes.ts';

// What the night map draws in place of the ice-blue kit: the same boxes a shot is tested against, recoloured as ragged townsfolk, plus dressing that carries no hit.
export interface Drawn { box: FoePart['box']; color: number; glow: boolean; joint?: FoePart['joint'] }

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

const rag = (box: FoePart['box'], color: number, joint?: FoePart['joint']): Drawn => ({ box, color, glow: false, joint });

const MOUTH = 0x241a16;
const RAGS: Drawn[][] = [
  [rag([-0.11, 1.6, -0.2, 0.09, 1.635, -0.185], MOUTH, 'head'), rag([-0.3, 0.55, 0.15, 0.3, 0.95, 0.25], 0x7a3f20), rag([-0.22, 0.6, -0.22, 0.22, 1.1, -0.18], 0xd0c49a), rag([-0.3, 1.3, 0.2, 0.3, 1.62, 0.44], 0x8a4a28), rag([-0.25, 1.84, -0.25, 0.25, 1.9, 0.21], 0x2c2420, 'head'), rag([-0.15, 1.9, -0.15, 0.15, 2.02, 0.13], 0x2c2420, 'head')],
  [rag([-0.09, 0.8, -0.34, 0.09, 0.88, -0.1], 0x2c2420, 'head'), rag([-0.18, 0.7, -0.1, 0.18, 0.8, 0.3], 0x6a5a38)],
  [rag([-0.42, 0.3, -0.48, 0.42, 1.4, -0.44], 0xd7ccaa), rag([-0.25, 2.08, -0.28, 0.25, 2.22, 0.22], 0xe0dcc8, 'head'), rag([-0.5, 1.0, -0.46, 0.5, 1.1, -0.42], 0x7a2a22)],
  [rag([-0.26, 0.3, 0.14, 0.26, 0.9, 0.23], 0x55306a), rag([-0.25, 1.88, -0.25, 0.25, 1.95, 0.23], 0x3a2048, 'head'), rag([-0.14, 1.95, -0.14, 0.14, 2.22, 0.14], 0x3a2048, 'head')],
  [rag([-0.35, 2.45, -0.35, 0.35, 2.52, 0.31], 0x1e1a1a, 'head'), rag([-0.22, 2.52, -0.22, 0.22, 2.95, 0.2], 0x1e1a1a, 'head'), rag([-0.78, 1.6, -0.53, 0.78, 1.76, -0.49], 0xd8b24a)],
  [rag([-0.2, 1.1, 0.14, 0.2, 1.7, 0.21], 0xe8e0c8), rag([-0.21, 1.7, 0.12, 0.21, 2.14, 0.2], 0x6a5a72, 'head')],
  [rag([-0.65, 0.9, -0.59, 0.65, 1.0, 0.59], 0x3a2a1a), rag([-0.3, 1.5, -0.2, 0.3, 1.62, 0.18], 0x8a9a3a)],
  [rag([-0.2, 0.7, 0.0, 0.2, 0.8, 0.4], 0x3a2e22)],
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
    if (p.glow && p.weak && p.joint === 'head') out.push(...eyes(p, color));
    else out.push({ box: p.box, color, glow: p.glow === true, joint: p.joint });
  });
  return [...out, ...RAGS[kind]];
}
