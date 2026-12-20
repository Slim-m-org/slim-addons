import { rayBox } from '../rays.ts';
import { foePose, type FoePoseAnim } from '../render/foepose.ts';
import { FOES, foeFrame, type FoeHit, type FoeLimb, type FoePose, type FoeSpec } from './foes.ts';
import type { FoeView } from './mirror.ts';

// How far past the drawn body a shot still counts, by kind: the low quick ones are hard to hit and get the most.
export const HIT_PAD = [0.03, 0.14, 0.07, 0.03, 0.05, 0.04, 0.05, 0.14];

type Box = [number, number, number, number, number, number];
type Vec = [number, number, number];
interface Volume { box: Box; head: boolean; mul: number }

const rotX = (v: Vec, a: number): Vec => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const rotY = (v: Vec, a: number): Vec => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const rotZ = (v: Vec, a: number): Vec => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
const about = (v: Vec, c: Vec, f: (q: Vec) => Vec): Vec => {
  const q = f([v[0] - c[0], v[1] - c[1], v[2] - c[2]]);
  return [q[0] + c[0], q[1] + c[1], q[2] + c[2]];
};

const corners = (b: Box): Vec[] => [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): Vec => [b[x ? 3 : 0], b[y ? 4 : 1], b[z ? 5 : 2]])));

// Every pose a foe in this state can be drawn in: its walk at every point of the stride, the time into the move, and a hit rocking it or not.
function poses(kind: number, state: number): FoePoseAnim[] {
  const spec = FOES[kind];
  const out: FoePoseAnim[] = [];
  for (let age = 0; age <= 1.5; age += 0.15) {
    for (let g = 0; g < 8; g++) {
      for (const flinch of [0, 0.6]) {
        const v: FoeView = { id: 1, kind, x: 0, y: 0, z: 0, yaw: 0, state, hp: 1, phase: 0, speed: 1, dying: 0, cast: 0, age };
        out.push(foePose(v, spec, (g / 8) * Math.PI, flinch, g));
      }
    }
  }
  return out;
}

// Where a point of the foe's body is in the frame a shot is tested in (facing -z, the lean of the state taken out), for one pose.
function placed(p: Vec, joint: Vec | null, jointKind: string | undefined, spec: FoeSpec, a: FoePoseAnim): Vec {
  let q = p;
  if (joint) {
    q = about(q, joint, (r) => rotX(jointKind === 'head' ? rotY(r, a.headYaw) : r, jointKind === 'head' ? a.head : jointKind === 'armL' ? a.armL : a.armR));
  }
  q = [q[0] * a.scale * a.swell, q[1] * a.scale, q[2] * a.scale * a.swell];
  const hips: Vec = [0, spec.pivot, 0];
  q = about(q, hips, (r) => rotX(rotZ(r, a.roll), a.pitch));
  return rotY([q[0], q[1] + a.lift, q[2]], a.turn);
}

const SNAP = 0.05;

const contains = (a: Box, b: Box): boolean => a[0] <= b[0] && a[1] <= b[1] && a[2] <= b[2] && a[3] >= b[3] && a[4] >= b[4] && a[5] >= b[5];

// The box of a body of points in each pose, snapped so near ones are the same, and the ones inside another dropped: a short run of boxes that follows the swing and not one that holds the whole arc.
function follow(points: (a: FoePoseAnim) => Vec[], list: FoePoseAnim[]): Box[] {
  const seen = new Map<string, Box>();
  for (const a of list) {
    const out: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const q of points(a)) {
      for (let k = 0; k < 3; k++) {
        out[k] = Math.min(out[k], q[k]);
        out[k + 3] = Math.max(out[k + 3], q[k]);
      }
    }
    const snapped = out.map((v, k) => (k < 3 ? Math.floor(v / SNAP) : Math.ceil(v / SNAP)) * SNAP) as Box;
    seen.set(snapped.join(','), snapped);
  }
  const all = [...seen.values()];
  return all.filter((b, i) => !all.some((o, j) => j !== i && contains(o, b) && (!contains(b, o) || j < i)));
}

const grow = (b: Box, r: number): Box => [b[0] - r, b[1] - r, b[2] - r, b[3] + r, b[4] + r, b[5] + r];

// A long thin thing is cut along its length, so a leg on a slant or a spire is a run of small boxes and not one that holds the empty air round it.
const ROD = 0.25;

function lengthwise(b: Box): Box[] {
  const size = [b[3] - b[0], b[4] - b[1], b[5] - b[2]];
  const long = size.indexOf(Math.max(...size));
  const n = Math.max(1, Math.ceil(size[long] / ROD));
  const thin = Math.max(...size.filter((_, k) => k !== long)) < ROD;
  if (!thin || n === 1) return [b];
  return Array.from({ length: n }, (_, i) => {
    const out: Box = [...b];
    out[long] = b[long] + (size[long] * i) / n;
    out[long + 3] = b[long] + (size[long] * (i + 1)) / n;
    return out;
  });
}

// A limb is a line, so each short stretch of it gets a box of its own that follows the slant.
function limbBoxes(l: FoeLimb): Box[] {
  const r = Math.max(l.r0, l.r1);
  const n = Math.max(1, Math.ceil(Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1], l.to[2] - l.from[2]) / ROD));
  return Array.from({ length: n }, (_, i): Box => {
    const a = [0, 1, 2].map((k) => l.from[k] + ((l.to[k] - l.from[k]) * i) / n);
    const b = [0, 1, 2].map((k) => l.from[k] + ((l.to[k] - l.from[k]) * (i + 1)) / n);
    return [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r];
  });
}

// What a shot is tested against for a kind in a state: every part and every limb where it is drawn in each pose of that state, and a little more.
function build(kind: number, state: number): Volume[] {
  const spec = FOES[kind];
  const list = poses(kind, state);
  const pad = HIT_PAD[kind];
  const out: Volume[] = [];
  for (const p of spec.parts) {
    const joint = p.joint ? spec.pivots[p.joint] : null;
    for (const piece of lengthwise(p.box)) {
      for (const b of follow((a) => corners(piece).map((c) => placed(c, joint, p.joint, spec, a)), list)) out.push({ box: grow(b, pad), head: p.head === true || p.weak === true, mul: p.mul });
    }
  }
  spec.limbs.forEach((l, index) => {
    for (const piece of limbBoxes(l)) {
      const one = (a: FoePoseAnim): Vec[] => {
        const swing = l.kind === 'leg' ? a.legs * (index % 2 ? -1 : 1) : l.kind === 'arm' ? (l.from[0] < 0 ? a.armL : a.armR) + a.reach : 0;
        return corners(piece).map((c) => placed(about(c, l.from, (r) => rotX(r, swing)), null, undefined, spec, a));
      };
      for (const b of follow(one, list)) out.push({ box: grow(b, pad), head: false, mul: 1 });
    }
  });
  return out;
}

const cache = new Map<number, Volume[]>();

export function volumesOf(kind: number, state: number): Volume[] {
  const key = kind * 64 + state;
  let v = cache.get(key);
  if (!v) {
    v = build(kind, state);
    cache.set(key, v);
  }
  return v;
}

// Two volumes entered about together are a head and the body round it: the one worth more wins.
const TIE = 0.06;

export function hitFoe(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, kind: number, p: FoePose): FoeHit | null {
  const f = foeFrame(ox, oy, oz, dx, dy, dz, kind, p);
  if (!f) return null;
  const hits: Array<{ t: number; v: Volume }> = [];
  for (const v of volumesOf(kind, p.state)) {
    const t = rayBox(f.o[0], f.o[1], f.o[2], f.d[0], f.d[1], f.d[2], v.box[0], v.box[1], v.box[2], v.box[3], v.box[4], v.box[5]);
    if (t < Infinity) hits.push({ t, v });
  }
  if (hits.length === 0) return null;
  const first = Math.min(...hits.map((h) => h.t));
  const near = hits.filter((h) => h.t <= first + TIE);
  const best = near.reduce((a, b) => (b.v.mul > a.v.mul ? b : a), near[0]);
  return { t: best.t, head: best.v.head, mul: best.v.mul };
}
