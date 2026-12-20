import { Group } from 'three';
import { Kit, rail, type Gun, type GunMaterials } from './guns.ts';

const BLACK = 0x30343b;
const GREY = 0x565d67;
const STEEL = 0x8b939d;

// A short burst rifle with a carry handle and three bands round the shroud.
export function triad(m: GunMaterials): Gun {
  const slate = 0x56626e;
  const teal = 0x2fb5a3;
  const k = new Kit();
  k.body.block(-0.026, -0.046, -0.26, 0.026, 0.03, 0.13, slate, 0.009);
  k.metal.block(-0.0275, -0.002, -0.2, 0.0275, 0.02, -0.06, BLACK, 0.003);
  k.body.block(-0.022, -0.034, -0.54, 0.022, 0.024, -0.26, 0x66737f, 0.01);
  for (const z of [-0.34, -0.41, -0.48]) k.accent.block(-0.0235, -0.036, z, 0.0235, 0.026, z + 0.014, teal, 0.003);
  for (let i = 0; i < 3; i++) k.dull.block(-0.0235, -0.01, -0.52 + i * 0.05, 0.0235, 0.004, -0.5 + i * 0.05, BLACK, 0.003);
  k.metal.bar([0, 0.0, -0.54], [0, 0.0, -0.64], 0.0095, 0.0095, 8, STEEL);
  k.metal.bar([0, 0.0, -0.63], [0, 0.0, -0.7], 0.0145, 0.0145, 8, BLACK);
  rail(k.metal, 0.03, -0.5, 0.08);
  k.metal.block(-0.012, 0.038, -0.16, 0.012, 0.046, -0.04, BLACK, 0.002);
  for (const x of [-0.0125, 0.0095]) k.metal.block(x, 0.044, -0.15, x + 0.003, 0.082, -0.05, BLACK, 0.001);
  k.metal.block(-0.0125, 0.08, -0.15, 0.0125, 0.086, -0.05, BLACK, 0.001);
  k.glow.box(-0.0009, 0.0615, -0.1055, 0.0009, 0.0635, -0.1035, 0xffb02e, 1.3);
  k.dull.bar([0, -0.03, 0.04], [0, -0.13, 0.075], 0.021, 0.018, 7, BLACK);
  k.metal.bar([0, -0.062, -0.04], [0, -0.062, 0.012], 0.0035, 0.0035, 5, BLACK);
  k.body.block(-0.018, -0.074, 0.12, 0.018, 0.024, 0.3, slate, 0.011);
  k.dull.block(-0.02, -0.082, 0.292, 0.02, 0.028, 0.314, BLACK, 0.006);
  const mag = new Kit();
  mag.dull.block(-0.0125, -0.17, -0.09, 0.0125, -0.04, -0.044, 0x343a41, 0.004);
  mag.accent.block(-0.0145, -0.18, -0.094, 0.0145, -0.166, -0.04, teal, 0.003);
  const bolt = new Kit();
  bolt.metal.block(0.024, 0.0, -0.12, 0.04, 0.012, -0.075, STEEL, 0.003);
  const group = k.group(m);
  const magGroup = mag.group(m);
  const action = bolt.group(m);
  group.add(magGroup, action);
  return { group, mag: magGroup, action, travel: 0.04, muzzle: -0.71, sight: 0.0625, sightZ: -0.105, leftHand: [-0.006, -0.05, -0.34], rightHand: [0.002, -0.085, 0.05], port: [0.03, 0.01, -0.1] };
}

// A heavy revolver: a long barrel, a fat cylinder, a hammer and a wooden grip.
export function anvil(m: GunMaterials): Gun {
  const walnut = 0x6b3f22;
  const brass = 0xd2a13a;
  const k = new Kit();
  k.metal.block(-0.0185, -0.02, -0.1, 0.0185, 0.04, 0.07, 0x7d8791, 0.006);
  k.metal.block(-0.0155, 0.01, -0.46, 0.0155, 0.036, -0.1, 0x6f7983, 0.004);
  k.metal.bar([0, 0.022, -0.1], [0, 0.022, -0.47], 0.0145, 0.0125, 10, 0x6f7983);
  k.metal.bar([0, -0.006, -0.1], [0, -0.006, -0.4], 0.011, 0.011, 8, GREY);
  k.metal.bar([0, 0.022, -0.46], [0, 0.022, -0.485], 0.0165, 0.0165, 10, BLACK);
  k.metal.block(-0.003, 0.04, -0.46, 0.003, 0.05, -0.45, BLACK, 0.001);
  k.metal.block(-0.0045, 0.04, 0.03, 0.0045, 0.047, 0.05, BLACK, 0.001);
  k.glow.box(-0.0009, 0.0505, -0.4575, 0.0009, 0.0525, -0.4525, 0xff5a3a, 1.4);
  k.metal.bar([0, 0.04, 0.02], [0, 0.047, 0.08], 0.005, 0.006, 6, BLACK);
  k.metal.bar([0, -0.044, -0.01], [0, -0.044, 0.03], 0.0035, 0.0035, 5, BLACK);
  k.body.bar([0, -0.02, 0.05], [0, -0.13, 0.11], 0.028, 0.026, 8, walnut);
  k.accent.bar([0, -0.126, 0.108], [0, -0.14, 0.114], 0.029, 0.028, 8, brass);
  const rounds = new Kit();
  rounds.accent.bar([0, 0.012, -0.095], [0, 0.012, -0.108], 0.027, 0.027, 8, brass);
  k.metal.bar([0, 0.012, -0.095], [0, 0.012, -0.012], 0.034, 0.034, 8, 0x4f565e);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.dull.bar([Math.cos(a) * 0.03, 0.012 + Math.sin(a) * 0.03, -0.088], [Math.cos(a) * 0.03, 0.012 + Math.sin(a) * 0.03, -0.02], 0.0055, 0.0055, 5, BLACK);
  }
  const group = k.group(m);
  const magGroup = rounds.group(m);
  group.add(magGroup);
  return { group, mag: magGroup, action: null, travel: 0, muzzle: -0.49, sight: 0.0525, sightZ: -0.4, leftHand: [-0.01, -0.1, 0.05], rightHand: [0.002, -0.095, 0.1], port: [0.02, 0.012, -0.05] };
}

// A crossbow with a pull-back string, a bolt on the rail and a short scope.
export function hush(m: GunMaterials): Gun {
  const ash = 0x7b6a52;
  const fern = 0x7aa35a;
  const k = new Kit();
  k.body.block(-0.022, -0.05, -0.4, 0.022, 0.016, 0.12, ash, 0.01);
  k.body.block(-0.018, -0.07, 0.1, 0.018, 0.016, 0.34, ash, 0.012);
  k.dull.block(-0.02, -0.078, 0.33, 0.02, 0.022, 0.352, BLACK, 0.006);
  k.metal.block(-0.012, 0.014, -0.42, 0.012, 0.024, 0.04, GREY, 0.002);
  k.metal.block(-0.0035, 0.024, -0.42, 0.0035, 0.03, 0.02, BLACK, 0.001);
  k.dull.bar([0, -0.03, 0.04], [0, -0.13, 0.07], 0.021, 0.018, 7, BLACK);
  k.metal.bar([0, -0.062, -0.04], [0, -0.062, 0.015], 0.0035, 0.0035, 5, BLACK);
  k.metal.bar([-0.2, 0.012, -0.5], [0.2, 0.012, -0.5], 0.01, 0.01, 8, 0x4a5058);
  k.body.bar([-0.2, 0.012, -0.5], [-0.27, 0.012, -0.42], 0.009, 0.006, 8, ash);
  k.body.bar([0.2, 0.012, -0.5], [0.27, 0.012, -0.42], 0.009, 0.006, 8, ash);
  k.metal.block(-0.03, -0.012, -0.52, 0.03, 0.034, -0.46, BLACK, 0.004);
  k.metal.bar([-0.27, 0.012, -0.42], [0, 0.02, -0.36], 0.0016, 0.0016, 4, 0xd9d4c4, false);
  k.metal.bar([0.27, 0.012, -0.42], [0, 0.02, -0.36], 0.0016, 0.0016, 4, 0xd9d4c4, false);
  k.metal.bar([0, 0.03, -0.56], [0, 0.03, -0.36], 0.004, 0.004, 6, STEEL);
  k.accent.bar([0, 0.03, -0.38], [0, 0.03, -0.36], 0.0075, 0.0075, 6, fern);
  k.metal.bar([0, 0.058, -0.3], [0, 0.058, -0.06], 0.0145, 0.0145, 12, BLACK, false);
  k.metal.bar([0, 0.058, -0.3], [0, 0.058, -0.33], 0.0225, 0.0225, 12, BLACK, false);
  k.metal.bar([0, 0.058, -0.328], [0, 0.058, -0.326], 0.021, 0.021, 12, 0x3aa38a, false);
  for (const z of [-0.24, -0.1]) k.metal.block(-0.012, 0.024, z, 0.012, 0.05, z + 0.02, GREY, 0.003);
  const string = new Kit();
  string.metal.block(-0.006, 0.008, -0.375, 0.006, 0.03, -0.355, 0xd9d4c4, 0.002);
  const group = k.group(m);
  const action = string.group(m);
  group.add(action);
  return { group, mag: null, action, travel: 0.1, muzzle: -0.58, sight: 0.058, sightZ: -0.18, leftHand: [-0.004, -0.06, -0.3], rightHand: [0.002, -0.085, 0.09], port: [0.03, 0.01, -0.05] };
}

// A four barrel gun on a spindle that turns faster the longer it fires, with a drum on the side.
const HOOP = 18;
const HOOP_R = 0.034;

export function spindle(m: GunMaterials): Gun {
  const rust = 0x8a5a3a;
  const amber = 0xe0a82e;
  const k = new Kit();
  k.body.block(-0.034, -0.06, -0.2, 0.034, 0.042, 0.14, 0x4d555e, 0.011);
  k.metal.block(-0.036, 0.0, -0.16, 0.036, 0.026, -0.04, BLACK, 0.003);
  k.body.block(-0.026, -0.04, -0.34, 0.026, 0.034, -0.2, rust, 0.01);
  k.body.block(-0.02, -0.08, 0.12, 0.02, 0.03, 0.34, 0x4d555e, 0.012);
  k.dull.block(-0.022, -0.09, 0.33, 0.022, 0.034, 0.356, BLACK, 0.007);
  k.dull.bar([0, -0.04, 0.05], [0, -0.14, 0.09], 0.025, 0.021, 7, BLACK);
  k.metal.bar([0, -0.075, -0.04], [0, -0.075, 0.025], 0.004, 0.004, 5, BLACK);
  // A ring sight on a low mount: a thin hoop well clear of the middle, with a dot hung in it.
  k.metal.block(-0.012, 0.036, -0.125, 0.012, 0.05, -0.075, BLACK, 0.003);
  for (let i = 0; i < HOOP; i++) {
    const [a, b] = [i, i + 1].map((n) => (n / HOOP) * Math.PI * 2 - Math.PI / 2);
    k.metal.bar([Math.cos(a) * HOOP_R, 0.085 + Math.sin(a) * HOOP_R, -0.1], [Math.cos(b) * HOOP_R, 0.085 + Math.sin(b) * HOOP_R, -0.1], 0.0022, 0.0022, 5, BLACK);
  }
  k.accent.block(-0.0345, -0.012, 0.0, 0.0345, 0.0, 0.1, amber, 0.003);
  k.metal.bar([0, 0.0, -0.34], [0, 0.0, -0.4], 0.034, 0.034, 10, GREY);
  k.glow.box(-0.0008, 0.0842, -0.1005, 0.0008, 0.0858, -0.0995, 0xff4a2a, 1.3);
  const drum = new Kit();
  drum.dull.bar([-0.036, -0.03, -0.06], [-0.088, -0.03, -0.06], 0.068, 0.068, 12, 0x3c4a34);
  drum.accent.bar([-0.088, -0.03, -0.06], [-0.094, -0.03, -0.06], 0.05, 0.05, 12, amber);
  const spin = new Kit();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const x = Math.cos(a) * 0.02;
    const y = Math.sin(a) * 0.02;
    spin.metal.bar([x, y, -0.4], [x, y, -0.76], 0.0095, 0.0095, 8, 0x4a5058);
    spin.metal.bar([x, y, -0.74], [x, y, -0.78], 0.0135, 0.0135, 8, BLACK);
  }
  for (const z of [-0.43, -0.58, -0.72]) spin.metal.bar([0, 0, z], [0, 0, z + 0.025], 0.037, 0.037, 12, GREY);
  const group = k.group(m);
  const magGroup = drum.group(m);
  const spinner = new Group();
  spinner.add(spin.group(m));
  group.add(magGroup, spinner);
  return { group, mag: magGroup, action: null, travel: 0, muzzle: -0.8, sight: 0.085, sightZ: -0.1, leftHand: [-0.008, -0.075, -0.3], rightHand: [0.002, -0.1, 0.09], port: [0.04, 0.02, -0.1], spin: spinner };
}
