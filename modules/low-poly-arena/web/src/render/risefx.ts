import { Color, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial } from 'three';
import { ST_RISE } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';

const MOUND = new Color(0x3d3126);
const CLODS = 11;
const AHEAD = 0.4;
// Seconds the heaped earth takes to slump once the foe is out.
const SLUMP = 0.9;
const DUST_EVERY = 0.32;

interface Scar { root: Group; mound: Mesh; id: number; at: number[]; leaving: number; since: number }

// What a foe leaves in the ground as it claws up: a mound heaving over its shoulders, clods of earth rolling off it, and dust thrown up, which slumps back when it is out.
export class RiseFx {
  readonly group = new Group();
  private readonly live = new Map<number, Scar>();
  private readonly spare: Scar[] = [];
  private readonly dirt = new MeshLambertMaterial({ color: MOUND });
  private readonly lump = new IcosahedronGeometry(1, 0);
  private readonly dome = new IcosahedronGeometry(1, 1);

  // `dust` puts a puff of earth into the air, as big as the number says.
  constructor(private readonly dust: (at: number[], big: number) => void) {}

  update(views: FoeView[], dt: number): void {
    const rising = new Set<number>();
    for (const v of views) {
      if (v.state !== ST_RISE) continue;
      rising.add(v.id);
      const s = this.live.get(v.id) ?? this.start(v);
      s.leaving = 0;
      s.since += dt;
      this.show(s, v.rise ?? 1, 1);
      if (s.since >= DUST_EVERY) {
        s.since = 0;
        this.dust([s.at[0], s.at[1] + 0.1, s.at[2]], 0.3 + 0.7 * (v.rise ?? 1));
      }
    }
    for (const [id, s] of this.live) {
      if (rising.has(id)) continue;
      s.leaving += dt;
      if (s.leaving >= SLUMP) {
        this.live.delete(id);
        s.root.visible = false;
        this.spare.push(s);
      } else this.show(s, 1, 1 - s.leaving / SLUMP);
    }
  }

  private start(v: FoeView): Scar {
    const s = this.spare.pop() ?? this.make();
    s.id = v.id;
    s.at = [v.x, v.y, v.z];
    s.leaving = 0;
    s.since = DUST_EVERY;
    // A foe leans ahead as it climbs, so the heap sits a little in front of where it stands.
    s.root.position.set(v.x - Math.sin(v.yaw) * AHEAD, v.y, v.z - Math.cos(v.yaw) * AHEAD);
    s.root.rotation.y = v.id * 2.399;
    s.root.visible = true;
    this.live.set(v.id, s);
    return s;
  }

  private make(): Scar {
    const root = new Group();
    const mound = new Mesh(this.dome, this.dirt);
    mound.castShadow = false;
    root.add(mound);
    for (let k = 0; k < CLODS; k++) {
      const clod = new Mesh(this.lump, this.dirt);
      const a = (k / CLODS) * Math.PI * 2 + (k % 3) * 0.2;
      const size = 0.09 + ((k * 7) % 5) * 0.028;
      clod.scale.set(size * 1.3, size * 0.8, size);
      clod.rotation.set(k, k * 2.1, k * 0.7);
      clod.userData.out = [Math.cos(a), Math.sin(a), 0.72 + ((k * 5) % 4) * 0.11, size];
      root.add(clod);
    }
    this.group.add(root);
    return { root, mound, id: -1, at: [0, 0, 0], leaving: 0, since: 0 };
  }

  // The earth heaves as the foe rises and settles when it is out; the clods roll out to its edge.
  private show(s: Scar, rise: number, left: number): void {
    const heave = Math.sin(Math.min(1, rise * 1.25) * Math.PI) * 0.17 + 0.04;
    const wide = 0.4 + 0.3 * Math.min(1, rise * 2);
    s.mound.scale.set(wide, heave * left, wide);
    s.mound.position.y = heave * left * 0.1;
    for (const c of s.root.children.slice(1)) {
      const [x, z, far, size] = c.userData.out as number[];
      const out = wide * far * Math.min(1, 0.35 + rise * 1.6);
      c.position.set(x * out, size * 0.35 * left - size * (1 - left), z * out);
    }
  }
}
