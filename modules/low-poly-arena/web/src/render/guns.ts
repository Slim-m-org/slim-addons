import { Group, Mesh, type Material } from 'three';
import { GeoBuilder } from './geo.ts';

// `body` and `accent` are their own materials, named `gun-body` and `gun-accent`, so a camo can recolour them apart from the steel.
export interface GunMaterials { dull: Material; metal: Material; glow: Material; body: Material; accent: Material }

export interface Gun {
  group: Group;
  // Parts that move: the magazine drops out, the action is pulled back.
  mag: Group | null;
  action: Group | null;
  travel: number;
  muzzle: number;
  // Where the eye lines up when aiming: the height of the sight picture above the gun's own centre, and how far along it is.
  sight: number;
  sightZ: number;
  leftHand: [number, number, number];
  rightHand: [number, number, number];
  port: [number, number, number];
  // A part that turns about the barrel as the gun spins up.
  spin?: Group;
}

export const BLACK = 0x30343b;
export const GREY = 0x565d67;
export const STEEL = 0x8b939d;
export const ORANGE = 0xd9762b;

export class Kit {
  readonly dull = new GeoBuilder();
  readonly metal = new GeoBuilder();
  readonly glow = new GeoBuilder();
  readonly body = new GeoBuilder();
  readonly accent = new GeoBuilder();

  group(m: GunMaterials): Group {
    const g = new Group();
    const parts = [['dull', this.dull, m.dull], ['metal', this.metal, m.metal], ['glow', this.glow, m.glow], ['body', this.body, m.body], ['accent', this.accent, m.accent]] as const;
    for (const [name, part, mat] of parts) {
      if (part.empty) continue;
      const mesh = new Mesh(part.build(), mat);
      mesh.name = name;
      g.add(mesh);
    }
    return g;
  }
}

export function rail(g: GeoBuilder, y: number, from: number, to: number): void {
  g.block(-0.011, y, from, 0.011, y + 0.006, to, GREY, 0.002);
  const n = Math.round((to - from) / 0.02);
  for (let i = 0; i < n; i++) g.box(-0.0125, y + 0.006, from + i * 0.02, 0.0125, y + 0.0105, from + i * 0.02 + 0.01, GREY);
}
