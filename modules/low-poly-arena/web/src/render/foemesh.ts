import { BufferGeometry, Color, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial } from 'three';
import { FOES, KIND_BLISTER, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DYING, ST_SCALE, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP, tiltOf, type FoeLimb, type FoeSpec } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';
import { KINDS } from './foekinds.ts';
import { fallbackGeometry } from './foekit.ts';
import { foePose, REST, type FoePoseAnim } from './foepose.ts';
import { GeoBuilder } from './geo.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SQUARE_MAP, layoutId } from '../survival/layout.ts';
import { dress } from './surface.ts';
import { townsfolk } from './townsfolk.ts';

// On the night map a foe is a shade brighter than its day colour, with a cool light along its edge, so it stands out against lit walls and dark ground alike.
const NIGHT_BODY = new Color(1.3, 1.2, 0.95);
const RIM_COLOR = 'vec3(0.8, 1.1, 0.3)';
const PLAIN = new Color(1, 1, 1);
const HIT = new Color(2.6, 2.6, 2.6);
const ALERT = new Color(3.4, 2.2, 2.2);
const CAP = 32;
const JOINTS = ['head', 'armL', 'armR'] as const;
type Joint = (typeof JOINTS)[number];

interface LimbSet { limb: FoeLimb; index: number; mesh: InstancedMesh }
interface KindSet {
  body: InstancedMesh;
  glow: InstancedMesh;
  joints: Array<{ joint: Joint; solid: InstancedMesh; glow: InstancedMesh | null }>;
  limbs: LimbSet[];
}

// The bodies are the same boxes a shot is tested against; the night map adds dressing that carries no hit, and only the thin wire limbs are otherwise for looks.
function drawnParts(kind: number): Array<{ box: number[]; color: number; glow: boolean; joint?: Joint }> {
  if (layoutId() === SQUARE_MAP) return townsfolk(kind) as Array<{ box: number[]; color: number; glow: boolean; joint?: Joint }>;
  return FOES[kind].parts.map((p) => ({ box: p.box, color: p.color, glow: p.glow === true, joint: p.joint }));
}

// The bones of the rigged body that each joint of the boxes stands in for; whatever the kit builds on any other bone rides the body.
const JOINT_BONES: Record<Joint | 'body', string[]> = { head: ['Head'], armL: ['UpperArmL', 'LowerArmL'], armR: ['UpperArmR', 'LowerArmR'], body: ['Neck', 'Chest', 'Torso', 'Abdomen', 'Hips', 'Body', 'ShoulderL', 'ShoulderR'] };

// What the kit builds on a kind's bones, in the frame of the boxes; carries no hit.
function kitGeometry(kind: number, glow: boolean, joint?: Joint): BufferGeometry | null {
  const pv = joint ? FOES[kind].pivots[joint] : [0, 0, 0];
  return fallbackGeometry(kind, KINDS[kind].scale, pv as [number, number, number], JOINT_BONES[joint ?? 'body'], glow ? 'glow' : 'trim', FOES[kind].parts.map((p) => p.box as number[]));
}

function bodyGeometry(kind: number, glow: boolean, joint?: Joint): BufferGeometry {
  const g = new GeoBuilder();
  const at = FOES[kind].pivots;
  for (const part of drawnParts(kind)) {
    if (part.glow !== glow || part.joint !== joint) continue;
    const pv = joint ? at[joint] : [0, 0, 0];
    const b = part.box;
    g.box(b[0] - pv[0], b[1] - pv[1], b[2] - pv[2], b[3] - pv[0], b[4] - pv[1], b[5] - pv[2], part.color, 0);
  }
  const kit = kitGeometry(kind, glow, joint);
  if (!kit) return g.build();
  return g.empty ? kit : mergeGeometries([g.build(), kit]);
}

const hasParts = (kind: number, glow: boolean, joint?: Joint): boolean => drawnParts(kind).some((p) => p.glow === glow && p.joint === joint) || kitGeometry(kind, glow, joint) !== null;

function limbGeometry(l: FoeLimb): BufferGeometry {
  const g = new GeoBuilder();
  g.bar([0, 0, 0], [l.to[0] - l.from[0], l.to[1] - l.from[1], l.to[2] - l.from[2]], l.r0, l.r1, 5, l.color);
  return g.build();
}

// Every foe in the room is drawn from a few instanced meshes per kind, so twenty-four of them cost about as much as a dozen.
export class FoeRenderer {
  readonly group = new Group();
  private readonly kinds: KindSet[] = [];
  private readonly gait = new Map<number, number>();
  private readonly hurt = new Map<number, { hp: number; left: number; amount: number }>();
  private readonly base = new Matrix4();
  private readonly part = new Matrix4();
  private readonly spin = new Matrix4();
  private readonly tmp = new Matrix4();
  private clock = 0;
  private readonly plain: Color;

  // `still` holds every joint at rest, so that a test can compare the drawn body with the boxes a shot is tested against.
  constructor(private readonly still = false) {
    const lit = dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.3 });
    this.plain = layoutId() === SQUARE_MAP ? NIGHT_BODY : PLAIN;
    if (layoutId() === SQUARE_MAP) {
      const before = lit.onBeforeCompile.bind(lit);
      lit.onBeforeCompile = (shader, renderer): void => {
        before(shader, renderer);
        shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += ${RIM_COLOR} * pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 1.5) * 2.1;`);
      };
      const dressed = lit.customProgramCacheKey.bind(lit);
      lit.customProgramCacheKey = (): string => `foe-rim|${dressed()}`;
    }
    const eyes = layoutId() === SQUARE_MAP ? 3 : 2.6;
    const glowing = new MeshBasicMaterial({ vertexColors: true, color: new Color(eyes, eyes, eyes) });
    const make = (geo: BufferGeometry, mat: MeshLambertMaterial | MeshBasicMaterial, role: string, shadow: boolean): InstancedMesh => {
      const m = new InstancedMesh(geo, mat, CAP);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.count = 0;
      m.userData.role = role;
      this.group.add(m);
      return m;
    };
    FOES.forEach((spec, kind) => {
      const body = make(bodyGeometry(kind, false), lit, 'solid', true);
      const glow = make(bodyGeometry(kind, true), glowing, 'glow', false);
      const joints = JOINTS.filter((j) => hasParts(kind, false, j) || hasParts(kind, true, j)).map((joint) => ({
        joint,
        solid: make(bodyGeometry(kind, false, joint), lit, 'solid', false),
        glow: hasParts(kind, true, joint) ? make(bodyGeometry(kind, true, joint), glowing, 'glow', false) : null,
      }));
      const limbs = spec.limbs.map((limb, index) => ({ limb, index, mesh: make(limbGeometry(limb), lit, 'limb', false) }));
      this.kinds.push({ body, glow, joints, limbs });
    });
  }

  update(views: FoeView[], dt: number): void {
    this.clock += dt;
    const counts = this.kinds.map(() => 0);
    const live = new Set<number>();
    for (const v of views) {
      const set = this.kinds[v.kind];
      const n = counts[v.kind];
      if (!set || n >= CAP) continue;
      counts[v.kind]++;
      live.add(v.id);
      const spec = FOES[v.kind];
      const walking = v.state === ST_WALK || v.state === ST_CHASE || v.state === ST_SCALE || v.state === ST_CHARGE;
      const walked = (this.gait.get(v.id) ?? v.phase) + dt * (1.5 + v.speed * 3.2);
      this.gait.set(v.id, walking ? walked : this.gait.get(v.id) ?? 0);
      const mark = this.hurt.get(v.id) ?? { hp: v.hp, left: 0, amount: 0 };
      if (v.hp < mark.hp - 1e-6) {
        mark.left = 0.28;
        mark.amount = Math.min(1.2, (0.25 + (mark.hp - v.hp) * 8) * spec.flinch);
      }
      mark.hp = v.hp;
      mark.left = Math.max(0, mark.left - dt);
      this.hurt.set(v.id, mark);
      const flash = mark.left > 0.16 && v.state !== ST_DYING;
      const pose = this.still ? { ...REST } : foePose(v, spec, this.gait.get(v.id) ?? 0, mark.left > 0 ? mark.amount * (mark.left / 0.28) : 0, this.clock);
      this.place(v, spec, pose);
      this.draw(set, n, v, spec, pose, flash);
    }
    for (const id of [...this.gait.keys()]) if (!live.has(id)) this.gait.delete(id);
    for (const id of [...this.hurt.keys()]) if (!live.has(id)) this.hurt.delete(id);
    this.kinds.forEach((set, k) => {
      const all = [set.body, set.glow, ...set.limbs.map((l) => l.mesh), ...set.joints.flatMap((j) => (j.glow ? [j.solid, j.glow] : [j.solid]))];
      for (const m of all) {
        m.count = counts[k];
        m.visible = counts[k] > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    });
  }

  // The foe's own frame: where it stands, how it leans about its hips, and how it falls and sinks once it is down.
  private place(v: FoeView, spec: FoeSpec, p: FoePoseAnim): void {
    const m = this.base.makeRotationY(v.yaw + p.turn);
    m.setPosition(v.x, v.y + p.lift, v.z);
    this.part.makeTranslation(0, spec.pivot, 0).multiply(this.spin.makeRotationZ(p.roll)).multiply(this.spin.makeRotationX(tiltOf(v.state) + p.pitch)).multiply(this.spin.makeTranslation(0, -spec.pivot, 0));
    m.multiply(this.part);
    if (p.scale !== 1 || p.swell !== 1) m.multiply(this.spin.makeScale(p.scale * p.swell, p.scale, p.scale * p.swell));
  }

  private draw(set: KindSet, n: number, v: FoeView, spec: FoeSpec, p: FoePoseAnim, flash: boolean): void {
    const alert = v.state === ST_CAST || v.state === ST_WINDUP || v.state === ST_CHARGE || (v.kind === KIND_BLISTER && v.state === ST_WINDUP);
    set.body.setMatrixAt(n, this.base);
    set.glow.setMatrixAt(n, this.base);
    set.body.setColorAt(n, flash ? HIT : this.plain);
    set.glow.setColorAt(n, alert || v.state === ST_STUN ? ALERT : PLAIN);
    for (const j of set.joints) {
      const pv = spec.pivots[j.joint];
      const rot = j.joint === 'head' ? p.head : j.joint === 'armL' ? p.armL : p.armR;
      this.part.makeTranslation(pv[0], pv[1], pv[2]);
      if (j.joint === 'head') this.part.multiply(this.spin.makeRotationY(p.headYaw));
      this.part.multiply(this.spin.makeRotationX(rot));
      this.tmp.copy(this.base).multiply(this.part);
      j.solid.setMatrixAt(n, this.tmp);
      j.solid.setColorAt(n, flash ? HIT : this.plain);
      j.glow?.setMatrixAt(n, this.tmp);
      j.glow?.setColorAt(n, alert ? ALERT : PLAIN);
    }
    for (const l of set.limbs) l.mesh.setMatrixAt(n, this.limbAt(l, v, p));
  }

  private limbAt(l: LimbSet, v: FoeView, p: FoePoseAnim): Matrix4 {
    const swing = l.limb.kind === 'leg' ? p.legs * (l.index % 2 ? -1 : 1) : l.limb.kind === 'arm' ? (l.limb.from[0] < 0 ? p.armL : p.armR) + p.reach : 0;
    const at = this.part.makeTranslation(l.limb.from[0], l.limb.from[1], l.limb.from[2]).multiply(this.spin.makeRotationX(swing));
    return this.tmp.copy(this.base).multiply(at);
  }

  hide(): void {
    for (const set of this.kinds) {
      set.body.count = set.glow.count = 0;
      for (const l of set.limbs) l.mesh.count = 0;
      for (const j of set.joints) {
        j.solid.count = 0;
        if (j.glow) j.glow.count = 0;
      }
    }
  }
}

export { ST_STAGGER, ST_STRIKE, ST_TEAR, ST_CLIMB, ST_DYING };
