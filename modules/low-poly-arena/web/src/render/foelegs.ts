import { Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';

// How far either foot swings from the middle of the stride, how far the middle may sit from the hip, and how far below the hip a foot stays, in the model's own units.
export interface LegLimits { stride: number; lean: number; lift: number }
export const LIMITS: LegLimits = { stride: 0.42, lean: 0.1, lift: 0.6 };
// The hips never rise more than this over where they stand at rest, so a run is a hurried stride and not a bound.
const CEILING = 1.1;
// A straightened leg is never quite taut, so the knee keeps a little bend.
const REACH = 0.94;
// How far the hips of a walking body may dip for a long stride, as a share of its leg.
const DIP = 0.1;

// One way of walking, for a leg one unit long: how far a planted foot travels under the hip, the share of a cycle it stays planted, and how high it swings.
export interface Gait { stride: number; planted: number; lift: number; bob: number }
export const WALK: Gait = { stride: 0.72, planted: 0.62, lift: 0.13, bob: 0.02 };
export const RUN: Gait = { stride: 0.92, planted: 0.42, lift: 0.34, bob: 0.045 };
// Where in its cycle a leg is, how much of a run it is, how much of the gait shows over the clip, and how much the second leg drags.
export interface Step { phase: number; run: number; weight: number; drag: number }

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const gaitOf = (run: number): Gait => ({ stride: mix(WALK.stride, RUN.stride, run), planted: mix(WALK.planted, RUN.planted, run), lift: mix(WALK.lift, RUN.lift, run), bob: mix(WALK.bob, RUN.bob, run) });
// The ground one full cycle covers, for a leg one unit long: a planted foot must move back exactly as fast as the body moves on.
export const cycleOf = (run: number): number => gaitOf(run).stride / gaitOf(run).planted;

// Where a foot is at a moment of its cycle: ahead of the hip, off the ground, and how far the toe points down, in radians.
export function footAt(phase: number, g: Gait, drag = 0): { z: number; y: number; toe: number } {
  const t = ((phase % 1) + 1) % 1;
  // A dragged foot is planted for less and goes less far, at the same speed over the ground.
  const planted = g.planted * (1 - 0.3 * drag);
  const reach = (g.stride * (1 - 0.3 * drag)) / 2;
  if (t < planted) return { z: reach * (1 - (2 * t) / planted), y: 0, toe: 0 };
  const s = (t - planted) / (1 - planted);
  const ease = s * s * (3 - 2 * s);
  return { z: -reach + 2 * reach * ease, y: g.lift * (1 - 0.75 * drag) * Math.sin(Math.PI * s), toe: 0.9 * Math.sin(Math.PI * Math.min(1, s * 1.5)) * (s < 0.67 ? 1 : 0) };
}

interface Leg {
  thigh: Bone;
  shin: Bone;
  foot: Bone;
  lt: number;
  ls: number;
  // Where the foot stands against the hip at rest, front to back, and where the foot bone and its turn sit at rest.
  stance: number;
  floor: number;
  // Where the foot stands at rest, front to back, which is what a planted foot moves past, whatever the hips do.
  under: number;
  home: Vector3;
  turn: Quaternion;
  // How the foot is turned in the model's own frame when it stands flat.
  level: Quaternion;
}

const AHEAD = new Vector3(0, 0, 1);
const RIGHT = new Vector3(1, 0, 0);

// The clips were keyed for a smaller body whose feet are pinned by IK, so on these bodies they leave the legs short of the feet and swing them far past anything a person does.
// This puts each foot where the clip says, within a believable stride, lowers the hips until the leg reaches it, and bends the knee forward.
export class LegSolver {
  private readonly legs: Leg[];
  private readonly body: Bone;
  private readonly ceiling: number;
  private readonly stand: Vector3;
  // How long a leg is, in the model's own units.
  readonly length: number;
  private readonly inv = new Matrix4();
  private readonly tmp = new Matrix4();

  constructor(private readonly root: Object3D) {
    root.updateMatrixWorld(true);
    this.inv.copy(root.matrixWorld).invert();
    const bone = (n: string): Bone => root.getObjectByName(n) as Bone;
    this.body = bone('Body');
    this.stand = this.at(this.body);
    this.ceiling = this.stand.y * CEILING;
    this.legs = ['L', 'R'].map((s): Leg => {
      const thigh = bone(`UpperLeg${s}`);
      const shin = bone(`LowerLeg${s}`);
      const foot = bone(`Foot${s}`);
      const h = this.at(thigh);
      const k = this.at(shin);
      const f = this.at(foot);
      return { thigh, shin, foot, lt: h.distanceTo(k), ls: k.distanceTo(f), stance: f.z - h.z, floor: f.y, under: f.z, home: foot.position.clone(), turn: foot.quaternion.clone(), level: this.spin(foot) };
    });
    this.length = this.legs[0].lt + this.legs[0].ls;
  }

  // Puts the feet back where they stand at rest, for a clip that does not move them.
  release(): void {
    for (const l of this.legs) {
      l.foot.position.copy(l.home);
      l.foot.quaternion.copy(l.turn);
    }
  }

  solve(limits: LegLimits = LIMITS, step: Step | null = null): void {
    this.refresh();
    this.lower(Math.max(0, this.at(this.body).y - this.ceiling));
    if (step && step.weight > 0) this.settle(step);
    const first = this.goals(limits, step);
    const low = Math.max(0, ...this.legs.map((l, i) => this.deficit(l, this.at(l.thigh), first[i])));
    // A stride spreads further than the hips should drop for, so past a little dip the trailing heel comes up instead.
    this.lower(step ? mix(low, Math.min(low, DIP * this.length), step.weight) : low);
    const last = this.goals(limits, step);
    this.legs.forEach((l, i) => this.reach(l, last[i]));
    if (step && step.weight > 0) this.legs.forEach((l, i) => this.point(l, this.gait(step, i).toe, step.weight));
  }

  private gait(step: Step, leg: number): { z: number; y: number; toe: number } {
    return footAt(step.phase + leg * 0.5, gaitOf(step.run), leg === 1 ? step.drag : 0);
  }

  // The hips of a walking body stay over its feet and nearly level: a little down as both feet are spread, twice a cycle.
  private settle(step: Step): void {
    const goal = this.stand.clone();
    goal.y -= (0.5 + 0.5 * Math.cos(step.phase * Math.PI * 4)) * gaitOf(step.run).bob * this.length;
    this.place(this.body, this.at(this.body).lerp(goal, step.weight));
    this.refresh();
  }

  // A foot lies flat while it is planted and trails its toe as it leaves the ground.
  private point(l: Leg, toe: number, weight: number): void {
    const flat = this.spin(l.foot.parent!).invert().multiply(new Quaternion().setFromAxisAngle(RIGHT, toe)).multiply(l.level);
    l.foot.quaternion.slerp(flat, weight);
    l.foot.updateMatrixWorld(true);
  }

  // For the clips that lay the legs out on purpose: the legs stay as keyed and each foot is put back on the end of its shin.
  attach(): void {
    this.refresh();
    for (const l of this.legs) {
      const along = new Vector3(0, 1, 0).applyQuaternion(this.spin(l.shin)).multiplyScalar(l.ls);
      this.place(l.foot, this.at(l.shin).add(along));
    }
  }

  // A crawling body drags its legs: the clip holds them out level with the hips, so each foot is let down to the ground and the knee turned out.
  drag(): void {
    this.attach();
    for (const l of this.legs) {
      const h = this.at(l.thigh);
      const t = this.at(l.foot);
      t.y = Math.min(t.y, l.floor);
      const far = Math.sqrt(Math.max(0, (this.length * 0.97) ** 2 - (h.y - t.y) ** 2 - (t.x - h.x) ** 2));
      t.z = Math.min(h.z - far * 0.6, Math.max(h.z - far, t.z));
      this.reach(l, t, new Vector3(Math.sign(h.x) || 1, 0.25, 0));
    }
  }

  private lower(by: number): void {
    if (by <= 0) return;
    this.place(this.body, this.at(this.body).sub(new Vector3(0, by, 0)));
    this.refresh();
  }

  private refresh(): void {
    // Parents too: place() converts through worldToLocal, which reads them fresh, and a new rig's are still unset.
    this.root.updateWorldMatrix(true, true, true);
    this.inv.copy(this.root.matrixWorld).invert();
  }

  private at(o: Object3D): Vector3 {
    return new Vector3().setFromMatrixPosition(this.tmp.multiplyMatrices(this.inv, o.matrixWorld));
  }

  private spin(o: Object3D): Quaternion {
    const q = new Quaternion();
    this.tmp.multiplyMatrices(this.inv, o.matrixWorld).decompose(new Vector3(), q, new Vector3());
    return q;
  }

  // The feet the clip asks for: the stride is squeezed to one a hip can keep up with, and each foot is held below the hip and above the ground.
  private goals(limits: LegLimits, step: Step | null): Vector3[] {
    const feet = this.legs.map((l) => ({ h: this.at(l.thigh), t: this.at(l.foot) }));
    const steps = this.legs.map((l, i) => feet[i].t.z - feet[i].h.z - l.stance);
    const mid = steps.reduce((a, b) => a + b, 0) / steps.length;
    const lean = Math.min(limits.lean, Math.max(-limits.lean, mid));
    return this.legs.map((l, i) => {
      const { h, t } = feet[i];
      t.z = h.z + l.stance + lean + limits.stride * Math.tanh((steps[i] - mid) / limits.stride);
      t.y = Math.min(h.y - limits.lift, Math.max(l.floor, t.y));
      if (step && step.weight > 0) {
        const g = this.gait(step, i);
        t.z = mix(t.z, l.under + g.z * this.length, step.weight);
        t.y = mix(t.y, l.floor + g.y * this.length, step.weight);
      }
      return t;
    });
  }

  // How much too high the hip is for a leg to reach the foot.
  private deficit(l: Leg, h: Vector3, t: Vector3): number {
    const run = Math.hypot(t.x - h.x, t.z - h.z);
    const room = Math.sqrt(Math.max(0, ((l.lt + l.ls) * REACH) ** 2 - run * run));
    return h.y - t.y - room;
  }

  private reach(l: Leg, t: Vector3, knees = AHEAD): void {
    const h = this.at(l.thigh);
    const span = t.clone().sub(h);
    const span0 = span.length();
    const d = Math.min(span0, (l.lt + l.ls) * 0.999);
    const axis = span.normalize();
    const side = knees.clone().addScaledVector(axis, -knees.dot(axis));
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
    side.normalize();
    const along = (l.lt * l.lt + d * d - l.ls * l.ls) / (2 * d);
    const knee = h.clone().addScaledVector(axis, along).addScaledVector(side, Math.sqrt(Math.max(0, l.lt * l.lt - along * along)));
    const ankle = h.clone().addScaledVector(axis, d);
    this.aim(l.thigh, this.at(l.shin).sub(h).normalize(), knee.clone().sub(h).normalize());
    l.shin.updateMatrixWorld(true);
    const bend = new Vector3(0, 1, 0).applyQuaternion(this.spin(l.shin));
    this.aim(l.shin, bend, ankle.sub(knee).normalize());
    this.place(l.foot, d < span0 ? h.clone().addScaledVector(axis, d) : t);
  }

  // Turns a bone about its own root from pointing one way to pointing another, keeping the twist the clip gave it.
  private aim(b: Bone, from: Vector3, to: Vector3): void {
    const q = new Quaternion().setFromUnitVectors(from, to).multiply(this.spin(b));
    b.quaternion.copy(this.spin(b.parent!).invert().multiply(q));
    b.updateMatrixWorld(true);
  }

  private place(b: Bone, at: Vector3): void {
    const world = at.clone().applyMatrix4(this.root.matrixWorld);
    b.position.copy(b.parent!.worldToLocal(world));
    b.updateMatrixWorld(true);
  }
}

