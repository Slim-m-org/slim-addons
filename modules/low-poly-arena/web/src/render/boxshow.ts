import { AdditiveBlending, Box3, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3 } from 'three';
import { cratePool } from '../survival/gameuse.ts';
import type { Station } from '../survival/layoutdef.ts';
import { BOX_NONE, BOX_ROLLING } from '../survival/shop.ts';
import { GUN_MAKERS } from './guns2.ts';
import { dress } from './surface.ts';

const FLICK_SECS = 0.12;
const REST_Y = 1.35;
const LOW_Y = 0.85;
// One gun is about a metre; over the crate it is drawn a little larger so it reads from across the room.
const SIZE = 1.25;

// The gun the mystery crate holds out: guns flick past as it picks, then the one it gives hangs over the lid in a shaft of light.
export class BoxShow {
  readonly group = new Group();
  private readonly guns = new Map<number, Group>();
  private readonly hold = new Group();
  private readonly shaft: Mesh;
  private readonly pool: number[];
  private box = BOX_NONE;
  private t = 0;
  private up = 0;

  constructor(stations: readonly Station[]) {
    const s = stations.find((o) => o.kind === 'crate');
    this.pool = s ? cratePool(0) : [];
    this.group.position.set(s?.x ?? 0, s?.y ?? 0, s?.z ?? 0);
    this.group.rotation.y = s?.yaw ?? 0;
    const cone = new CylinderGeometry(0.5, 0.3, 1.5, 20, 1, true);
    // Bright at the lid and gone at the top; light adds up, so black is nothing.
    const high = cone.getAttribute('position');
    cone.setAttribute('color', new Float32BufferAttribute(Array.from({ length: high.count }, (_, i) => (high.getY(i) < 0 ? [1, 0.83, 0.42] : [0, 0, 0])).flat(), 3));
    this.shaft = new Mesh(cone, new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.1, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
    this.shaft.position.y = 1.5;
    this.group.add(this.shaft, this.hold);
    this.group.visible = false;
  }

  set(box: number): void {
    if (box === BOX_ROLLING && this.box !== BOX_ROLLING) this.up = 0;
    this.box = box;
  }

  update(dt: number): void {
    this.group.visible = this.box !== BOX_NONE && this.pool.length > 0;
    if (!this.group.visible) return;
    this.t += dt;
    const rolling = this.box === BOX_ROLLING;
    this.up = Math.min(1, this.up + dt / 1.2);
    const shown = rolling ? this.pool[Math.floor(this.t / FLICK_SECS) % this.pool.length] : this.box;
    if (!this.guns.has(shown)) this.guns.set(shown, this.make(shown));
    for (const [i, g] of this.guns) g.visible = i === shown;
    this.hold.position.y = LOW_Y + (REST_Y - LOW_Y) * this.up * (2 - this.up) + Math.sin(this.t * 2) * 0.03;
    this.hold.rotation.y = rolling ? 0 : Math.sin(this.t * 0.8) * 0.35;
  }

  // Laid along the lid with its middle on the spot, muzzle to the side, so it is seen in profile from the front.
  private make(item: number): Group {
    const lit = (): MeshLambertMaterial => dress(new MeshLambertMaterial({ vertexColors: true, emissive: 0x3a3428 }), { grain: 0.2 });
    const gun = GUN_MAKERS[item]({ dull: lit(), metal: lit(), body: lit(), accent: lit(), glow: new MeshBasicMaterial({ vertexColors: true }) }).group;
    gun.position.sub(new Box3().setFromObject(gun).getCenter(new Vector3()));
    const turned = new Group();
    turned.add(gun);
    turned.rotation.y = Math.PI / 2;
    turned.scale.setScalar(SIZE);
    this.hold.add(turned);
    return turned;
  }
}
