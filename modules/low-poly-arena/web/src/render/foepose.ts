import { KIND_BLISTER, KIND_CRAWLER, KIND_SKITTER, KIND_WAILER, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DROP, ST_DYING, ST_RISE, ST_SCALE, sinkOf, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP, type FoeSpec } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';

// How a foe holds itself this frame, from what it is doing and how long it has been doing it. Angles are about the x axis, so a
// negative arm is raised over the head and a positive one swings down and forward. All of them are zero for a foe standing at rest.
export interface FoePoseAnim {
  // Extra lean of the whole body on top of the one a shot is tested against, a sway to the side, a turn, and how far it has dropped.
  pitch: number;
  roll: number;
  turn: number;
  lift: number;
  scale: number;
  swell: number;
  head: number;
  headYaw: number;
  armL: number;
  armR: number;
  // How far the long thin arms hold out in front on top of the swing, for foes that shamble with their hands out.
  reach: number;
  legs: number;
}

const ease = (k: number): number => k * k * (3 - 2 * k);
const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));

export const REST: FoePoseAnim = { pitch: 0, roll: 0, turn: 0, lift: 0, scale: 1, swell: 1, head: 0, headYaw: 0, armL: 0, armR: 0, reach: 0, legs: 0 };

const FALL = 0.38;
// The seconds into a fall at which a body starts to sink into the snow, and the length of the sinking.
const SINK_AT = 1.0;
const SINK = 0.45;

export function foePose(v: FoeView, spec: FoeSpec, gait: number, flinch: number, clock: number): FoePoseAnim {
  const p = { ...REST };
  const g = gait * 2.2;
  const age = v.age;
  const heavy = spec.flinch < 0.5;
  const lurch = v.kind === KIND_SKITTER || v.kind === KIND_CRAWLER ? 0.05 : heavy ? 0.05 : 0.11;
  if (v.state === ST_WALK || v.state === ST_CHASE) {
    p.roll = Math.sin(g) * lurch;
    p.lift = Math.abs(Math.sin(g)) * (heavy ? 0.03 : 0.05);
    p.pitch = Math.sin(g * 2) * 0.03;
    p.armL = Math.sin(g + Math.PI) * 0.4;
    p.armR = Math.sin(g) * 0.4;
    p.reach = 0.6;
    p.head = Math.sin(g * 2) * 0.1;
    p.headYaw = Math.sin(g * 0.5) * 0.18;
    p.legs = Math.sin(g) * 0.65;
  } else if (v.state === ST_WINDUP) {
    const k = ease(clamp(age / spec.windup));
    p.armL = p.armR = -2.3 * k;
    p.head = 0.4 * k;
    p.pitch = 0.1 * k;
    p.legs = 0.1;
    if (v.kind === KIND_BLISTER) p.swell = 1 + 0.4 * k + Math.sin(clock * 40) * 0.03 * k;
  } else if (v.state === ST_STRIKE) {
    const k = clamp(age / 0.12);
    p.armL = p.armR = -2.3 + 3.6 * k;
    p.head = -0.35 * k;
    p.pitch = -0.1;
  } else if (v.state === ST_TEAR || v.state === ST_CLIMB) {
    p.armL = -1.7 + Math.sin(g * 2) * 0.55;
    p.armR = -1.7 + Math.sin(g * 2 + Math.PI) * 0.55;
    p.roll = Math.sin(g * 2) * 0.06;
    p.head = 0.2;
    p.legs = v.state === ST_CLIMB ? Math.sin(g * 3) * 0.6 : 0.1;
  } else if (v.state === ST_STAGGER) {
    const k = 1 - clamp(age / 0.5);
    p.armL = -0.4 + Math.sin(age * 28) * 0.5 * k;
    p.armR = -0.4 - Math.sin(age * 28) * 0.5 * k;
    p.head = 0.8 * k;
    p.pitch = 0.2 * k;
    p.turn = Math.sin(age * 22) * 0.18 * k;
  } else if (v.state === ST_STUN) {
    p.armL = p.armR = 0.5;
    p.head = -0.7;
    p.roll = Math.sin(clock * 6) * 0.03;
  } else if (v.state === ST_CHARGE) {
    p.armL = p.armR = 0.9;
    p.head = -0.5;
    p.legs = Math.sin(g * 3) * 0.8;
    p.lift = Math.abs(Math.sin(g * 3)) * 0.06;
  } else if (v.state === ST_CAST) {
    const k = ease(clamp(age / 1.2));
    p.armL = p.armR = -2.4 * k + Math.sin(clock * 30) * 0.05 * k;
    p.head = 0.5 * k;
    if (v.kind === KIND_WAILER) p.head = 0.9 * k + Math.sin(clock * 24) * 0.08 * k;
    p.roll = Math.sin(clock * 22) * 0.04 * k;
  } else if (v.state === ST_RISE) {
    const k = v.rise ?? 1;
    p.armL = p.armR = -2.3 + 1.4 * k;
    p.lift = -sinkOf(v.kind, k);
    p.head = 0.3;
  } else if (v.state === ST_SCALE || v.state === ST_DROP) {
    p.legs = Math.sin(g * 3) * 0.9;
    p.roll = Math.sin(g * 3) * 0.12;
    p.armL = -1.2;
    p.armR = -1.2;
  }
  if (v.kind === KIND_BLISTER && v.state !== ST_WINDUP && v.state !== ST_DYING) p.swell = 1 + Math.sin(clock * 5 + v.id) * 0.04;
  if (flinch > 0) {
    p.pitch += flinch * 0.5;
    p.head += flinch * 0.9;
    p.armL -= flinch * 0.7;
    p.armR -= flinch * 0.7;
    p.turn += Math.sin(clock * 60) * 0.1 * flinch;
  }
  if (v.state === ST_DYING) fall(p, v, spec);
  return p;
}

// It folds backwards over its hips, lies where it fell, and after a moment sinks into the snow and is gone.
function fall(p: FoePoseAnim, v: FoeView, spec: FoeSpec): void {
  const k = ease(clamp(v.dying / FALL));
  p.pitch = k * (Math.PI / 2 + 0.05);
  p.lift = -(spec.pivot - 0.22) * k * (v.kind === KIND_CRAWLER ? 0.2 : 1);
  p.armL = -0.6 * k;
  p.armR = 0.4 * k;
  p.head = 0.3 * k;
  p.legs = 0.3 * k;
  p.roll = 0;
  p.swell = v.kind === KIND_BLISTER ? 1 : p.swell;
  const sink = clamp((v.dying - SINK_AT) / SINK);
  p.lift -= sink * 0.45;
  p.scale = 1 - 0.85 * sink * sink;
}
