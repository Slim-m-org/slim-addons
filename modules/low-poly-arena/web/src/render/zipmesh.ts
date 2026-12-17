import { Group, Mesh, MeshStandardMaterial } from 'three';
import { cableOf } from '../zipline.ts';
import type { World } from '../world.ts';
import { GeoBuilder } from './geo.ts';
import { dress } from './surface.ts';

const STEEL = 0x9aa2ad;
const DARK = 0x2b2f36;
const SIGNAL = 0xe8c34d;

// The cables of a map and what holds them: a steel rope, a bracket and a pulley at each end, and a painted band on the post.
export function buildZiplines(world: World): Group {
  const g = new GeoBuilder();
  for (const z of world.ziplines) {
    const c = cableOf(z);
    const a = [z.x0, z.y0, z.z0];
    const b = [z.x1, z.y1, z.z1];
    g.bar(a, b, 0.022, 0.022, 6, STEEL, false);
    // A second, thinner strand beside it catches the light.
    g.bar([a[0], a[1] + 0.035, a[2]], [b[0], b[1] + 0.035, b[2]], 0.009, 0.009, 4, 0xc9d0d8, false);
    for (const [p, s] of [[a, 1], [b, -1]] as const) {
      const out = [p[0] + c.ux * s * 0.16, p[1] + c.uy * s * 0.16, p[2] + c.uz * s * 0.16];
      g.block(p[0] - 0.3, p[1] - 0.05, p[2] - 0.3, p[0] + 0.3, p[1] + 0.06, p[2] + 0.3, DARK, 0.02);
      g.bar([p[0], p[1] + 0.06, p[2]], [out[0], out[1] + 0.2, out[2]], 0.05, 0.05, 8, DARK);
      g.block(p[0] - 0.235, p[1] - 1.1, p[2] - 0.235, p[0] + 0.235, p[1] - 0.8, p[2] + 0.235, SIGNAL, 0.01);
      g.block(p[0] - 0.235, p[1] - 0.45, p[2] - 0.235, p[0] + 0.235, p[1] - 0.15, p[2] + 0.235, SIGNAL, 0.01);
    }
  }
  const group = new Group();
  if (!g.empty) {
    const mesh = new Mesh(g.build(), dress(new MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.7 })));
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}
