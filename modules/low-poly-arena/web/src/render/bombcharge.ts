import {
  AdditiveBlending, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry, type Object3D, type BufferGeometry, type Scene,
} from 'three';
import type { ViewEnt } from '../interp.ts';
import { PH_PLANTED, type BombFrame } from '../bomb/pack.ts';
import { GeoBuilder } from './geo.ts';

// How long a planted charge's light stays lit after each beep.
const FLASH_MS = 110;

// A generic demolition charge: three olive bricks strapped to a slab, a timer box and an aerial.
function chargeBody(): BufferGeometry {
  const g = new GeoBuilder();
  g.block(-0.3, 0, -0.2, 0.3, 0.05, 0.2, 0x2f343a, 0.015);
  for (const x of [-0.19, 0, 0.19]) g.block(x - 0.08, 0.05, -0.15, x + 0.08, 0.27, 0.15, 0xc8b27a, 0.02);
  for (const x of [-0.1, 0.1]) g.block(x - 0.018, 0.04, -0.17, x + 0.018, 0.29, 0.17, 0x23272e, 0.008);
  g.block(-0.12, 0.27, -0.1, 0.12, 0.35, 0.1, 0x3c4a3a, 0.015);
  g.block(-0.08, 0.35, -0.02, 0.08, 0.37, 0.08, 0x0b0d10, 0.004);
  g.bar([0.2, 0.27, 0], [0.2, 0.52, 0], 0.012, 0.01, 5, 0x15181c);
  g.bar([-0.2, 0.05, 0.2], [-0.2, 0.05, 0.3], 0.01, 0.01, 4, 0xc23b2a);
  return g.build();
}

// Strapped to the carrier's back: the slab stands up with its flat side against them, whichever way they face.
export function onBack(g: Object3D, c: { x: number; y: number; z: number; yaw: number; crouch: boolean }): void {
  g.position.set(c.x + Math.sin(c.yaw) * 0.3, c.y + (c.crouch ? 0.55 : 0.85), c.z + Math.cos(c.yaw) * 0.3);
  g.rotation.set(Math.PI / 2, c.yaw, 0, 'YXZ');
}

interface Piece { group: Group; lamp: MeshBasicMaterial; glow: Mesh; ring: Mesh }

// Draws the charge wherever it exists: on the carrier's back, lying where it dropped, and planted with a light that follows the beeps.
export class BombCharge {
  private readonly body = chargeBody();
  private readonly bodyMat = new MeshLambertMaterial({ vertexColors: true });
  private readonly bulb = new SphereGeometry(0.07, 8, 6);
  private readonly halo = new SphereGeometry(0.28, 10, 8);
  private readonly ringGeo = new CylinderGeometry(0.75, 0.75, 0.05, 20, 1, true);
  private readonly pieces = { back: this.piece(0.8), drop: this.piece(1.6), plant: this.piece(1.6) };

  constructor(private readonly scene: Scene) {
    for (const p of Object.values(this.pieces)) {
      p.group.visible = false;
      scene.add(p.group);
    }
    this.pieces.back.ring.visible = false;
  }

  private piece(scale: number): Piece {
    const group = new Group();
    const lamp = new MeshBasicMaterial({ color: 0xff2a18 });
    const bulb = new Mesh(this.bulb, lamp);
    bulb.position.set(0.2, 0.55, 0);
    const glow = new Mesh(this.halo, new MeshBasicMaterial({ color: 0xff3a20, blending: AdditiveBlending, transparent: true, opacity: 0.55, depthWrite: false }));
    glow.position.copy(bulb.position);
    const ring = new Mesh(this.ringGeo, new MeshBasicMaterial({ color: 0xffb53c, blending: AdditiveBlending, transparent: true, opacity: 0.35, depthWrite: false, side: DoubleSide }));
    ring.position.y = 0.03;
    group.add(new Mesh(this.body, this.bodyMat), bulb, glow, ring);
    group.scale.setScalar(scale);
    return { group, lamp, glow, ring };
  }

  // `beepAt` is when the planted charge last beeped, on the page's clock, so the light and the sound are one.
  update(f: BombFrame | null, views: readonly ViewEnt[], mySlot: number, timeMs: number, beepAt: number): void {
    const { back, drop, plant } = this.pieces;
    back.group.visible = drop.group.visible = plant.group.visible = false;
    if (!f) return;
    const carrier = f.car >= 0 && f.car !== mySlot ? views.find((v) => v.slot === f.car && v.alive) : undefined;
    if (carrier) {
      back.group.visible = true;
      onBack(back.group, carrier);
      this.glowAt(back, 0.25 + 0.2 * (Math.sin(timeMs / 380) > 0.6 ? 1 : 0), 0xffb53c);
    }
    if (f.drop && !f.pl) {
      drop.group.visible = true;
      drop.group.position.set(f.drop[0] / 100, f.drop[1] / 100, f.drop[2] / 100);
      drop.ring.visible = true;
      drop.ring.scale.setScalar(0.8 + 0.2 * Math.sin(timeMs / 300));
      this.glowAt(drop, 0.35 + 0.35 * (Math.sin(timeMs / 450) > 0 ? 1 : 0), 0xffb53c);
    }
    if (f.pl) {
      plant.group.visible = true;
      plant.group.position.set(f.pl[1] / 100, f.pl[2] / 100, f.pl[3] / 100);
      plant.ring.visible = false;
      const live = f.ph === PH_PLANTED;
      const lit = live ? timeMs - beepAt < FLASH_MS : false;
      this.glowAt(plant, lit ? 1 : 0.05, 0xff2a18);
    }
  }

  private glowAt(p: Piece, level: number, hex: number): void {
    p.lamp.color.setHex(hex).multiplyScalar(0.25 + level * 1.5);
    p.glow.visible = level > 0.3;
    p.glow.scale.setScalar(0.6 + level);
  }

  dispose(): void {
    const seen = new Set<{ dispose(): void }>([this.body, this.bodyMat, this.bulb, this.halo, this.ringGeo]);
    for (const p of Object.values(this.pieces)) {
      this.scene.remove(p.group);
      seen.add(p.lamp);
      seen.add(p.glow.material as MeshBasicMaterial);
      seen.add(p.ring.material as MeshBasicMaterial);
    }
    for (const d of seen) d.dispose();
  }
}
