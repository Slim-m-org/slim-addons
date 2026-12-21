import { Color, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { buildHills } from './hills.ts';
import type { Look } from './looks.ts';
import { dress } from './surface.ts';
import { pine } from './trees.ts';

// The country you see past the edge of the map. Nothing here can be reached or shot.
export function buildSurroundings(world: World, look: Look): Group {
  const group = new Group();
  const hills = buildHills(look, world.terrain !== null);
  group.add(new Mesh(hills.land, dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.12 })));

  const rnd = mulberry32(404);
  const from = world.terrain ? 190 : 50;
  const spots: Array<[number, number, number]> = [];
  for (let tries = 0; spots.length < 1300 && tries < 9000; tries++) {
    const a = rnd() * 6.2832;
    const d = from + rnd() ** 1.5 * 330;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    const y = hills.height(x, z);
    const clump = Math.sin(x * 0.045 + 1) * Math.cos(z * 0.05) + 0.25;
    if (y - look.hillsLevel > 95 || rnd() > 0.35 + clump) continue;
    // A map wider than the ring would otherwise grow trees through its own roofs.
    if (Math.abs(x) < world.half && Math.abs(z) < world.half) continue;
    spots.push([x, y, z]);
  }
  const { wood, leaf } = pine(2);
  const trunks = new InstancedMesh(wood, dress(new MeshLambertMaterial({ vertexColors: true })), spots.length);
  const crowns = new InstancedMesh(leaf, dress(new MeshLambertMaterial({ vertexColors: true }), { through: 0.4 }), spots.length);
  const m = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  const tint = new Color();
  spots.forEach(([x, y, z], i) => {
    const h = 9 + rnd() * 9;
    q.setFromAxisAngle(up, rnd() * 6.28);
    trunks.setMatrixAt(i, m.compose(new Vector3(x, y - 0.4, z), q, new Vector3(h * 0.8, h, h * 0.8)));
    crowns.setMatrixAt(i, m);
    const t = 0.75 + rnd() * 0.4;
    crowns.setColorAt(i, tint.setRGB(t, t, t * 0.92));
  });
  group.add(trunks, crowns);
  return group;
}
