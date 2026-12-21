import { Box3, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Vector3, type Material } from 'three';
import type { Station } from '../survival/layout.ts';
import { GeoBuilder } from './geo.ts';
import { GUN_MAKERS } from './guns2.ts';
import { BLADE } from '../combat.ts';
import { dress } from './surface.ts';

const CHALK = 0xe4dfce;
const IRON = 0x24282d;

// The weapon a wall sells, hung on its wall as the real thing: a gun lies along two hooks over a chalk outline, a blade stands point up on two pegs.
export function wallGuns(stations: Station[]): Group {
  const root = new Group();
  const lit = (): MeshLambertMaterial => dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.2 });
  const mats = { dull: lit(), metal: lit(), body: lit(), accent: lit(), glow: new MeshBasicMaterial({ vertexColors: true }) };
  const chalk = lit();
  for (const s of stations) {
    if (s.kind !== 'wall') continue;
    const make = GUN_MAKERS[s.item];
    if (!make) continue;
    const gun = make(mats as unknown as { dull: Material; metal: Material; glow: Material; body: Material; accent: Material }).group;
    const blade = s.item === BLADE;
    const out = new Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw));
    const along = blade ? new Vector3(0, 1, 0) : new Vector3(out.z, 0, -out.x);
    const box = new Box3().setFromObject(gun);
    const centre = box.getCenter(new Vector3());
    const holder = new Group();
    gun.position.sub(centre);
    holder.add(gun);
    holder.quaternion.copy(new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), along));
    const size = box.getSize(new Vector3());
    const length = Math.max(size.x, size.y, size.z);
    const y = blade ? 1.5 : 1.45;
    holder.position.set(s.x + out.x * 0.13, y, s.z + out.z * 0.13);
    root.add(holder);
    root.add(mount(s, out, length, y, chalk, blade));
  }
  return root;
}

// The backboard, the hooks and the chalk line round the weapon, as one mesh facing out from the wall.
function mount(s: Station, out: Vector3, length: number, y: number, chalk: Material, blade: boolean): Mesh {
  const g = new GeoBuilder();
  const side = new Vector3(out.z, 0, -out.x);
  const at = (u: number, h: number, v: number): number[] => [s.x + side.x * u + out.x * v, h, s.z + side.z * u + out.z * v];
  const slab = (u0: number, h0: number, v0: number, u1: number, h1: number, v1: number, hex: number): void => {
    const a = at(u0, h0, v0);
    const b = at(u1, h1, v1);
    g.block(Math.min(a[0], b[0]), h0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), h1, Math.max(a[2], b[2]), hex, 0.008);
  };
  const half = length / 2 + 0.12;
  if (blade) {
    slab(-0.16, y - half, 0.0, 0.16, y + half, 0.04, 0x4a3b2c);
    for (const dy of [-0.08, 0.14]) slab(-0.05, y + dy, 0.04, 0.05, y + dy + 0.03, 0.12, IRON);
    for (const dy of [-half, half - 0.02]) slab(-0.17, y + dy, 0.04, 0.17, y + dy + 0.02, 0.05, CHALK);
  } else {
    slab(-half, y - 0.22, 0.0, half, y + 0.22, 0.04, 0x4a3b2c);
    for (const du of [-0.3, 0.25]) slab(du * length - 0.03, y - 0.1, 0.04, du * length + 0.03, y - 0.04, 0.13, IRON);
    slab(-half + 0.02, y - 0.2, 0.04, half - 0.02, y - 0.17, 0.05, CHALK);
    slab(-half + 0.02, y + 0.17, 0.04, half - 0.02, y + 0.2, 0.05, CHALK);
    slab(-half + 0.02, y - 0.2, 0.04, -half + 0.05, y + 0.2, 0.05, CHALK);
    slab(half - 0.05, y - 0.2, 0.04, half - 0.02, y + 0.2, 0.05, CHALK);
  }
  const mesh = new Mesh(g.build(), chalk);
  return mesh;
}
