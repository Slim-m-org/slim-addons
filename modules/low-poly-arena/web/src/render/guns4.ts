import { Kit, rail, type Gun, type GunMaterials } from './guns.ts';

const BLACK = 0x30343b;
const GREY = 0x565d67;
const STEEL = 0x8b939d;

// The three guns of the mystery crate. Each carries its own light, so one is told from a wall gun across a street.

// A squat drum-fed scatter gun with a vented shroud that glows like a grate.
export function cinder(m: GunMaterials): Gun {
  const coal = 0x3b3432;
  const rust = 0xa8492c;
  const k = new Kit();
  k.body.block(-0.031, -0.05, -0.2, 0.031, 0.034, 0.12, coal, 0.011);
  k.metal.block(-0.0325, 0.0, -0.15, 0.0325, 0.022, -0.04, BLACK, 0.003);
  k.body.block(-0.03, -0.04, -0.5, 0.03, 0.034, -0.2, rust, 0.013);
  for (let i = 0; i < 6; i++) k.glow.box(-0.0312, -0.012, -0.475 + i * 0.045, 0.0312, 0.008, -0.455 + i * 0.045, 0xff7a2a, 1.5);
  k.metal.bar([0, 0.004, -0.5], [0, 0.004, -0.6], 0.021, 0.021, 10, STEEL);
  k.metal.bar([0, 0.004, -0.585], [0, 0.004, -0.63], 0.028, 0.028, 10, BLACK);
  rail(k.metal, 0.034, -0.46, 0.08);
  k.metal.block(-0.0035, 0.044, -0.45, 0.0035, 0.062, -0.43, BLACK, 0.001);
  for (const x of [-0.012, 0.0085]) k.metal.block(x, 0.044, 0.03, x + 0.0035, 0.062, 0.05, BLACK, 0.001);
  k.glow.box(-0.0011, 0.06, -0.429, 0.0011, 0.063, -0.426, 0xffb02e, 1.5);
  k.dull.bar([0, -0.035, 0.04], [0, -0.135, 0.078], 0.023, 0.02, 7, BLACK);
  k.metal.bar([0, -0.07, -0.035], [0, -0.07, 0.02], 0.0038, 0.0038, 5, BLACK);
  k.body.block(-0.021, -0.07, 0.11, 0.021, 0.026, 0.29, coal, 0.012);
  k.dull.block(-0.023, -0.08, 0.282, 0.023, 0.032, 0.306, BLACK, 0.007);
  const drum = new Kit();
  drum.dull.bar([-0.032, -0.1, -0.11], [0.032, -0.1, -0.11], 0.062, 0.062, 14, 0x4a4340);
  for (const x of [-0.037, 0.032]) drum.accent.bar([x, -0.1, -0.11], [x + 0.005, -0.1, -0.11], 0.044, 0.044, 12, rust);
  const bolt = new Kit();
  bolt.metal.block(0.03, 0.004, -0.12, 0.048, 0.017, -0.07, STEEL, 0.003);
  const group = k.group(m);
  const mag = drum.group(m);
  const action = bolt.group(m);
  group.add(mag, action);
  return { group, mag, action, travel: 0.05, muzzle: -0.64, sight: 0.0615, sightZ: -0.4, leftHand: [-0.006, -0.055, -0.36], rightHand: [0.002, -0.09, 0.055], port: [0.034, 0.012, -0.1] };
}

// A long rifle whose barrel is two rails with a cold light between them.
export function comet(m: GunMaterials): Gun {
  const night = 0x2d3a58;
  const pale = 0xc9d6e6;
  const k = new Kit();
  k.body.block(-0.025, -0.048, -0.22, 0.025, 0.032, 0.13, night, 0.01);
  k.body.block(-0.023, -0.042, -0.44, 0.023, 0.0, -0.22, pale, 0.01);
  for (const y of [-0.012, 0.022]) k.metal.block(-0.0125, y, -0.84, 0.0125, y + 0.013, -0.2, STEEL, 0.003);
  k.glow.box(-0.004, 0.004, -0.83, 0.004, 0.019, -0.24, 0x7fd0ff, 1.8);
  for (const z of [-0.36, -0.52, -0.68, -0.82]) k.metal.block(-0.0175, -0.018, z - 0.016, 0.0175, 0.041, z + 0.016, BLACK, 0.004);
  rail(k.metal, 0.032, -0.2, 0.09);
  k.metal.bar([0, 0.07, -0.16], [0, 0.07, 0.03], 0.0155, 0.0155, 12, BLACK, false);
  k.metal.bar([0, 0.07, -0.16], [0, 0.07, -0.195], 0.0215, 0.0215, 12, BLACK, false);
  k.metal.bar([0, 0.07, -0.193], [0, 0.07, -0.191], 0.02, 0.02, 12, 0x5aa9e6, false);
  for (const z of [-0.12, -0.02]) k.metal.block(-0.011, 0.04, z, 0.011, 0.06, z + 0.02, GREY, 0.003);
  k.dull.bar([0, -0.03, 0.045], [0, -0.135, 0.08], 0.022, 0.019, 7, BLACK);
  k.metal.bar([0, -0.066, -0.035], [0, -0.066, 0.018], 0.0036, 0.0036, 5, BLACK);
  k.body.block(-0.019, -0.076, 0.12, 0.019, 0.022, 0.33, night, 0.012);
  k.accent.block(-0.0205, -0.012, 0.15, 0.0205, -0.002, 0.3, 0x7fd0ff, 0.003);
  k.dull.block(-0.021, -0.086, 0.322, 0.021, 0.028, 0.346, BLACK, 0.006);
  const cell = new Kit();
  cell.dull.block(-0.017, -0.125, -0.12, 0.017, -0.045, -0.055, 0x343a48, 0.005);
  cell.glow.box(-0.0178, -0.108, -0.1, 0.0178, -0.066, -0.076, 0x7fd0ff, 1.5);
  const group = k.group(m);
  const mag = cell.group(m);
  group.add(mag);
  return { group, mag, action: null, travel: 0, muzzle: -0.86, sight: 0.07, sightZ: -0.08, leftHand: [-0.006, -0.058, -0.33], rightHand: [0.002, -0.09, 0.06], port: [0.028, 0.01, -0.1] };
}

// A fast light gun: a brass body round a bright core, with a ring at the mouth.
export function sunlance(m: GunMaterials): Gun {
  const brass = 0xb98a35;
  const cream = 0xe9dfc6;
  const k = new Kit();
  k.body.block(-0.027, -0.046, -0.24, 0.027, 0.034, 0.12, cream, 0.012);
  k.accent.block(-0.0285, -0.016, -0.2, 0.0285, -0.006, 0.08, brass, 0.003);
  k.glow.box(-0.0125, -0.0125, -0.56, 0.0125, 0.0125, -0.24, 0xffd257, 1.7);
  for (const [x, y] of [[-0.021, -0.014], [0.021, -0.014], [0, 0.026]]) k.metal.bar([x, y, -0.22], [x, y, -0.6], 0.0065, 0.0065, 6, brass);
  for (const z of [-0.32, -0.42, -0.52]) k.metal.bar([0, 0.0, z], [0, 0.0, z - 0.014], 0.031, 0.031, 12, brass);
  k.metal.bar([0, 0.0, -0.585], [0, 0.0, -0.62], 0.034, 0.026, 12, BLACK);
  rail(k.metal, 0.034, -0.2, 0.08);
  for (const x of [-0.0165, 0.0135]) k.metal.block(x, 0.044, -0.1, x + 0.003, 0.086, -0.075, BLACK, 0.001);
  k.metal.block(-0.0165, 0.0845, -0.1, 0.0165, 0.088, -0.075, BLACK, 0.001);
  k.glow.box(-0.0009, 0.064, -0.0885, 0.0009, 0.066, -0.0865, 0xff5a2a, 1.4);
  k.dull.bar([0, -0.032, 0.04], [0, -0.132, 0.076], 0.0225, 0.019, 7, BLACK);
  k.metal.bar([0, -0.066, -0.04], [0, -0.066, 0.016], 0.0036, 0.0036, 5, BLACK);
  k.body.block(-0.018, -0.064, 0.11, 0.018, 0.022, 0.28, cream, 0.012);
  k.dull.block(-0.02, -0.074, 0.272, 0.02, 0.028, 0.294, BLACK, 0.006);
  const cell = new Kit();
  cell.dull.block(-0.0145, -0.165, -0.1, 0.0145, -0.044, -0.05, 0x4a4234, 0.005);
  cell.glow.box(-0.0153, -0.145, -0.082, 0.0153, -0.075, -0.068, 0xffd257, 1.5);
  const bolt = new Kit();
  bolt.metal.block(0.025, 0.004, -0.11, 0.042, 0.016, -0.065, brass, 0.003);
  const group = k.group(m);
  const mag = cell.group(m);
  const action = bolt.group(m);
  group.add(mag, action);
  return { group, mag, action, travel: 0.035, muzzle: -0.63, sight: 0.065, sightZ: -0.087, leftHand: [-0.006, -0.05, -0.3], rightHand: [0.002, -0.086, 0.052], port: [0.03, 0.01, -0.09] };
}
