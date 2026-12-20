import { Matrix4, Quaternion, Vector3, type Bone, type Object3D } from 'three';

// How far either foot swings from the middle of the stride, how far the middle may sit from the hip, and how far below the hip a foot stays, in the model's own units.
export interface LegLimits { stride: number; lean: number; lift: number }
export const LIMITS: LegLimits = { stride: 0.42, lean: 0.1, lift: 0.6 };
// The hips never rise more than this over where they stand at rest, so a run is a hurried stride and not a bound.
const CEILING = 1.1;
// A straightened leg is never quite taut, so the knee keeps a little bend.
const REACH = 0.94;

interface Leg {
  thigh: Bone;
  shin: Bone;
  foot: Bone;
  lt: number;
  ls: number;
  // Where the foot stands against the hip at rest, front to back, and where the foot bone and its turn sit at rest.
  stance: number;
  floor: number;
  home: Vector3;
  turn: Quaternion;
}

const AHEAD = new Vector3(0, 0, 1);

// The clips were keyed for a smaller body whose feet are pinned by IK, so on these bodies they leave the legs short of the feet and swing them far past anything a person does.
// This puts each foot where the clip says, within a believable stride, lowers the hips until the leg reaches it, and bends the knee forward.
export class LegSolver {
  private readonly legs: Leg[];
  private readonly body: Bone;
  private readonly ceiling: number;
  private readonly inv = new Matrix4();
  private readonly tmp = new Matrix4();

  constructor(private readonly root: Object3D) {
    root.updateMatrixWorld(true);
    this.inv.copy(root.matrixWorld).invert();
    const bone = (n: string): Bone => root.getObjectByName(n) as Bone;
    this.body = bone('Body');
    this.ceiling = this.at(this.body).y * CEILING;
    this.legs = ['L', 'R'].map((s): Leg => {
      const thigh = bone(`UpperLeg${s}`);
      const shin = bone(`LowerLeg${s}`);
      const foot = bone(`Foot${s}`);
      const h = this.at(thigh);
      const k = this.at(shin);
      const f = this.at(foot);
      return { thigh, shin, foot, lt: h.distanceTo(k), ls: k.distanceTo(f), stance: f.z - h.z, floor: f.y, home: foot.position.clone(), turn: foot.quaternion.clone() };
    });
  }

  // Puts the feet back where they stand at rest, for a clip that does not move them.
  release(): void {
    for (const l of this.legs) {
      l.foot.position.copy(l.home);
      l.foot.quaternion.copy(l.turn);
    }
  }

  solve(limits: LegLimits = LIMITS): void {
    this.refresh();
    this.lower(Math.max(0, this.at(this.body).y - this.ceiling));
    const first = this.goals(limits);
    this.lower(Math.max(0, ...this.legs.map((l, i) => this.deficit(l, this.at(l.thigh), first[i]))));
    const last = this.goals(limits);
    this.legs.forEach((l, i) => this.reach(l, last[i]));
  }

  // For the clips that lay the legs out on purpose: the legs stay as keyed and each foot is put back on the end of its shin.
  attach(): void {
    this.refresh();
    for (const l of this.legs) {
      const along = new Vector3(0, 1, 0).applyQuaternion(this.spin(l.shin)).multiplyScalar(l.ls);
      this.place(l.foot, this.at(l.shin).add(along));
    }
  }

  private lower(by: number): void {
    if (by <= 0) return;
    this.place(this.body, this.at(this.body).sub(new Vector3(0, by, 0)));
    this.refresh();
  }

  private refresh(): void {
    this.root.updateMatrixWorld(true);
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
  private goals(limits: LegLimits): Vector3[] {
    const feet = this.legs.map((l) => ({ h: this.at(l.thigh), t: this.at(l.foot) }));
    const steps = this.legs.map((l, i) => feet[i].t.z - feet[i].h.z - l.stance);
    const mid = steps.reduce((a, b) => a + b, 0) / steps.length;
    const lean = Math.min(limits.lean, Math.max(-limits.lean, mid));
    return this.legs.map((l, i) => {
      const { h, t } = feet[i];
      t.z = h.z + l.stance + lean + limits.stride * Math.tanh((steps[i] - mid) / limits.stride);
      t.y = Math.min(h.y - limits.lift, Math.max(l.floor, t.y));
      return t;
    });
  }

  // How much too high the hip is for a leg to reach the foot.
  private deficit(l: Leg, h: Vector3, t: Vector3): number {
    const run = Math.hypot(t.x - h.x, t.z - h.z);
    const room = Math.sqrt(Math.max(0, ((l.lt + l.ls) * REACH) ** 2 - run * run));
    return h.y - t.y - room;
  }

  private reach(l: Leg, t: Vector3): void {
    const h = this.at(l.thigh);
    const span = t.clone().sub(h);
    const d = Math.min(span.length(), (l.lt + l.ls) * 0.999);
    const axis = span.normalize();
    const side = AHEAD.clone().addScaledVector(axis, -AHEAD.dot(axis));
    if (side.lengthSq() < 1e-6) side.set(0, 0, 1);
    side.normalize();
    const along = (l.lt * l.lt + d * d - l.ls * l.ls) / (2 * d);
    const knee = h.clone().addScaledVector(axis, along).addScaledVector(side, Math.sqrt(Math.max(0, l.lt * l.lt - along * along)));
    const ankle = h.clone().addScaledVector(axis, d);
    this.aim(l.thigh, this.at(l.shin).sub(h).normalize(), knee.clone().sub(h).normalize());
    l.shin.updateMatrixWorld(true);
    const bend = new Vector3(0, 1, 0).applyQuaternion(this.spin(l.shin));
    this.aim(l.shin, bend, ankle.sub(knee).normalize());
    this.place(l.foot, t);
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

