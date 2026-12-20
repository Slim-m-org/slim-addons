import {
  AdditiveBlending, BoxGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, TorusGeometry, type Material,
} from 'three';
import { FLARE_SPEED, MINE_ARM_S, podScale, QUAKE_REACH, QUAKE_WINDUP_S, SEEKER_SPEED } from '../items.ts';
import { ITEM_FLARE, ITEM_MINE, ITEM_QUAKE, ITEM_SEEKER, type PodRec } from '../wire.ts';
import type { Particles } from './fx.ts';

const TOSS_S = 0.5;
const TOSS_BACK = 5.5;
const FLARE_COLORS = [0xff8a1f, 0xffd24a];
export const POD_TINT: Record<number, number> = { [ITEM_FLARE]: 0xff8a1f, [ITEM_SEEKER]: 0xe86aa8, [ITEM_MINE]: 0xffb02e, [ITEM_QUAKE]: 0xc9a46a };

const lit = (color: number): MeshLambertMaterial => new MeshLambertMaterial({ color, flatShading: true });
const bright = (color: number, opacity = 1): MeshBasicMaterial => new MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });

interface Shared {
  rocket: Group;
  orb: Group;
  mine: Group;
  ring: RingGeometry;
  disc: RingGeometry;
}

let shared: Shared | null = null;

// Built once and cloned per pod: the models are a few dozen triangles each.
function models(): Shared {
  if (shared) return shared;
  const rocket = new Group();
  const body = new Mesh(new CylinderGeometry(0.2, 0.2, 1.3, 8), lit(0xf2f4f8));
  const nose = new Mesh(new ConeGeometry(0.2, 0.5, 8), lit(0xe0443e));
  nose.position.y = 0.9;
  const band = new Mesh(new CylinderGeometry(0.21, 0.21, 0.16, 8), lit(0xff8a1f));
  band.position.y = 0.2;
  rocket.add(body, nose, band);
  for (let i = 0; i < 3; i++) {
    const fin = new Mesh(new BoxGeometry(0.05, 0.4, 0.36), lit(0xff8a1f));
    const a = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.26, -0.55, Math.sin(a) * 0.26);
    fin.rotation.y = -a;
    rocket.add(fin);
  }
  const orb = new Group();
  orb.add(new Mesh(new IcosahedronGeometry(0.5, 0), lit(0xe86aa8)));
  for (const tilt of [0.5, -0.5]) {
    const ring = new Mesh(new TorusGeometry(0.85, 0.05, 5, 18), bright(0xffe3f0, 0.9));
    ring.rotation.x = Math.PI / 2 + tilt;
    ring.userData.spin = tilt * 6;
    orb.add(ring);
  }
  const mine = new Group();
  const hull = new Mesh(new IcosahedronGeometry(0.62, 1), lit(0x2a2e36));
  mine.add(hull);
  const tips = new IcosahedronGeometry(0.62, 0).attributes.position;
  const spike = new ConeGeometry(0.13, 0.5, 5);
  for (let i = 0; i < tips.count; i += 3) {
    const s = new Mesh(spike, lit(0x888e98));
    s.position.set(tips.getX(i), tips.getY(i), tips.getZ(i)).multiplyScalar(1.12);
    s.lookAt(s.position.clone().multiplyScalar(2));
    s.rotateX(Math.PI / 2);
    mine.add(s);
  }
  const light = new Mesh(new IcosahedronGeometry(0.16, 0), new MeshBasicMaterial({ color: 0xffb02e }));
  light.position.y = 0.72;
  light.name = 'light';
  mine.add(light);
  shared = { rocket, orb, mine, ring: new RingGeometry(0.93, 1, 56), disc: new RingGeometry(0.02, 1, 40) };
  shared.ring.rotateX(-Math.PI / 2);
  shared.disc.rotateX(-Math.PI / 2);
  return shared;
}

// How far a pod has flown since the host last sent it.
function travelled(p: PodRec, age: number, scale: number): number {
  if (p.kind === ITEM_FLARE) return FLARE_SPEED * scale * age;
  if (p.kind === ITEM_SEEKER) return Math.min(SEEKER_SPEED, 28 + 36 * p.age) * scale * age;
  return 0;
}

interface Item { group: Group; kind: number; spin: Group | null; mats: Material[]; seen: number }

// Everything in flight or lying on the road: flares, seekers, mines and quake waves.
export class PodLayer {
  readonly group = new Group();
  private readonly items = new Map<number, Item>();
  private readonly acc = new Map<number, number>();
  private time = 0;
  private frameNo = 0;
  // The room's top speed, which the host's flares and seekers fly faster by.
  top = 34;

  constructor(private readonly groundAt: (x: number, z: number) => number) {}

  private build(p: PodRec): Item {
    const m = models();
    const group = new Group();
    const mats: Material[] = [];
    let spin: Group | null = null;
    if (p.kind === ITEM_FLARE) {
      spin = m.rocket.clone();
      const holder = new Group();
      holder.rotation.x = Math.PI / 2;
      holder.add(spin);
      group.add(holder);
    } else if (p.kind === ITEM_SEEKER) {
      spin = m.orb.clone();
      const core = spin.children[0] as Mesh;
      core.material = (core.material as MeshLambertMaterial).clone();
      mats.push(core.material);
      group.add(spin);
    } else if (p.kind === ITEM_MINE) {
      const mine = m.mine.clone();
      const light = mine.getObjectByName('light') as Mesh;
      light.material = (light.material as MeshBasicMaterial).clone();
      mats.push(light.material);
      group.add(mine);
    } else {
      const edge = bright(0xe8d2a0, 0.9);
      const dust = bright(0xc9a46a, 0.22);
      const ring = new Mesh(m.ring, edge);
      const disc = new Mesh(m.disc, dust);
      ring.name = 'ring';
      disc.name = 'disc';
      group.add(ring, disc);
      mats.push(edge, dust);
    }
    group.renderOrder = 3;
    this.group.add(group);
    const item = { group, kind: p.kind, spin, mats, seen: 0 };
    this.items.set(p.id, item);
    return item;
  }

  // `age` is the seconds since the host sent these, so a pod keeps moving between frames.
  set(pods: readonly PodRec[], age: number, mySlot: number): void {
    this.frameNo++;
    for (const p of pods) {
      const it = this.items.get(p.id) ?? this.build(p);
      it.seen = this.frameNo;
      const t = p.age + age;
      const sin = Math.sin(p.yaw);
      const cos = Math.cos(p.yaw);
      const run = travelled(p, age, podScale(this.top));
      let x = p.x + sin * run;
      let z = p.z + cos * run;
      let y = this.groundAt(x, z);
      if (p.kind === ITEM_FLARE) y += 1.0;
      else if (p.kind === ITEM_SEEKER) y += 1.2 + Math.sin(this.time * 7 + p.id) * 0.12;
      else if (p.kind === ITEM_MINE) {
        const u = Math.min(1, t / TOSS_S);
        x += sin * TOSS_BACK * (1 - u);
        z += cos * TOSS_BACK * (1 - u);
        y = this.groundAt(x, z) + 0.55 + Math.sin(u * Math.PI) * 2.4;
        it.group.rotation.set(u * 9, p.id, u * 5);
      }
      it.group.position.set(x, y, z);
      if (p.kind === ITEM_FLARE || p.kind === ITEM_SEEKER) it.group.rotation.y = p.yaw;
      this.pose(it, p, t, mySlot);
    }
    for (const [id, it] of this.items) {
      if (it.seen === this.frameNo) continue;
      this.group.remove(it.group);
      for (const m of it.mats) m.dispose();
      this.items.delete(id);
      this.acc.delete(id);
    }
  }

  private pose(it: Item, p: PodRec, t: number, mySlot: number): void {
    if (p.kind === ITEM_FLARE && it.spin) it.spin.rotation.y = this.time * 14;
    else if (p.kind === ITEM_SEEKER && it.spin) {
      it.spin.rotation.y = this.time * 3;
      for (const c of it.spin.children) if (c.userData.spin) c.rotation.z = this.time * c.userData.spin;
      const locked = p.target === mySlot;
      const core = it.spin.children[0] as Mesh;
      (core.material as MeshLambertMaterial).color.setHex(locked && Math.floor(this.time * 8) % 2 === 0 ? 0xff3b3b : 0xe86aa8);
      it.group.scale.setScalar(locked ? 1.25 : 1);
    } else if (p.kind === ITEM_MINE) {
      const light = it.group.getObjectByName('light') as Mesh | undefined;
      if (light) {
        const blink = Math.floor(this.time * 4) % 2 === 0 ? 0xff3b3b : 0x401010;
        (light.material as MeshBasicMaterial).color.setHex(t >= MINE_ARM_S ? blink : 0xffb02e);
      }
      if (t >= TOSS_S) it.group.rotation.set(0, p.id, 0);
    } else if (p.kind === ITEM_QUAKE) this.poseQuake(it, t);
  }

  private poseQuake(it: Item, t: number): void {
    const ring = it.group.getObjectByName('ring') as Mesh;
    const disc = it.group.getObjectByName('disc') as Mesh;
    it.group.position.y += 0.15;
    const [edge, dust] = it.mats as [MeshBasicMaterial, MeshBasicMaterial];
    if (t < QUAKE_WINDUP_S) {
      const u = t / QUAKE_WINDUP_S;
      ring.scale.setScalar(QUAKE_REACH * 0.55 * (1 - u) + 1.5);
      disc.scale.setScalar(QUAKE_REACH * 0.3 * u + 0.5);
      edge.opacity = 0.25 + 0.6 * u;
      dust.opacity = 0.1 + 0.25 * u;
    } else {
      const u = Math.min(1, (t - QUAKE_WINDUP_S) / 0.5);
      ring.scale.setScalar(2 + (QUAKE_REACH - 2) * u);
      disc.scale.setScalar(2 + (QUAKE_REACH - 2) * u);
      edge.opacity = 0.9 * (1 - u * u);
      dust.opacity = 0.3 * (1 - u);
    }
  }

  // Trails and dust, a little each frame.
  update(dt: number, fx: Particles, pods: readonly PodRec[], age: number): void {
    this.time += dt;
    for (const p of pods) {
      const it = this.items.get(p.id);
      if (!it) continue;
      const rate = (n: number): number => {
        const a = (this.acc.get(p.id) ?? 0) + n * dt;
        const k = Math.floor(a);
        this.acc.set(p.id, a - k);
        return k;
      };
      const pos = it.group.position;
      const sin = Math.sin(p.yaw);
      const cos = Math.cos(p.yaw);
      if (p.kind === ITEM_FLARE) {
        for (let k = rate(90); k > 0; k--) {
          fx.glow.spawn(pos.x - sin * 0.9, pos.y, pos.z - cos * 0.9, -sin * 4 + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.2, -cos * 4 + (Math.random() - 0.5) * 1.2, 0.35, 0.8, FLARE_COLORS[k % 2], 0.9, -0.5, 0);
        }
        for (let k = rate(30); k > 0; k--) fx.soft.spawn(pos.x - sin * 1.5, pos.y - 0.2, pos.z - cos * 1.5, (Math.random() - 0.5) * 1.5, 0.4, (Math.random() - 0.5) * 1.5, 0.6, 0.45, 0xd8dde4, 0.35, 1.4, 0);
      } else if (p.kind === ITEM_SEEKER) {
        for (let k = rate(70); k > 0; k--) fx.glow.spawn(pos.x + (Math.random() - 0.5) * 0.6, pos.y, pos.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 2, 0.4, (Math.random() - 0.5) * 2, 0.45, 0.6, 0xe86aa8, 0.85, -0.6, 0);
      } else if (p.kind === ITEM_QUAKE && p.age + age >= QUAKE_WINDUP_S) {
        const reach = Math.min(QUAKE_REACH, 2 + (QUAKE_REACH - 2) * Math.min(1, (p.age + age - QUAKE_WINDUP_S) / 0.5));
        for (let k = rate(120); k > 0; k--) {
          const a = Math.random() * Math.PI * 2;
          fx.dust(pos.x + Math.sin(a) * reach, pos.y, pos.z + Math.cos(a) * reach, Math.sin(a) * 6, Math.cos(a) * 6, 0xb9a47e);
        }
      }
    }
  }
}
