import { BufferGeometry, Color, Matrix4, Mesh, Vector3, type Bone, type Material, type Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder } from './geo.ts';
import { KINDS, type Shape } from './foekinds.ts';
import { FIT, SCALE_BASE } from './foeplan.ts';

// Proportions and low poly attachments of every foe, drawn at rest in the model's frame (metres, facing +z, left is +x) and then fixed to their bones.

type V = [number, number, number];
export type Role = 'trim' | 'glow' | 'eye';
export interface Piece {
  bone: string;
  role: Role;
  make: (g: GeoBuilder) => void;
}

const BONE = 0xcfc7ac;
const STONE = 0x59554c;
const DARK_STONE = 0x4a463e;
const FLESH = 0x3a2a26;
const EMBER = 0xff6a2a;
const ACID = 0x9dff4a;
const MAGENTA = 0xff4adf;
const BELLY = 0xc9b36a;
const SICK = 0x9aa04a;
// The middle of the body from front to back, and of the head.
const MID_Z = 0.08;
const HEAD: V = [-0.01, 1.66, 0.1];

// Bone scales for a kind; the torso is scaled uniformly so that the counter-scale on the neck and shoulders cancels it whatever their rest rotation.
export function shapeModel(model: Object3D, s: Shape): void {
  const bone = (n: string): Bone => model.getObjectByName(n) as Bone;
  bone('Head').scale.setScalar(s.head);
  bone('Torso').scale.setScalar(s.torso);
  for (const n of ['Neck', 'ShoulderL', 'ShoulderR']) bone(n).scale.setScalar(1 / s.torso);
  // Uniform, so that the bent forearm under it is scaled the same and not sheared; it also thickens or thins the arm with its length.
  for (const side of ['L', 'R']) bone(`UpperArm${side}`).scale.setScalar(s.arms);
}

const off = (a: V, x: number, y: number, z: number): V => [a[0] + x, a[1] + y, a[2] + z];

// A cone, or the tip of one, from one end to the other.
const spike = (g: GeoBuilder, from: V, to: V, r: number, hex: number, sides = 4): void => g.bar(from, to, r, 0.002, sides, hex, false);

// A curved horn or rib: bars from point to point, thinning towards the end.
function curve(g: GeoBuilder, points: V[], r: number, hex: number, sides = 5): void {
  for (let i = 0; i + 1 < points.length; i++) g.bar(points[i], points[i + 1], r * (1 - i / points.length), r * (1 - (i + 1) / points.length) + 0.002, sides, hex, false);
}

// A rough ball of twenty faces, each its own shade.
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO: V[] = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]];
const FACES = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
function sac(g: GeoBuilder, c: V, r: V, hex: number): void {
  const norm = Math.hypot(1, PHI);
  const keep = g.inside;
  g.inside = c;
  const base = new Color(hex);
  FACES.forEach((f, i) => {
    const shade = 0.88 + 0.24 * (((i * 7919) % 13) / 13);
    const p = f.map((k) => [c[0] + (ICO[k][0] / norm) * r[0], c[1] + (ICO[k][1] / norm) * r[1], c[2] + (ICO[k][2] / norm) * r[2]]);
    g.tri(p[0], p[1], p[2], base.clone().multiplyScalar(shade));
  });
  g.inside = keep;
}

// A torn strip of cloth, hung from its top edge and drawn from both sides.
function rag(g: GeoBuilder, top: V, across: V, drop: number, width: number, hex: number, out: V): void {
  const l = off(top, -across[0] * width, -across[1] * width, -across[2] * width);
  const r = off(top, across[0] * width, across[1] * width, across[2] * width);
  const bl = off(l, out[0] * 0.5 + across[0] * width * 0.5, -drop, out[2] * 0.5 + across[2] * width * 0.5);
  const br = off(r, out[0] + -across[0] * width * 0.8, -drop * 0.7, out[2] + -across[2] * width * 0.8);
  const c = new Color(hex);
  g.tri(l, r, br, c);
  g.tri(l, br, bl, c);
  g.tri(l, br, r, c);
  g.tri(l, bl, br, c);
}

// A fringe of torn cloth round the body at a height.
function fringe(g: GeoBuilder, y: number, rx: number, rz: number, drop: number, hex: number, n = 8): void {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const top: V = [Math.cos(a) * rx, y, MID_Z + Math.sin(a) * rz];
    const across: V = [-Math.sin(a), 0, Math.cos(a)];
    rag(g, top, across, drop * (0.7 + 0.6 * ((i * 5) % 3) / 2), (Math.PI * rx) / n, hex, [Math.cos(a) * 0.03, 0, Math.sin(a) * 0.03]);
  }
}

// A slack jaw hanging open under the head with a few teeth in it.
function jaw(g: GeoBuilder): void {
  g.block(-0.07, 1.45, 0.07, 0.05, 1.52, 0.2, FLESH, 0.008);
  for (let i = 0; i < 4; i++) g.box(-0.055 + i * 0.03, 1.52, 0.18, -0.04 + i * 0.03, 1.548, 0.195, BONE);
}

const piece = (bone: string, make: (g: GeoBuilder) => void, role: Role = 'trim'): Piece => ({ bone, role, make });
const pair = (bone: [string, string], make: (g: GeoBuilder, side: number) => void, role: Role = 'trim'): Piece[] => [1, -1].map((s) => piece(bone[s > 0 ? 0 : 1], (g) => make(g, s), role));

const RAGS = (hex: number): Piece[] => [piece('Abdomen', (g) => fringe(g, 1.12, 0.17, 0.12, 0.24, hex)), ...pair(['UpperArmL', 'UpperArmR'], (g, s) => rag(g, [s * 0.19, 1.46, MID_Z], [0, 0, 1], 0.3, 0.05, hex, [s * 0.03, 0, 0]))];
const JAW = piece('Head', jaw);

// Every spike of a back ridge, from the neck down, on the bone it is nearest.
const ridge = (hex: number, count: number, length: number, r: number, role: Role = 'trim'): Piece[] =>
  Array.from({ length: count }, (_, i) => {
    const y = 1.5 - i * (0.5 / count);
    return piece(y > 1.34 ? 'Chest' : y > 1.2 ? 'Torso' : 'Abdomen', (g) => spike(g, [-0.01, y, 0], [-0.01, y + 0.04, -length * (1 - i * 0.1)], r * (1 - i * 0.08), hex), role);
  });

const pauldrons = (): Piece[] =>
  pair(['Chest', 'Chest'], (g, s) => {
    g.block(s * 0.2 - 0.1, 1.45, -0.03, s * 0.2 + 0.1, 1.5, 0.19, STONE, 0.012);
    g.block(s * 0.2 - 0.075, 1.5, 0.0, s * 0.2 + 0.075, 1.55, 0.16, DARK_STONE, 0.012);
    spike(g, [s * 0.26, 1.54, MID_Z], [s * 0.38, 1.68, MID_Z - 0.02], 0.045, STONE);
  });

const hornsOf = (): Piece[] =>
  pair(['Head', 'Head'], (g, s) => {
    curve(g, [[HEAD[0] + s * 0.07, 1.74, 0.08], [HEAD[0] + s * 0.14, 1.8, 0.07], [HEAD[0] + s * 0.2, 1.84, 0.09], [HEAD[0] + s * 0.23, 1.89, 0.13]], 0.045, BONE);
  });

const ribsOf = (): Piece[] => [
  piece('Chest', (g) => {
    g.bar([-0.01, 1.52, 0.2], [-0.01, 1.28, 0.2], 0.016, 0.016, 4, BONE, false);
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) curve(g, [[-0.01, 1.49 - i * 0.065, 0.2], [-0.01 + s * 0.1, 1.49 - i * 0.065, 0.215], [-0.01 + s * 0.19, 1.485 - i * 0.065, 0.13], [-0.01 + s * 0.2, 1.48 - i * 0.065, 0.03]], 0.014, BONE, 4);
  }),
];

// A spire of light over the head: a tall shard with a crown of shorter ones.
const spireOf = (): Piece[] => [
  piece('Head', (g) => {
    spike(g, [HEAD[0], 1.78, HEAD[2]], [HEAD[0], 2.12, HEAD[2]], 0.03, ACID, 5);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      spike(g, [HEAD[0] + Math.cos(a) * 0.05, 1.78, HEAD[2] + Math.sin(a) * 0.05], [HEAD[0] + Math.cos(a) * 0.1, 1.98 + 0.04 * (i % 2), HEAD[2] + Math.sin(a) * 0.1], 0.02, ACID, 4);
    }
  }, 'glow'),
];

const sacs = (): Piece[] => [
  piece('Chest', (g) => {
    sac(g, [-0.1, 1.4, -0.07], [0.13, 0.12, 0.12], BELLY);
    sac(g, [0.11, 1.32, -0.08], [0.12, 0.11, 0.11], SICK);
    sac(g, [0.22, 1.5, 0.05], [0.08, 0.07, 0.08], BELLY);
    sac(g, [-0.24, 1.5, 0.05], [0.08, 0.07, 0.08], SICK);
  }),
  piece('Abdomen', (g) => {
    sac(g, [0, 1.16, -0.07], [0.12, 0.11, 0.11], BELLY);
    sac(g, [0.03, 1.1, 0.2], [0.11, 0.1, 0.1], SICK);
  }),
  piece('Torso', (g) => {
    sac(g, [0.14, 1.3, 0.2], [0.06, 0.06, 0.06], EMBER);
    sac(g, [-0.16, 1.3, 0.2], [0.06, 0.06, 0.06], EMBER);
  }, 'glow'),
];

// A robe that hangs from the hips: long behind, short in front so that the legs are free to walk.
const robeOf = (): Piece[] => [
  piece('Hips', (g) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const front = (Math.sin(a) + 1) / 2;
      const drop = 0.85 - front * 0.45 - (i % 2) * 0.09;
      const top: V = [Math.cos(a) * 0.2, 1.04, MID_Z + Math.sin(a) * 0.15];
      rag(g, top, [-Math.sin(a), 0, Math.cos(a)], drop, 0.13, i % 3 ? 0x3a2e5a : 0x2e2548, [Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1]);
    }
  }),
  ...pair(['UpperArmL', 'UpperArmR'], (g, s) => rag(g, [s * 0.2, 1.45, MID_Z], [0, 0, 1], 0.42, 0.06, 0x3a2e5a, [s * 0.04, 0, 0])),
];

const staffOf = (): Piece[] => [
  piece('LowerArmR', (g) => {
    g.bar([-0.215, 0.5, 0.14], [-0.215, 1.6, 0.14], 0.02, 0.016, 5, 0x59626b, false);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      spike(g, [-0.215, 1.6, 0.14], [-0.215 + Math.cos(a) * 0.06, 1.72, 0.14 + Math.sin(a) * 0.06], 0.016, 0x59626b);
    }
  }),
  piece('LowerArmR', (g) => sac(g, [-0.215, 1.66, 0.14], [0.055, 0.055, 0.055], ACID), 'glow'),
];

const crestOf = (): Piece[] => [...ridge(STONE, 5, 0.17, 0.07), piece('Torso', (g) => g.box(-0.07, 1.26, -0.07, 0.05, 1.36, -0.02, EMBER), 'glow')];

const bossGear = (): Piece[] => [
  ...hornsOf(),
  ...pair(['Chest', 'Chest'], (g, s) => {
    spike(g, [s * 0.22, 1.5, MID_Z], [s * 0.3, 1.74, MID_Z - 0.05], 0.05, BONE);
    spike(g, [s * 0.24, 1.46, MID_Z], [s * 0.4, 1.58, MID_Z - 0.04], 0.04, BONE);
  }),
  ...ridge(EMBER, 6, 0.2, 0.05, 'glow'),
  piece('Torso', (g) => g.box(-0.07, 1.26, 0.19, 0.05, 1.34, 0.23, EMBER), 'glow'),
];

// What each body wears that the model lacks: a scarf, a conductor's cap.
const CLOTHES: Piece[][] = [
  [piece('Neck', (g) => g.box(-0.095, 1.48, 0.02, 0.075, 1.55, 0.17, 0x3a2f35))],
  [],
  [piece('Head', (g) => g.box(-0.115, 1.76, -0.02, 0.095, 1.81, 0.23, 0x23262e)), piece('Head', (g) => g.box(-0.09, 1.74, 0.2, 0.07, 1.765, 0.31, 0x16181d))],
];

const eyes = (hex: number): Piece[] => pair(['Head', 'Head'], (g, s) => g.box(HEAD[0] + s * 0.045 - 0.02, 1.665, 0.215, HEAD[0] + s * 0.045 + 0.02, 1.691, 0.24, hex), 'eye');

// The pieces of each kind, in the order of the kinds.
const KIT: Array<(eye: number) => Piece[]> = [
  (e) => [...RAGS(0x4a3a2e), JAW, ...eyes(e)],
  (e) => [...RAGS(0x3a3a32), JAW, ...ridge(BONE, 3, 0.1, 0.035), ...eyes(e)],
  (e) => [...crestOf(), ...pauldrons(), piece('Chest', (g) => g.block(-0.16, 1.3, 0.19, 0.14, 1.47, 0.235, DARK_STONE, 0.012)), ...eyes(e)],
  (e) => [...robeOf(), ...staffOf(), ...eyes(e)],
  (e) => [...bossGear(), ...eyes(e)],
  (e) => [...ribsOf(), ...spireOf(), JAW, ...eyes(e)],
  (e) => [...sacs(), ...eyes(e)],
  (e) => [...RAGS(0x2e2a44), JAW, ...ridge(MAGENTA, 4, 0.1, 0.04, 'glow'), ...eyes(e)],
];

const raw = new Map<number, Piece[]>();
const rawKit = (kind: number): Piece[] => raw.get(kind) ?? (raw.set(kind, KIT[kind](KINDS[kind].eyes)), raw.get(kind)!);

const cache = new Map<Piece, BufferGeometry>();
export const geometryOf = (p: Piece): BufferGeometry => {
  let geo = cache.get(p);
  if (!geo) {
    const g = new GeoBuilder();
    p.make(g);
    cache.set(p, (geo = g.build()));
  }
  return geo;
};

// The bones along the spine that a foe's body moves as nearly one piece; what is built on them is drawn as one mesh on the middle one.
const SPINE = ['Chest', 'Torso', 'Abdomen'];
const seat = (bone: string): string => (SPINE.includes(bone) ? 'Torso' : bone);

// Pieces on one bone in one role are drawn as one mesh, so that a foe is a handful of draw calls and not a few dozen.
function merged(list: Piece[]): Piece[] {
  const by = new Map<string, Piece[]>();
  for (const p of list) {
    const key = `${seat(p.bone)}|${p.role}`;
    by.set(key, [...(by.get(key) ?? []), p]);
  }
  return [...by.values()].map((group) => (group.length === 1 ? { ...group[0], bone: seat(group[0].bone) } : { bone: seat(group[0].bone), role: group[0].role, make: (g: GeoBuilder): void => group.forEach((p) => p.make(g)) }));
}

const made = new Map<string, Piece[]>();
// The pieces a kind wears on a body, the same objects every time so that their geometry is shared.
export function piecesOf(kind: number, body: number): Piece[] {
  const key = `${kind}.${body}`;
  let out = made.get(key);
  if (!out) made.set(key, (out = merged([...KIT[kind](KINDS[kind].eyes), ...CLOTHES[body]])));
  return out;
}

export const triangles = (pieces: Piece[]): number => pieces.reduce((n, p) => n + geometryOf(p).getAttribute('position').count / 3, 0);

// Puts the pieces on a model at rest: each is placed where it was drawn and made a child of its bone without moving.
export function dressModel(model: Object3D, pieces: Piece[], material: (role: Role) => Material): void {
  model.updateMatrixWorld(true);
  for (const p of pieces) {
    const mesh = new Mesh(geometryOf(p), material(p.role));
    mesh.castShadow = false;
    mesh.name = `${p.bone}|${p.role}`;
    model.add(mesh);
    mesh.updateMatrixWorld(true);
    (model.getObjectByName(p.bone) as Bone).attach(mesh);
  }
}

// What the box foes wear: the kit's pieces on the given bones that lie wholly inside the hit boxes, put in the host's frame (facing -z, scaled like the hit boxes) about a pivot. Null when there are none.
const fallbacks = new Map<string, BufferGeometry | null>();
export function fallbackGeometry(kind: number, scale: V, pivot: V, bones: string[], role: Role, boxes: number[][]): BufferGeometry | null {
  const key = `${kind}|${pivot.join()}|${bones.join()}|${role}`;
  if (fallbacks.has(key)) return fallbacks.get(key)!;
  const f = FIT / SCALE_BASE;
  const into = new Matrix4().makeScale(-scale[0] * f, scale[1] * f, -scale[2] * f);
  const about = new Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]);
  const v = new Vector3();
  const fits = (g: BufferGeometry): boolean => {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (!boxes.some((b) => v.x >= b[0] && v.y >= b[1] && v.z >= b[2] && v.x <= b[3] && v.y <= b[4] && v.z <= b[5])) return false;
    }
    return true;
  };
  const geos = rawKit(kind)
    .filter((p) => p.role === role && bones.includes(p.bone))
    .map((p) => geometryOf(p).clone().applyMatrix4(into))
    .filter(fits)
    .map((g) => g.applyMatrix4(about));
  const out = geos.length ? mergeGeometries(geos) : null;
  fallbacks.set(key, out);
  return out;
}
