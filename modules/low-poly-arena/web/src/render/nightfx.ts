import { AdditiveBlending, BoxGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry } from 'three';
import { raycastWorld } from '../combat.ts';
import { BUFFS } from '../survival/buffs.ts';
import { CAST_CALL, CAST_LANE, CAST_SLAM, FOES, KIND_BOSS, ST_CAST, ST_DYING } from '../survival/foes.ts';
import { CAST_SECS, LANE_HALF, LANE_LEN, SLAM_RADIUS } from '../survival/casting.ts';
import type { FoeView } from '../survival/mirror.ts';
import type { Drop } from '../survival/pack.ts';
import type { World } from '../world.ts';

const LANES = 6;
const RINGS = 2;
const GIFTS = 6;
const SHARDS = 36;
const DANGER = 0xff4a22;
const CALL = 0x7fe9ff;

const glowMat = (color: number): MeshBasicMaterial => new MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });

interface Lane { mesh: Mesh; mat: MeshBasicMaterial }
interface Ring { disc: Mesh; edge: Mesh; pillar: Mesh; discMat: MeshBasicMaterial; edgeMat: MeshBasicMaterial; pillarMat: MeshBasicMaterial }
interface Gift { root: Group; gem: Mesh; beam: Mesh; ground: Mesh; mat: MeshBasicMaterial[] }
interface Shard { mesh: Mesh; life: number; vx: number; vy: number; vz: number; spin: number }

// What warns of danger and what is worth running to: the lanes and rings drawn on the floor before an attack lands, the gifts that foes leave, and the shards when one breaks.
export class NightFx {
  readonly group = new Group();
  private readonly lanes: Lane[] = [];
  private readonly rings: Ring[] = [];
  private readonly gifts: Gift[] = [];
  private readonly shards: Shard[] = [];
  private readonly seenDying = new Set<number>();
  private clock = 0;

  constructor(private readonly world: World) {
    const slab = new BoxGeometry(1, 0.03, 1);
    for (let i = 0; i < LANES; i++) {
      const mat = glowMat(DANGER);
      const mesh = new Mesh(slab, mat);
      mesh.visible = false;
      mesh.renderOrder = 20;
      this.group.add(mesh);
      this.lanes.push({ mesh, mat });
    }
    const disc = new CylinderGeometry(1, 1, 0.03, 48);
    const edge = new RingGeometry(SLAM_RADIUS - 0.18, SLAM_RADIUS, 64).rotateX(-Math.PI / 2);
    const pillar = new CylinderGeometry(1.1, 1.1, 7, 24, 1, true);
    for (let i = 0; i < RINGS; i++) {
      const r = { discMat: glowMat(DANGER), edgeMat: glowMat(DANGER), pillarMat: glowMat(CALL) } as Ring;
      r.disc = new Mesh(disc, r.discMat);
      r.edge = new Mesh(edge, r.edgeMat);
      r.pillar = new Mesh(pillar, r.pillarMat);
      for (const m of [r.disc, r.edge, r.pillar]) {
        m.visible = false;
        m.renderOrder = 20;
        this.group.add(m);
      }
      this.rings.push(r);
    }
    for (let i = 0; i < GIFTS; i++) this.gifts.push(this.makeGift());
    const shard = new BoxGeometry(0.16, 0.16, 0.16);
    const shardMat = new MeshBasicMaterial({ color: 0xdff4ff });
    for (let i = 0; i < SHARDS; i++) {
      const mesh = new Mesh(shard, shardMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.shards.push({ mesh, life: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
    }
  }

  private makeGift(): Gift {
    const root = new Group();
    const mats = [glowMat(0xffffff), glowMat(0xffffff), glowMat(0xffffff)];
    const gem = new Mesh(new OctahedronGeometry(0.3), mats[0]);
    const beam = new Mesh(new CylinderGeometry(0.07, 0.07, 3.4, 8, 1, true), mats[1]);
    const ground = new Mesh(new RingGeometry(0.9, 1.3, 32).rotateX(-Math.PI / 2), mats[2]);
    beam.position.y = 1.7;
    gem.position.y = 1;
    ground.position.y = 0.04;
    root.add(gem, beam, ground);
    root.visible = false;
    this.group.add(root);
    return { root, gem, beam, ground, mat: mats };
  }

  update(views: FoeView[], drops: Drop[], dt: number): void {
    this.clock += dt;
    this.casts(views);
    this.droppings(drops);
    this.breaks(views);
    for (const s of this.shards) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vy -= 9 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y = Math.max(0.05, s.mesh.position.y + s.vy * dt);
      s.mesh.position.z += s.vz * dt;
      s.mesh.rotation.x += s.spin * dt;
      s.mesh.rotation.z += s.spin * 0.7 * dt;
      if (s.life <= 0) s.mesh.visible = false;
    }
  }

  // The floor shows what is about to land: it fills as the moment comes, and flashes just before.
  private casts(views: FoeView[]): void {
    let lane = 0;
    let ring = 0;
    for (const v of views) {
      if (v.state !== ST_CAST) continue;
      const k = Math.min(1, v.age / (CAST_SECS[v.cast] ?? 1.2));
      const flash = k > 0.75 ? 0.5 + 0.5 * Math.sin(this.clock * 40) : 0;
      if (v.cast === CAST_LANE && lane < LANES) this.laneAt(this.lanes[lane++], v, k, flash);
      else if (ring < RINGS && (v.cast === CAST_SLAM || v.cast === CAST_CALL)) this.ringAt(this.rings[ring++], v, k, flash);
    }
    for (let i = lane; i < LANES; i++) this.lanes[i].mesh.visible = false;
    for (let i = ring; i < RINGS; i++) for (const m of [this.rings[i].disc, this.rings[i].edge, this.rings[i].pillar]) m.visible = false;
  }

  private laneAt(l: Lane, v: FoeView, k: number, flash: number): void {
    const hit = raycastWorld(this.world, v.x, v.y + 1.2, v.z, -Math.sin(v.yaw), 0, -Math.cos(v.yaw), LANE_LEN);
    const len = hit ? hit.t : LANE_LEN;
    l.mesh.visible = true;
    l.mesh.scale.set(LANE_HALF * 2, 1, len);
    l.mesh.position.set(v.x - Math.sin(v.yaw) * (len / 2), 0.05, v.z - Math.cos(v.yaw) * (len / 2));
    l.mesh.rotation.y = v.yaw;
    l.mat.opacity = 0.14 + 0.4 * k + 0.3 * flash;
  }

  private ringAt(r: Ring, v: FoeView, k: number, flash: number): void {
    const call = v.cast === CAST_CALL;
    const at = (m: Mesh, y: number): void => {
      m.visible = true;
      m.position.set(v.x, y, v.z);
    };
    at(r.edge, 0.05);
    r.edge.scale.setScalar(call ? 0.62 : 1);
    r.edgeMat.color.setHex(call ? CALL : DANGER);
    r.edgeMat.opacity = 0.7 + 0.3 * flash;
    r.disc.visible = !call;
    r.pillar.visible = call;
    if (call) {
      at(r.pillar, 3.5 * k);
      r.pillar.scale.set(1, Math.max(0.05, k), 1);
      r.pillarMat.opacity = 0.18 + 0.35 * k + 0.2 * flash;
      return;
    }
    at(r.disc, 0.045);
    r.disc.scale.set(SLAM_RADIUS * Math.max(0.05, k), 1, SLAM_RADIUS * Math.max(0.05, k));
    r.discMat.opacity = 0.16 + 0.34 * k + 0.25 * flash;
  }

  private droppings(drops: Drop[]): void {
    this.gifts.forEach((g, i) => {
      const d = drops[i];
      g.root.visible = d !== undefined;
      if (!d) return;
      const color = BUFFS[d.type].color;
      for (const m of g.mat) m.color.setHex(color);
      g.root.position.set(d.x, 0, d.z);
      g.gem.position.y = 1 + Math.sin(this.clock * 3 + i) * 0.12;
      g.gem.rotation.y = this.clock * 2.4;
      const blink = d.sec <= 5 ? 0.5 + 0.5 * Math.sin(this.clock * 14) : 1;
      g.mat[0].opacity = 0.95 * blink;
      g.mat[1].opacity = 0.32 * blink;
      g.mat[2].opacity = (0.35 + 0.15 * Math.sin(this.clock * 4)) * blink;
    });
  }

  // A foe that has just started to fall apart throws shards.
  private breaks(views: FoeView[]): void {
    const now = new Set<number>();
    for (const v of views) {
      if (v.state !== ST_DYING) continue;
      now.add(v.id);
      if (!this.seenDying.has(v.id)) this.burst(v);
    }
    this.seenDying.clear();
    for (const id of now) this.seenDying.add(id);
  }

  private burst(v: FoeView): void {
    const n = v.kind === KIND_BOSS ? 24 : v.kind === 2 ? 12 : 7;
    const tall = FOES[v.kind].height;
    for (let i = 0; i < n; i++) {
      const s = this.shards.find((q) => q.life <= 0);
      if (!s) return;
      const a = (i / n) * Math.PI * 2 + i;
      s.mesh.position.set(v.x, v.y + tall * (0.3 + 0.5 * ((i * 7) % 5) / 5), v.z);
      s.mesh.scale.setScalar(v.kind === KIND_BOSS ? 2.2 : 1);
      s.vx = Math.cos(a) * (1.5 + (i % 3));
      s.vz = Math.sin(a) * (1.5 + (i % 3));
      s.vy = 2 + (i % 4);
      s.spin = 4 + i;
      s.life = 0.9;
      s.mesh.visible = true;
    }
  }
}
