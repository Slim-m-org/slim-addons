import { BufferGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshLambertMaterial, Color } from 'three';

const PLAIN = new Color(1, 1, 1);
const HIT = new Color(2.6, 2.6, 2.6);
const CASTING = new Color(3.2, 2.4, 2.4);
import { FOES, ST_CAST, ST_CHASE, ST_CLIMB, ST_DYING, ST_STRIKE, ST_TEAR, ST_WALK, ST_WINDUP, tiltOf, type FoeLimb } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';
import { GeoBuilder } from './geo.ts';
import { dress } from './surface.ts';

const CAP = 32;

interface LimbSet { limb: FoeLimb; index: number; mesh: InstancedMesh }
interface KindSet { body: InstancedMesh; glow: InstancedMesh; limbs: LimbSet[] }

// The bodies are the same boxes a shot is tested against, with nothing added; only the thin wire limbs are for looks.
function bodyGeometry(kind: number, glow: boolean): BufferGeometry {
  const g = new GeoBuilder();
  for (const part of FOES[kind].parts) if ((part.glow === true) === glow) g.box(part.box[0], part.box[1], part.box[2], part.box[3], part.box[4], part.box[5], part.color, 0);
  return g.build();
}

function limbGeometry(l: FoeLimb): BufferGeometry {
  const g = new GeoBuilder();
  const to = [l.to[0] - l.from[0], l.to[1] - l.from[1], l.to[2] - l.from[2]];
  g.bar([0, 0, 0], to, l.r0, l.r1, 5, l.color);
  return g.build();
}

// Every foe in the room is drawn from a few instanced meshes, so twenty-four of them cost about as much as three.
export class FoeRenderer {
  readonly group = new Group();
  private readonly kinds: KindSet[] = [];
  private readonly gait = new Map<number, number>();
  private readonly hurt = new Map<number, { hp: number; left: number }>();
  private readonly foeM = new Matrix4();
  private readonly tmp = new Matrix4();

  constructor() {
    const lit = dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.3 });
    const glowing = new MeshBasicMaterial({ vertexColors: true, color: new Color(2.6, 2.6, 2.6) });
    FOES.forEach((spec, kind) => {
      const body = new InstancedMesh(bodyGeometry(kind, false), lit, CAP);
      const glow = new InstancedMesh(bodyGeometry(kind, true), glowing, CAP);
      const limbs = spec.limbs.map((limb, index) => ({ limb, index, mesh: new InstancedMesh(limbGeometry(limb), lit, CAP) }));
      for (const m of [body, glow, ...limbs.map((l) => l.mesh)]) {
        m.frustumCulled = false;
        m.castShadow = m === body;
        m.count = 0;
        this.group.add(m);
      }
      this.kinds.push({ body, glow, limbs });
    });
  }

  update(views: FoeView[], dt: number): void {
    const counts = this.kinds.map(() => 0);
    const live = new Set<number>();
    for (const v of views) {
      const set = this.kinds[v.kind];
      const n = counts[v.kind];
      if (!set || n >= CAP) continue;
      counts[v.kind]++;
      live.add(v.id);
      const spec = FOES[v.kind];
      const walked = (this.gait.get(v.id) ?? v.phase) + dt * (1.5 + v.speed * 3.2);
      this.gait.set(v.id, v.state === ST_WALK || v.state === ST_CHASE ? walked : this.gait.get(v.id) ?? 0);
      const shatter = v.state === ST_DYING ? Math.min(1, v.dying / 0.5) : 0;
      const scale = 1 - shatter * 0.9;
      this.place(v, spec.pivot, scale, shatter);
      set.body.setMatrixAt(n, this.foeM);
      set.glow.setMatrixAt(n, this.foeM);
      const mark = this.hurt.get(v.id) ?? { hp: v.hp, left: 0 };
      if (v.hp < mark.hp - 1e-6) mark.left = 0.12;
      mark.hp = v.hp;
      mark.left = Math.max(0, mark.left - dt);
      this.hurt.set(v.id, mark);
      set.body.setColorAt(n, mark.left > 0 && v.state !== ST_DYING ? HIT : PLAIN);
      set.glow.setColorAt(n, v.state === ST_CAST ? CASTING : PLAIN);
      for (const l of set.limbs) {
        l.mesh.setMatrixAt(n, this.limbAt(l, v, this.gait.get(v.id) ?? 0));
      }
    }
    for (const id of [...this.gait.keys()]) if (!live.has(id)) this.gait.delete(id);
    for (const id of [...this.hurt.keys()]) if (!live.has(id)) this.hurt.delete(id);
    this.kinds.forEach((set, k) => {
      for (const m of [set.body, set.glow, ...set.limbs.map((l) => l.mesh)]) {
        m.count = counts[k];
        m.visible = counts[k] > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    });
  }

  private place(v: FoeView, pivot: number, scale: number, shatter: number): void {
    const m = this.foeM.makeRotationY(v.yaw);
    m.setPosition(v.x, v.y - shatter * 0.35, v.z);
    const lean = this.tmp.makeTranslation(0, pivot, 0).multiply(new Matrix4().makeRotationX(tiltOf(v.state) + shatter * 0.9)).multiply(new Matrix4().makeTranslation(0, -pivot, 0));
    m.multiply(lean);
    if (scale !== 1) m.multiply(new Matrix4().makeScale(scale, scale, scale));
  }

  private limbAt(l: LimbSet, v: FoeView, gait: number): Matrix4 {
    const side = l.limb.from[0] < 0 ? 1 : -1;
    let swing = 0;
    if (l.limb.kind === 'leg') swing = Math.sin(gait * 2.2 + (l.index % 2) * Math.PI) * (v.state === ST_WALK || v.state === ST_CHASE ? 0.65 : 0.1);
    else if (l.limb.kind === 'arm') {
      swing = Math.sin(gait * 2.2 + (side > 0 ? Math.PI : 0)) * 0.35;
      if (v.state === ST_WINDUP) swing = -1.3;
      else if (v.state === ST_STRIKE) swing = 1.7;
      else if (v.state === ST_TEAR || v.state === ST_CLIMB) swing = 1.2 + Math.sin(gait * 4 + side) * 0.35;
    }
    const at = this.tmp.makeTranslation(l.limb.from[0], l.limb.from[1], l.limb.from[2]).multiply(new Matrix4().makeRotationX(swing));
    return new Matrix4().copy(this.foeM).multiply(at);
  }

  hide(): void {
    for (const set of this.kinds) for (const m of [set.body, set.glow, ...set.limbs.map((l) => l.mesh)]) m.count = 0;
  }
}
