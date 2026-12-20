import { AnimationMixer, BoxGeometry, Color, Euler, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, type AnimationAction, type Bone, type BufferGeometry, type Material, type Object3D, type SkinnedMesh } from 'three';
import { AnimationClip, Vector3 } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import clipBytes from '../../assets/models/clips.glb';
import peopleA from '../../assets/models/people-a.glb';
import peopleB from '../../assets/models/people-b.glb';
import peopleC from '../../assets/models/people-c.glb';
import { FOES, ST_CHARGE, ST_DYING, ST_RISE, ST_STAGGER, ST_STRIKE, ST_WALK, ST_WINDUP, sinkOf, tiltOf } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';
import { crawls, plan, lifted, CLIP_LENGTH, FIT, SCALE_BASE, ZOMBIE_HIPS, type Clip } from './foeplan.ts';
import { CLOTHES, KINDS, type RigKind } from './foekinds.ts';
import { cycleOf, LegSolver } from './foelegs.ts';
import { dress } from './surface.ts';

const HIT = new Color(2.6, 2.6, 2.6);
// Where the head box and the body box of the host sit relative to where the model's feet are: the model stands 1.2 units, scaled up.
const SINK_AT = 1.0;
const SINK = 0.45;
const DEATH_YAW = [0, 0.8, -0.8, Math.PI, 2.4, -2.4];
// How quickly the speed a foe is drawn at follows the one it is measured at, per second.
const PACE_RATE = 5;
// How quickly the legs go from what a clip does to walking, and from a walk to a run, per second.
const GAIT_RATE = 6;
// How much one leg is dragged along, by the foe's number.
const DRAG = [0, 0.8, 0.3, 1, 0.5];
const NEAR = 16;
const MID = 34;

interface Bones { body: Bone; torso: Bone; head: Bone; armL: Bone; armR: Bone }

// One foe on the field: a skinned copy of the zombie with its own clock, shared geometry and a few shared materials.
class Rig {
  readonly root = new Group();
  readonly lean = new Group();
  readonly mixer: AnimationMixer;
  readonly actions = new Map<Clip, AnimationAction>();
  readonly saved = new Map<Bone, Quaternion>();
  readonly bones: Bones;
  readonly legs: LegSolver;
  id = -1;
  variant = 0;
  cur: Clip | null = null;
  acc = 0;
  tilt = 0;
  flinch = 0;
  hp = 1;
  flash = 0;
  limp = 0;
  list = 0;
  pace = 0;
  // The legs' own walk: where in the cycle they are, how much of a run it is, and how much it shows over the clip.
  phase = 0;
  run = 0;
  gait = 0;
  running = false;
  headTilt = 0;
  size = 1;
  dist = 0;
  readonly unit: number;
  constructor(readonly model: Object3D, readonly mesh: SkinnedMesh, readonly kind: number, readonly cfg: RigKind, readonly clips: Map<Clip, import('three').AnimationClip>, readonly body: number) {
    const spec = FOES[kind];
    this.lean.position.y = spec.pivot;
    model.position.y = -spec.pivot;
    model.rotation.y = Math.PI;
    this.lean.add(model);
    this.root.add(this.lean);
    this.mixer = new AnimationMixer(model);
    const b = (n: string): Bone => model.getObjectByName(n) as Bone;
    this.unit = 1 / b('Head').getWorldScale(new Vector3()).x;
    this.bones = { body: b('Body'), torso: b('Torso'), head: b('Head'), armL: b('UpperArmL'), armR: b('UpperArmR') };
    this.legs = new LegSolver(model);
    this.root.matrixAutoUpdate = true;
    this.mesh.onBeforeRender = (_r, _s, camera): void => {
      const e = camera.matrixWorld.elements;
      this.dist = Math.hypot(e[12] - this.root.position.x, e[14] - this.root.position.z);
    };
  }

  action(c: Clip): AnimationAction {
    let a = this.actions.get(c);
    if (!a) {
      a = this.mixer.clipAction(this.clips.get(c)!);
      this.actions.set(c, a);
    }
    return a;
  }
}

const BODIES = [peopleA, peopleB, peopleC];

const tmpQ = new Quaternion();
const tmpE = new Euler();
// A habit sits on top of the clip for one step only: the bone is put back before the clip is played on.
const nudge = (rig: Rig, bone: Bone, x: number, y: number, z: number): void => {
  if (!rig.saved.has(bone)) rig.saved.set(bone, bone.quaternion.clone());
  bone.quaternion.multiply(tmpQ.setFromEuler(tmpE.set(x, y, z)));
};

// Every foe drawn as the skinned zombie once it has been decoded; until then `ready` is false and the boxes stand in.
export class RiggedFoes {
  readonly group = new Group();
  ready = false;
  private readonly bodies: Array<{ base: Object3D; clips: Map<Clip, AnimationClip>; k: number }> = [];
  private readonly free: Rig[][] = KINDS.flatMap(() => BODIES.map(() => []));
  private readonly live = new Map<number, Rig>();
  private readonly mats = new Map<string, Material>();
  private readonly geos = new Map<string, BufferGeometry>();
  private readonly hot: MeshBasicMaterial;
  private frame = 0;
  private clock = 0;

  constructor(private readonly night: boolean) {
    this.hot = new MeshBasicMaterial({ color: HIT, vertexColors: true });
    this.group.visible = false;
    const parse = (b: Uint8Array): Promise<GLTF> => new Promise((ok, bad) => new GLTFLoader().parse(b.slice().buffer, '', ok, bad));
    void Promise.all([parse(clipBytes), ...BODIES.map(parse)]).then(([clips, ...people]) => this.accept(clips.animations, people));
  }

  private accept(animations: AnimationClip[], people: GLTF[]): void {
    for (const g of people) {
      g.scene.updateMatrixWorld(true);
      const k = g.scene.getObjectByName('Body')!.getWorldPosition(new Vector3()).y / ZOMBIE_HIPS;
      const clips = new Map<Clip, AnimationClip>();
      for (const a of animations) clips.set(a.name as Clip, lifted(a, k));
      g.scene.traverse((o) => {
        const m = o as SkinnedMesh;
        if (!m.isSkinnedMesh) return;
        m.geometry.computeBoundingSphere();
        m.geometry.boundingSphere!.radius = 2.4;
        m.geometry.computeVertexNormals();
      });
      this.bodies.push({ base: g.scene, clips, k });
    }
    this.ready = true;
    this.group.visible = true;
  }

  private material(kind: number, variant: number): Material {
    const key = `${kind}.${variant}`;
    let m = this.mats.get(key);
    if (!m) {
      const cfg = KINDS[kind];
      const lit = new MeshLambertMaterial({ vertexColors: true, color: new Color(cfg.tints[variant % cfg.tints.length]) });
      m = dress(lit, { grain: 0.15 });
      if (this.night) {
        const before = lit.onBeforeCompile.bind(lit);
        lit.onBeforeCompile = (shader, renderer): void => {
          before(shader, renderer);
          shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3(0.3, 0.34, 0.42) * pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.4) * 0.26 + diffuseColor.rgb * 0.24 + vec3(0.018, 0.022, 0.032);');
        };
        lit.customProgramCacheKey = (): string => 'rig-rim';
      }
      this.mats.set(key, m);
    }
    return m;
  }

  private box(size: [number, number, number]): BufferGeometry {
    const key = size.join();
    let g = this.geos.get(key);
    if (!g) this.geos.set(key, (g = new BoxGeometry(...size)));
    return g;
  }

  private flat(color: number, glow: boolean): Material {
    const key = `${color}.${glow}`;
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, (m = glow ? new MeshBasicMaterial({ color: new Color(color).multiplyScalar(2.6) }) : new MeshLambertMaterial({ color })));
    return m;
  }

  // Eyes are not dimmed by fog, so a foe is a pair of lights in the dark well beyond the range its body can be told at.
  private eyeGlow(color: number): Material {
    const key = `eye.${color}`;
    let m = this.mats.get(key);
    if (!m) this.mats.set(key, (m = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(2.2), fog: false })));
    return m;
  }

  private build(kind: number, body: number): Rig {
    const cfg = KINDS[kind];
    const def = this.bodies[body];
    const model = clone(def.base);
    let mesh!: SkinnedMesh;
    model.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) mesh = o as SkinnedMesh;
    });
    mesh.frustumCulled = true;
    const rig = new Rig(model, mesh, kind, cfg, def.clips, body);
    rig.bones.head.scale.setScalar(cfg.head);
    const u = rig.unit;
    const put = (bone: Bone, size: [number, number, number], at: [number, number, number], mat: Material): void => {
      const part = new Mesh(this.box(size), mat);
      part.scale.setScalar(u);
      part.position.set(at[0] * u, at[1] * u, at[2] * u);
      bone.add(part);
    };
    for (const h of cfg.hung) put(model.getObjectByName(h.bone) as Bone, h.size, h.at, this.flat(h.color, h.glow === true));
    for (const h of CLOTHES[body]) put(model.getObjectByName(h.bone) as Bone, h.size, h.at, this.flat(h.color, false));
    for (const side of [-1, 1]) put(rig.bones.head, [0.04, 0.026, 0.02], [side * 0.045, 0.13, 0.15], this.eyeGlow(cfg.eyes));
    return rig;
  }

  private take(v: FoeView): Rig {
    const body = v.id % BODIES.length;
    const rig = this.free[v.kind * BODIES.length + body].pop() ?? this.build(v.kind, body);
    rig.id = v.id;
    rig.variant = (v.id * 7 + Math.floor(v.id / 3)) % 7;
    const r = ((v.id * 2654435761) >>> 0) / 4294967296;
    rig.limp = (r < 0.5 ? -1 : 1) * (0.4 + 0.6 * (((v.id * 40503) >>> 0) % 100) / 100);
    rig.list = ((((v.id * 7919) >>> 0) % 100) / 100 - 0.4) * 0.22;
    rig.headTilt = ((((v.id * 104729) >>> 0) % 100) / 100 - 0.5) * 0.5;
    rig.size = 0.94 + ((((v.id * 31337) >>> 0) % 100) / 100) * 0.12;
    rig.mesh.material = this.material(v.kind, rig.variant);
    rig.cur = null;
    rig.pace = v.speed;
    rig.running = false;
    rig.gait = 1;
    rig.run = 0;
    rig.phase = (v.id * 0.37) % 1;
    rig.tilt = tiltOf(v.state);
    rig.hp = v.hp;
    rig.flash = 0;
    rig.acc = 0;
    rig.mixer.stopAllAction();
    rig.saved.clear();
    this.group.add(rig.root);
    return rig;
  }

  update(views: FoeView[], dt: number): void {
    if (!this.ready) return;
    this.frame++;
    this.clock += dt;
    const seen = new Set<number>();
    for (const v of views) {
      seen.add(v.id);
      const rig = this.live.get(v.id) ?? this.add(v);
      this.drive(rig, v, dt);
    }
    for (const [id, rig] of this.live) {
      if (seen.has(id)) continue;
      this.live.delete(id);
      this.group.remove(rig.root);
      this.free[rig.kind * BODIES.length + rig.body].push(rig);
    }
  }

  private add(v: FoeView): Rig {
    const rig = this.take(v);
    this.live.set(v.id, rig);
    return rig;
  }

  hide(): void {
    for (const rig of this.live.values()) {
      this.group.remove(rig.root);
      this.free[rig.kind * BODIES.length + rig.body].push(rig);
    }
    this.live.clear();
  }

  private drive(rig: Rig, v: FoeView, dt: number): void {
    const cfg = rig.cfg;
    const scale = (cfg.scale[1] * rig.size * FIT) / SCALE_BASE;
    rig.pace += (v.speed - rig.pace) * Math.min(1, dt * PACE_RATE);
    const p = plan(v, scale, rig.pace, rig.running);
    rig.running = p.clip === 'Run';
    const walks = p.clip === 'Walk' || p.clip === 'Run' || v.state === ST_CHARGE;
    const ease = Math.min(1, dt * GAIT_RATE);
    rig.gait += ((walks ? 1 : 0) - rig.gait) * ease;
    rig.run += ((p.clip === 'Walk' ? 0 : 1) - rig.run) * (walks ? ease : 0);
    const cycles = rig.pace / (cycleOf(rig.run) * rig.legs.length * scale);
    rig.phase = (rig.phase + cycles * dt) % 1;
    if (p.clip === 'Walk' || p.clip === 'Run') p.rate = Math.max(0.35, cycles * CLIP_LENGTH[p.clip]);
    rig.acc += dt;
    const step = rig.dist < NEAR ? 1 : rig.dist < MID ? 2 : 4;
    const due = p.clip !== rig.cur || (this.frame + rig.id) % step === 0 || p.at !== null;
    rig.root.position.set(v.x, v.y - (v.state === ST_RISE ? sinkOf(v.kind, v.rise ?? 1) : 0), v.z);
    rig.root.rotation.y = v.yaw + (v.state === ST_DYING ? DEATH_YAW[rig.variant % DEATH_YAW.length] * Math.min(1, v.dying * 6) : 0);
    const fit = (FIT * rig.size) / SCALE_BASE;
    rig.model.scale.set(cfg.scale[0] * fit, cfg.scale[1] * fit, cfg.scale[2] * fit);
    rig.mesh.castShadow = rig.dist < NEAR;
    const goal = tiltOf(v.state);
    rig.tilt += (goal - rig.tilt) * Math.min(1, dt * 14);
    rig.lean.rotation.x = rig.tilt;
    this.sink(rig, v);
    this.flashOf(rig, v, dt);
    if (!due) return;
    const step_dt = rig.acc;
    rig.acc = 0;
    for (const [bone, q] of rig.saved) bone.quaternion.copy(q);
    rig.saved.clear();
    this.play(rig, p);
    rig.legs.release();
    rig.mixer.update(step_dt);
    this.overlay(rig, v, step_dt, p.clip);
    if (p.clip === 'Crawl') rig.legs.drag();
    else if (p.clip === 'Death') rig.legs.attach();
    else rig.legs.solve(undefined, { phase: rig.phase, run: rig.run, weight: rig.gait < 0.02 ? 0 : rig.gait, drag: DRAG[rig.id % DRAG.length] * (1 - rig.run) });
  }

  private flashOf(rig: Rig, v: FoeView, dt: number): void {
    if (v.hp < rig.hp - 1e-6) {
      rig.flash = 0.12;
      rig.flinch = Math.min(1, 0.35 + (rig.hp - v.hp) * 6) * FOES[v.kind].flinch;
    }
    rig.hp = v.hp;
    rig.flash = Math.max(0, rig.flash - dt);
    rig.flinch = Math.max(0, rig.flinch - dt * 3);
    rig.mesh.material = rig.flash > 0 && v.state !== ST_DYING ? this.hot : this.material(rig.kind, rig.variant);
  }

  // A body that is down sinks away; the crawling kinds roll onto their backs first.
  private sink(rig: Rig, v: FoeView): void {
    let lift = 0;
    let k = 1;
    let roll = 0;
    if (v.state === ST_DYING) {
      const s = Math.min(1, Math.max(0, (v.dying - SINK_AT) / SINK));
      lift = -0.5 * s;
      k = 1 - 0.8 * s * s;
      if (crawls(v.kind)) roll = Math.PI * Math.min(1, v.dying * 4) * (rig.variant % 2 ? 1 : -1);
    }
    rig.root.position.y += lift * rig.size;
    rig.lean.scale.setScalar(k);
    rig.lean.rotation.z = roll;
  }

  private play(rig: Rig, p: ReturnType<typeof plan>): void {
    const next = rig.action(p.clip);
    if (rig.cur !== p.clip) {
      const prev = rig.cur ? rig.action(rig.cur) : null;
      const phase = prev && p.at === null && prev.timeScale !== 0 ? prev.time / CLIP_LENGTH[rig.cur!] : ((rig.id * 0.37) % 1);
      next.reset();
      next.enabled = true;
      next.setEffectiveWeight(1);
      next.play();
      if (p.at === null) next.time = (phase % 1) * CLIP_LENGTH[p.clip];
      if (prev) next.crossFadeFrom(prev, p.fade, false);
      rig.cur = p.clip;
    }
    if (p.at !== null) {
      next.timeScale = 0;
      next.time = p.at;
    } else next.timeScale = p.rate * (0.92 + 0.16 * ((rig.id * 17) % 10) / 10);
  }

  // The foe's own habits on top of the clip: a limp, a list to one side, a head that hangs, and a start when it is hit.
  private overlay(rig: Rig, v: FoeView, dt: number, clip: Clip): void {
    const b = rig.bones;
    const s = Math.sin(this.clock * 6.3 + rig.id);
    const walking = clip === 'Walk' || clip === 'Run';
    const amount = walking ? rig.cfg.limp : 0;
    nudge(rig, b.body, 0, 0, rig.limp * amount * 0.09 * (0.6 + 0.4 * Math.sin((rig.action(clip).time / CLIP_LENGTH[clip]) * Math.PI * 2)));
    nudge(rig, b.torso, rig.list * 0.7 + (v.state === ST_STAGGER ? 0.2 : 0), 0, rig.list * 0.4);
    nudge(rig, b.head, 0.28 + rig.cfg.limp * 0.06, 0, rig.headTilt);
    if (clip === 'Idle') nudge(rig, b.torso, 0, s * 0.04, 0);
    // One arm hangs dead for most of them, which is the lopsided look of a body that has stopped caring.
    if (rig.id % 3 !== 2 && (walking || clip === 'Idle') && v.state !== ST_STRIKE && v.state !== ST_WINDUP) {
      const left = rig.id % 2 === 0;
      nudge(rig, left ? b.armL : b.armR, -1.1, left ? 0.8 : -0.8, left ? -0.8 : 0.8);
    }
    if (rig.flinch > 0) {
      nudge(rig, b.torso, -rig.flinch * 0.45, 0, 0);
      nudge(rig, b.head, -rig.flinch * 0.6, 0, 0);
      nudge(rig, b.armL, 0, 0, rig.flinch * 0.5);
      nudge(rig, b.armR, 0, 0, -rig.flinch * 0.5);
    }
    if (v.state === ST_WALK && rig.limp > 0.8) nudge(rig, b.armL, 0.5, 0, 0);
    if (v.state === ST_STRIKE) nudge(rig, b.torso, 0.15, 0, 0);
  }
}
