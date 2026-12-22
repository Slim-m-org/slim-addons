import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Object3D } from 'three';
import { camoById, camoIndex } from '../camo.ts';
import type { GunMaterials } from './guns.ts';
import { edgeDistances } from './camoshader.ts';

// Parts darker than this keep their own colour, so sights, grips and magazines stay readable under any camo.
const KEEP_BELOW = 0.045;
const PLAIN = 'plainGeometry';

const cache = new WeakMap<BufferGeometry, Map<number, BufferGeometry>>();
const lum = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// A corner's brightness under a camo, or 0 where the part keeps its own colour.
function keepOf(r: number, g: number, b: number): number {
  const l = lum(r, g, b);
  return l < KEEP_BELOW ? 0 : Math.min(1.3, Math.max(0.85, 0.8 + 0.3 * (l / 0.16)));
}

// A copy of a flat-coloured gun geometry with the camo painted on, face by face.
export function camoGeometry(plain: BufferGeometry, id: number): BufferGeometry {
  const def = camoById(id);
  if (!def) return plain;
  const done = cache.get(plain) ?? new Map<number, BufferGeometry>();
  cache.set(plain, done);
  const had = done.get(id);
  if (had) return had;
  const pos = plain.getAttribute('position');
  const src = plain.getAttribute('color');
  const out = new Float32Array(src.count * 3);
  const palette = def.colors.map((hex) => new Color(hex));
  for (let t = 0; t < pos.count / 3; t++) {
    const v = [0, 1, 2].map((k) => t * 3 + k);
    const cx = (pos.getX(v[0]) + pos.getX(v[1]) + pos.getX(v[2])) / 3;
    const cy = (pos.getY(v[0]) + pos.getY(v[1]) + pos.getY(v[2])) / 3;
    const cz = (pos.getZ(v[0]) + pos.getZ(v[1]) + pos.getZ(v[2])) / 3;
    const tint = palette[camoIndex(def, cx, cy, cz, t)];
    for (const i of v) {
      const [r, g, b] = [src.getX(i), src.getY(i), src.getZ(i)];
      const k = keepOf(r, g, b);
      out[i * 3] = k === 0 ? r : tint.r * k;
      out[i * 3 + 1] = k === 0 ? g : tint.g * k;
      out[i * 3 + 2] = k === 0 ? b : tint.b * k;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', plain.getAttribute('normal'));
  geo.setAttribute('color', new BufferAttribute(out, 3));
  done.set(id, geo);
  return geo;
}

// A mesh that takes paint, with its unpainted geometry; parts that give off light are left alone.
function eachPainted(root: Object3D, fn: (mesh: Mesh, plain: BufferGeometry) => void): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || mesh.material instanceof MeshBasicMaterial) return;
    const plain = (mesh.userData[PLAIN] as BufferGeometry | undefined) ?? mesh.geometry;
    mesh.userData[PLAIN] = plain;
    fn(mesh, plain);
  });
}

// Paints a weapon's meshes with a camo, face by face, or takes it off with id 0.
export function applyCamo(root: Object3D, id: number): void {
  eachPainted(root, (mesh, plain) => (mesh.geometry = camoGeometry(plain, id)));
}

// Adds what the per-pixel finish reads to a painted weapon. It costs time and memory, so only a gun drawn that way gets it.
export function detailCamo(root: Object3D): void {
  eachPainted(root, (mesh, plain) => {
    if (mesh.geometry === plain || mesh.geometry.hasAttribute('camoEdge')) return;
    const src = plain.getAttribute('color');
    const keep = Float32Array.from({ length: src.count }, (_, i) => keepOf(src.getX(i), src.getY(i), src.getZ(i)));
    mesh.geometry.setAttribute('camoKeep', new BufferAttribute(keep, 1));
    mesh.geometry.setAttribute('camoEdge', edgeDistances(plain));
  });
}

// Stand-in materials for building a gun's shape without drawing it; glow is the one applyCamo skips.
export function shapeMaterials(): GunMaterials {
  return { dull: new MeshLambertMaterial(), metal: new MeshLambertMaterial(), glow: new MeshBasicMaterial(), body: new MeshLambertMaterial(), accent: new MeshLambertMaterial() };
}
