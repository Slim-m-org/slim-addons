import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, type BufferGeometry, type Scene,
} from 'three';
import { SENTRY_H, SENTRY_HP, SENTRY_W } from '../streaks.ts';
import type { CrateRec, SentryRec } from '../streakwire.ts';
import { GeoBuilder } from './geo.ts';

const CRATE = 0.9;
const FALL_FROM = 38;

function sentryBody(): BufferGeometry {
  const g = new GeoBuilder();
  const steel = 0x59616c;
  for (const a of [0, 2.094, 4.189]) g.bar([Math.sin(a) * 0.05, 0.52, Math.cos(a) * 0.05], [Math.sin(a) * SENTRY_W * 0.95, 0.0, Math.cos(a) * SENTRY_W * 0.95], 0.03, 0.04, 6, 0x3a4048);
  g.block(-0.07, 0.4, -0.07, 0.07, 0.6, 0.07, steel, 0.02);
  return g.build();
}

function sentryHead(): BufferGeometry {
  const g = new GeoBuilder();
  g.block(-0.25, 0.6, -0.22, 0.25, 0.98, 0.26, 0xe9e9e9, 0.05);
  g.block(-0.2, 0.72, -0.26, 0.2, 0.9, -0.22, 0x2a2e35, 0.02);
  g.bar([-0.08, 0.8, -0.2], [-0.08, 0.8, -0.32], 0.028, 0.026, 7, 0x23272e);
  g.bar([0.08, 0.8, -0.2], [0.08, 0.8, -0.32], 0.028, 0.026, 7, 0x23272e);
  g.block(-0.05, 0.98, -0.05, 0.05, 1.1, 0.05, 0x23272e, 0.01);
  return g.build();
}

function crateBody(): BufferGeometry {
  const g = new GeoBuilder();
  const h = CRATE / 2;
  g.block(-h, 0, -h, h, CRATE, h, 0xd9762b, 0.03);
  for (const s of [-1, 1]) {
    g.block(s * h * 0.78 - 0.04, 0, -h - 0.005, s * h * 0.78 + 0.04, CRATE, h + 0.005, 0x2d3036, 0.01);
    g.block(-h - 0.005, 0, s * h * 0.78 - 0.04, h + 0.005, CRATE, s * h * 0.78 + 0.04, 0x2d3036, 0.01);
  }
  g.block(-0.14, CRATE - 0.01, -0.14, 0.14, CRATE + 0.03, 0.14, 0xf0f0f0, 0.01);
  return g.build();
}

// What a killstreak puts in the world: sentries that turn and shoot, and supply crates that float down.
export class Props {
  private readonly sentries = new Map<number, { group: Group; head: Group; hp: Mesh; mat: MeshLambertMaterial }>();
  private readonly crates = new Map<number, Group>();
  private readonly bodyGeo = sentryBody();
  private readonly headGeo = sentryHead();
  private readonly crateGeo = crateBody();
  private readonly hpGeo = new CylinderGeometry(0.5, 0.5, 1, 6).rotateZ(Math.PI / 2);
  private readonly chute = new SphereGeometry(1.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  private readonly beam = new CylinderGeometry(0.07, 0.07, 22, 6, 1, true);
  private readonly beamMat = new MeshBasicMaterial({ color: new Color(0.3, 2.2, 1.7), blending: AdditiveBlending, transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide });
  private readonly chuteMat = new MeshBasicMaterial({ color: 0xe9e9e9, side: DoubleSide });
  private readonly crateMat = new MeshLambertMaterial({ vertexColors: true });

  constructor(private readonly scene: Scene, private readonly color: (slot: number) => Color) {}

  update(sy: SentryRec[], cr: CrateRec[], ageMs: number, timeMs: number): void {
    this.sync(this.sentries, sy.map((s) => s.id), (id) => this.makeSentry(sy.find((s) => s.id === id)!), (rec) => rec.group);
    for (const s of sy) {
      const o = this.sentries.get(s.id)!;
      o.group.position.set(s.x / 100, s.y / 100, s.z / 100);
      o.head.rotation.y = s.yaw / 1000;
      const frac = Math.max(0.02, Math.min(1, s.hp / SENTRY_HP));
      o.hp.scale.set(frac * 0.5, 0.05, 0.05);
      o.hp.position.set(0, SENTRY_H + 0.3, 0);
      (o.hp.material as MeshBasicMaterial).color.setRGB(1 - frac * 0.7, 0.25 + frac * 0.7, 0.2);
    }
    this.sync(this.crates, cr.map((c) => c.id), () => this.makeCrate(), (g) => g);
    for (const c of cr) {
      const g = this.crates.get(c.id)!;
      const left = Math.max(0, c.fall * 100 - ageMs);
      const down = left / 2800;
      g.position.set(c.x / 100, c.y / 100 + down * FALL_FROM, c.z / 100);
      g.rotation.y = down * 2;
      g.children[1].visible = left > 0;
      const glow = left > 0 ? 0.3 : 1 + 0.2 * Math.sin(timeMs / 250);
      g.children[2].scale.set(glow, 1, glow);
    }
  }

  private sync<T>(have: Map<number, T>, want: number[], make: (id: number) => T, group: (o: T) => Group): void {
    for (const [id, o] of have) {
      if (want.includes(id)) continue;
      this.scene.remove(group(o));
      have.delete(id);
    }
    for (const id of want) {
      if (have.has(id)) continue;
      const o = make(id);
      this.scene.add(group(o));
      have.set(id, o);
    }
  }

  private makeSentry(s: SentryRec): { group: Group; head: Group; hp: Mesh; mat: MeshLambertMaterial } {
    const mat = new MeshLambertMaterial({ vertexColors: true, color: this.color(s.owner) });
    const group = new Group();
    const head = new Group();
    head.add(new Mesh(this.headGeo, mat));
    const hp = new Mesh(this.hpGeo, new MeshBasicMaterial({ color: 0x3fe0c0 }));
    group.add(new Mesh(this.bodyGeo, mat), head, hp);
    return { group, head, hp, mat };
  }

  private makeCrate(): Group {
    const g = new Group();
    const chute = new Mesh(this.chute, this.chuteMat);
    chute.position.y = 3.4;
    const beam = new Mesh(this.beam, this.beamMat);
    beam.position.y = 11;
    g.add(new Mesh(this.crateGeo, this.crateMat), chute, beam);
    return g;
  }
}
