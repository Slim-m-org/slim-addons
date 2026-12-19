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

const BLACK = 0x30343b;
const GREY = 0x565d67;
const STEEL = 0x8b939d;
const ORANGE = 0xd9762b;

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

export function rifle(m: GunMaterials): Gun {
  const k = new Kit();
  k.body.block(-0.026, -0.042, -0.2, 0.026, 0.034, 0.1, 0x66717d, 0.008);
  k.body.block(-0.022, -0.066, -0.14, 0.022, -0.036, -0.045, 0x56606b, 0.006);
  k.metal.block(-0.0275, 0.0, -0.16, 0.0275, 0.02, -0.05, BLACK, 0.003);
  k.body.block(-0.029, -0.03, -0.5, 0.029, 0.032, -0.2, 0x7a8693, 0.012);
  for (let i = 0; i < 6; i++) k.dull.block(-0.0305, -0.008, -0.475 + i * 0.046, 0.0305, 0.012, -0.447 + i * 0.046, BLACK, 0.004);
  k.accent.block(-0.0305, -0.029, -0.49, 0.0305, -0.021, -0.21, ORANGE, 0.003);
  rail(k.metal, 0.033, -0.49, 0.09);
  k.metal.bar([0, 0.004, -0.5], [0, 0.004, -0.66], 0.0105, 0.0105, 10, STEEL);
  k.metal.bar([0, 0.004, -0.64], [0, 0.004, -0.725], 0.0165, 0.0165, 10, BLACK);
  for (const z of [-0.66, -0.685, -0.71]) k.metal.box(-0.0172, 0.0, z - 0.004, 0.0172, 0.008, z + 0.004, STEEL);
  k.metal.bar([0, 0.002, 0.1], [0, 0.002, 0.24], 0.0135, 0.0135, 8, GREY);
  k.body.block(-0.019, -0.062, 0.17, 0.019, 0.026, 0.3, 0x66717d, 0.01);
  k.dull.block(-0.021, -0.072, 0.295, 0.021, 0.032, 0.318, BLACK, 0.006);
  k.dull.bar([0, -0.03, 0.035], [0, -0.135, 0.078], 0.023, 0.019, 7, BLACK);
  k.metal.bar([0, -0.068, -0.035], [0, -0.068, 0.028], 0.0035, 0.0035, 5, BLACK);
  // The sight: a hood with a dot floating in it.
  k.metal.block(-0.017, 0.044, -0.1, 0.017, 0.056, -0.035, BLACK, 0.003);
  for (const x of [-0.0195, 0.0165]) k.metal.block(x, 0.054, -0.085, x + 0.003, 0.098, -0.06, BLACK, 0.001);
  k.metal.block(-0.0195, 0.0965, -0.085, 0.0195, 0.1, -0.06, BLACK, 0.001);
  k.glow.block(-0.0009, 0.0761, -0.0722, 0.0009, 0.0779, -0.072, 0xff2a1a, 0.0001, 5);
  k.glow.box(-0.0267, -0.02, 0.03, -0.026, -0.012, 0.07, 0x54f0ff, 1.2);
  const mag = new Kit();
  mag.dull.block(-0.0135, -0.11, -0.128, 0.0135, -0.045, -0.062, 0x343a41, 0.004);
  mag.dull.block(-0.0135, -0.172, -0.142, 0.0135, -0.104, -0.076, 0x343a41, 0.004);
  mag.accent.block(-0.0155, -0.182, -0.146, 0.0155, -0.168, -0.072, ORANGE, 0.004);
  const bolt = new Kit();
  bolt.metal.block(0.024, 0.004, -0.06, 0.044, 0.014, -0.045, STEEL, 0.003);
  const group = k.group(m);
  const magGroup = mag.group(m);
  const action = bolt.group(m);
  group.add(magGroup, action);
  return { group, mag: magGroup, action, travel: 0.06, muzzle: -0.74, sight: 0.077, sightZ: -0.072, leftHand: [-0.008, -0.05, -0.34], rightHand: [0.002, -0.085, 0.06], port: [0.032, 0.012, -0.1] };
}

export function shotgun(m: GunMaterials): Gun {
  const wood = 0x7a4a28;
  const k = new Kit();
  k.metal.block(-0.026, -0.045, -0.14, 0.026, 0.038, 0.1, 0x454b52, 0.009);
  k.metal.block(-0.0275, -0.004, -0.09, 0.0275, 0.022, -0.01, BLACK, 0.003);
  k.metal.bar([0, 0.02, -0.14], [0, 0.02, -0.72], 0.0155, 0.0155, 12, 0x5a6068);
  k.metal.bar([0, 0.02, -0.7], [0, 0.02, -0.735], 0.0185, 0.0185, 12, BLACK);
  k.metal.bar([0, -0.018, -0.14], [0, -0.018, -0.6], 0.0135, 0.0135, 10, 0x454b52);
  k.metal.block(-0.02, -0.034, -0.61, 0.02, 0.036, -0.58, BLACK, 0.005);
  k.metal.block(-0.005, 0.034, -0.7, 0.005, 0.039, -0.14, BLACK, 0.001);
  k.glow.bar([0, 0.044, -0.715], [0, 0.044, -0.7], 0.0035, 0.0035, 6, 0xffc24a);
  k.body.bar([0, -0.012, 0.08], [0, -0.062, 0.17], 0.027, 0.021, 8, wood);
  k.body.block(-0.018, -0.098, 0.15, 0.018, -0.018, 0.34, wood, 0.012);
  k.dull.block(-0.019, -0.104, 0.335, 0.019, -0.012, 0.355, BLACK, 0.005);
  k.metal.bar([0, -0.066, -0.03], [0, -0.066, 0.045], 0.0035, 0.0035, 5, BLACK);
  for (let i = 0; i < 4; i++) k.accent.bar([-0.033, -0.026, -0.1 + i * 0.032], [-0.033, 0.026, -0.1 + i * 0.032], 0.0095, 0.0095, 8, 0xb8372c);
  const pump = new Kit();
  pump.body.block(-0.025, -0.044, -0.46, 0.025, 0.004, -0.3, wood, 0.012);
  for (let i = 0; i < 5; i++) pump.dull.block(-0.0265, -0.04, -0.447 + i * 0.03, 0.0265, -0.002, -0.437 + i * 0.03, 0x54311a, 0.003);
  const group = k.group(m);
  const action = pump.group(m);
  group.add(action);
  return { group, mag: null, action, travel: 0.1, muzzle: -0.75, sight: 0.044, sightZ: -0.7075, leftHand: [-0.004, -0.055, -0.38], rightHand: [0.002, -0.07, 0.115], port: [0.032, 0.01, -0.05] };
}

export function sniper(m: GunMaterials): Gun {
  const green = 0x5b6747;
  const k = new Kit();
  k.body.block(-0.026, -0.055, -0.34, 0.026, 0.012, 0.1, green, 0.011);
  k.body.block(-0.023, -0.05, -0.56, 0.023, 0.006, -0.34, green, 0.011);
  k.body.block(-0.02, -0.088, 0.16, 0.02, 0.022, 0.36, green, 0.011);
  k.body.block(-0.019, -0.04, 0.08, 0.019, 0.014, 0.18, green, 0.008);
  k.accent.block(-0.0215, 0.018, 0.19, 0.0215, 0.042, 0.3, 0x2d3327, 0.007);
  k.dull.block(-0.021, -0.092, 0.355, 0.021, 0.026, 0.378, BLACK, 0.006);
  k.accent.bar([0, -0.04, 0.065], [0, -0.14, 0.1], 0.0225, 0.019, 7, 0x2d3327);
  k.metal.block(-0.021, 0.008, -0.2, 0.021, 0.036, 0.1, 0x4a5058, 0.006);
  k.metal.bar([0, 0.02, -0.2], [0, 0.02, -0.96], 0.0125, 0.0095, 12, 0x4a5058);
  k.metal.block(-0.0185, 0.006, -1.05, 0.0185, 0.034, -0.955, BLACK, 0.006);
  for (const z of [-1.03, -1.0, -0.975]) k.metal.box(-0.0192, 0.013, z - 0.005, 0.0192, 0.027, z + 0.005, STEEL);
  for (const s of [-1, 1]) k.metal.bar([s * 0.012, -0.045, -0.54], [s * 0.02, -0.062, -0.36], 0.005, 0.005, 6, BLACK);
  // Scope: two bells, a tube, turrets and coated glass.
  k.metal.bar([0, 0.078, -0.2], [0, 0.078, 0.08], 0.0155, 0.0155, 14, BLACK, false);
  k.metal.bar([0, 0.078, -0.21], [0, 0.078, -0.3], 0.0165, 0.0285, 14, BLACK, false);
  k.metal.bar([0, 0.078, -0.3], [0, 0.078, -0.335], 0.0285, 0.0285, 14, BLACK, false);
  k.metal.bar([0, 0.078, 0.08], [0, 0.078, 0.14], 0.0165, 0.0225, 14, BLACK, false);
  k.metal.bar([0, 0.088, -0.06], [0, 0.112, -0.06], 0.011, 0.011, 10, BLACK);
  k.metal.bar([0.012, 0.078, -0.06], [0.034, 0.078, -0.06], 0.0105, 0.0105, 10, BLACK);
  for (const z of [-0.14, 0.02]) k.metal.block(-0.018, 0.034, z, 0.018, 0.066, z + 0.022, GREY, 0.003);
  k.metal.bar([0, 0.078, -0.326], [0, 0.078, -0.324], 0.0275, 0.0275, 14, 0x3a6fb0, false);
  const bolt = new Kit();
  bolt.metal.bar([0.018, 0.024, 0.05], [0.052, 0.004, 0.062], 0.0045, 0.0045, 6, STEEL);
  bolt.metal.bar([0.05, 0.005, 0.061], [0.066, -0.004, 0.064], 0.0095, 0.0095, 8, BLACK);
  const mag = new Kit();
  mag.dull.block(-0.016, -0.1, -0.14, 0.016, -0.045, -0.05, BLACK, 0.005);
  const group = k.group(m);
  const action = bolt.group(m);
  const magGroup = mag.group(m);
  group.add(action, magGroup);
  return { group, mag: magGroup, action, travel: 0.075, muzzle: -1.07, sight: 0.078, sightZ: -0.06, leftHand: [-0.004, -0.072, -0.38], rightHand: [0.002, -0.095, 0.085], port: [0.03, 0.03, -0.02] };
}
