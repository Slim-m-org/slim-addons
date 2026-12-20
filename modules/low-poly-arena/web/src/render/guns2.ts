import { Kit, rail, rifle, shotgun, sniper, type Gun, type GunMaterials } from './guns.ts';
import { anvil, hush, spindle, triad } from './guns3.ts';
import { cinder, comet, sunlance } from './guns4.ts';

const BLACK = 0x30343b;
const GREY = 0x565d67;
const STEEL = 0x8b939d;

export function pistol(m: GunMaterials): Gun {
  const k = new Kit();
  k.metal.block(-0.0165, -0.002, -0.2, 0.0165, 0.034, 0.06, 0x7d8791, 0.006);
  for (let i = 0; i < 4; i++) k.metal.box(-0.018, 0.004, 0.0 + i * 0.012, 0.018, 0.03, 0.006 + i * 0.012, BLACK);
  k.body.block(-0.0145, -0.03, -0.17, 0.0145, -0.002, 0.05, 0x3d444c, 0.005);
  k.dull.bar([0, -0.02, 0.03], [0, -0.115, 0.075], 0.0185, 0.017, 7, BLACK);
  k.metal.bar([0, 0.018, -0.2], [0, 0.018, -0.235], 0.009, 0.009, 8, STEEL);
  k.metal.block(-0.0035, 0.034, -0.19, 0.0035, 0.043, -0.17, BLACK, 0.001);
  k.metal.block(-0.0035, 0.034, 0.03, 0.0035, 0.043, 0.055, BLACK, 0.001);
  k.glow.box(-0.0009, 0.04, 0.034, 0.0009, 0.0425, 0.037, 0xffffff, 1.4);
  k.metal.bar([0, -0.036, -0.015], [0, -0.036, 0.02], 0.0035, 0.0035, 5, BLACK);
  k.accent.block(-0.0155, -0.052, 0.036, 0.0155, -0.044, 0.07, 0xd9762b, 0.003);
  const mag = new Kit();
  mag.dull.block(-0.0125, -0.17, 0.03, 0.0125, -0.11, 0.075, 0x2c3238, 0.004);
  const slide = new Kit();
  slide.metal.block(-0.0185, 0.004, 0.02, 0.0185, 0.03, 0.06, 0x7d8791, 0.005);
  const group = k.group(m);
  const magGroup = mag.group(m);
  const action = slide.group(m);
  group.add(magGroup, action);
  return { group, mag: magGroup, action, travel: 0.035, muzzle: -0.245, sight: 0.0445, sightZ: -0.18, leftHand: [-0.012, -0.095, 0.02], rightHand: [0.002, -0.09, 0.062], port: [0.02, 0.022, -0.02] };
}

export function smg(m: GunMaterials): Gun {
  const k = new Kit();
  const teal = 0x3f5f66;
  k.body.block(-0.026, -0.04, -0.3, 0.026, 0.03, 0.08, teal, 0.008);
  k.metal.block(-0.0275, 0.0, -0.18, 0.0275, 0.018, -0.07, BLACK, 0.003);
  k.body.block(-0.022, -0.034, -0.38, 0.022, 0.024, -0.3, 0x2f464b, 0.01);
  for (let i = 0; i < 4; i++) k.metal.block(-0.0235, -0.012, -0.37 + i * 0.018, 0.0235, 0.006, -0.358 + i * 0.018, BLACK, 0.003);
  k.metal.bar([0, 0.0, -0.38], [0, 0.0, -0.5], 0.0095, 0.0095, 8, STEEL);
  k.metal.bar([0, 0.0, -0.49], [0, 0.0, -0.53], 0.0135, 0.0135, 8, BLACK);
  rail(k.metal, 0.03, -0.3, 0.06);
  k.metal.block(-0.014, 0.04, -0.14, 0.014, 0.046, -0.09, BLACK, 0.002);
  for (const x of [-0.0145, 0.0115]) k.metal.block(x, 0.044, -0.14, x + 0.003, 0.066, -0.09, BLACK, 0.001);
  k.metal.block(-0.0145, 0.063, -0.14, 0.0145, 0.067, -0.09, BLACK, 0.001);
  k.glow.box(-0.0009, 0.0522, -0.1165, 0.0009, 0.0538, -0.1145, 0xff4a2a, 1.3);
  k.dull.bar([0, -0.03, 0.03], [0, -0.13, 0.062], 0.021, 0.018, 7, BLACK);
  k.metal.bar([0, -0.062, -0.04], [0, -0.062, 0.01], 0.0035, 0.0035, 5, BLACK);
  k.metal.bar([0, 0.0, 0.08], [0, 0.0, 0.26], 0.006, 0.006, 5, GREY);
  k.dull.block(-0.014, -0.05, 0.24, 0.014, 0.03, 0.27, BLACK, 0.004);
  k.accent.block(-0.0275, -0.03, -0.3, 0.0275, -0.022, -0.2, 0xe0a82e, 0.003);
  const mag = new Kit();
  mag.dull.block(-0.012, -0.2, -0.13, 0.012, -0.04, -0.09, 0x2c3238, 0.004);
  mag.accent.block(-0.0135, -0.208, -0.134, 0.0135, -0.19, -0.086, 0xe0a82e, 0.003);
  const bolt = new Kit();
  bolt.metal.block(0.024, 0.0, -0.1, 0.034, 0.012, -0.06, STEEL, 0.002);
  const group = k.group(m);
  const magGroup = mag.group(m);
  const action = bolt.group(m);
  group.add(magGroup, action);
  return { group, mag: magGroup, action, travel: 0.04, muzzle: -0.55, sight: 0.053, sightZ: -0.1155, leftHand: [-0.006, -0.05, -0.27], rightHand: [0.002, -0.08, 0.05], port: [0.03, 0.01, -0.08] };
}

export function marksman(m: GunMaterials): Gun {
  const k = new Kit();
  const olive = 0x4c5640;
  k.body.block(-0.026, -0.05, -0.22, 0.026, 0.026, 0.1, olive, 0.009);
  k.body.block(-0.024, -0.03, -0.62, 0.024, 0.02, -0.22, 0x59634b, 0.01);
  for (let i = 0; i < 6; i++) k.dull.block(-0.0255, -0.008, -0.6 + i * 0.05, 0.0255, 0.008, -0.575 + i * 0.05, BLACK, 0.003);
  k.metal.bar([0, 0.004, -0.62], [0, 0.004, -0.8], 0.0105, 0.0095, 10, 0x4a5058);
  k.metal.block(-0.0165, -0.008, -0.86, 0.0165, 0.018, -0.79, BLACK, 0.004);
  k.metal.block(-0.0275, 0.004, -0.2, 0.0275, 0.024, -0.08, BLACK, 0.003);
  rail(k.metal, 0.026, -0.6, 0.09);
  k.body.block(-0.019, -0.08, 0.1, 0.019, 0.022, 0.31, olive, 0.011);
  k.dull.block(-0.021, -0.088, 0.3, 0.021, 0.026, 0.322, BLACK, 0.006);
  k.dull.bar([0, -0.03, 0.04], [0, -0.13, 0.08], 0.0225, 0.019, 7, BLACK);
  k.metal.bar([0, -0.066, -0.04], [0, -0.066, 0.02], 0.0035, 0.0035, 5, BLACK);
  // A short optic and a bipod folded under the barrel.
  k.metal.bar([0, 0.058, -0.2], [0, 0.058, -0.02], 0.0155, 0.0155, 12, BLACK, false);
  k.metal.bar([0, 0.058, -0.205], [0, 0.058, -0.25], 0.0165, 0.0235, 12, BLACK, false);
  k.metal.bar([0, 0.058, -0.02], [0, 0.058, 0.03], 0.0165, 0.0215, 12, BLACK, false);
  k.metal.block(-0.012, 0.03, -0.17, 0.012, 0.045, -0.06, GREY, 0.003);
  k.metal.bar([0, 0.058, -0.248], [0, 0.058, -0.246], 0.0225, 0.0225, 12, 0x3aa38a, false);
  k.glow.box(-0.0009, 0.0571, -0.1205, 0.0009, 0.0589, -0.1195, 0x7fffd8, 1.6);
  k.accent.block(-0.0245, -0.026, -0.46, 0.0245, -0.018, -0.3, 0x3aa38a, 0.003);
  k.metal.bar([-0.014, -0.025, -0.7], [-0.014, -0.05, -0.55], 0.004, 0.004, 5, BLACK);
  k.metal.bar([0.014, -0.025, -0.7], [0.014, -0.05, -0.55], 0.004, 0.004, 5, BLACK);
  const mag = new Kit();
  mag.dull.block(-0.014, -0.115, -0.13, 0.014, -0.045, -0.07, 0x2c3238, 0.004);
  const bolt = new Kit();
  bolt.metal.block(0.024, 0.0, -0.1, 0.044, 0.012, -0.07, STEEL, 0.003);
  const group = k.group(m);
  const magGroup = mag.group(m);
  const action = bolt.group(m);
  group.add(magGroup, action);
  return { group, mag: magGroup, action, travel: 0.05, muzzle: -0.88, sight: 0.058, sightZ: -0.12, leftHand: [-0.006, -0.05, -0.4], rightHand: [0.002, -0.085, 0.06], port: [0.03, 0.012, -0.1] };
}

export function lmg(m: GunMaterials): Gun {
  const k = new Kit();
  const sand = 0x7c6c4c;
  k.body.block(-0.032, -0.06, -0.24, 0.032, 0.04, 0.12, 0x4d5560, 0.01);
  k.metal.block(-0.034, 0.0, -0.18, 0.034, 0.024, -0.05, BLACK, 0.003);
  k.body.block(-0.034, -0.04, -0.62, 0.034, 0.034, -0.24, sand, 0.012);
  for (let i = 0; i < 7; i++) k.metal.block(-0.0355, -0.022, -0.6 + i * 0.05, 0.0355, 0.014, -0.572 + i * 0.05, BLACK, 0.004);
  k.metal.bar([0, 0.0, -0.62], [0, 0.0, -0.82], 0.0145, 0.0145, 10, 0x4a5058);
  k.metal.bar([0, 0.0, -0.82], [0, 0.0, -0.88], 0.0215, 0.0215, 10, BLACK);
  k.metal.block(-0.012, 0.04, -0.46, 0.012, 0.075, -0.44, BLACK, 0.002);
  k.metal.block(-0.022, 0.034, -0.4, 0.022, 0.048, -0.1, BLACK, 0.003);
  rail(k.metal, 0.048, -0.4, -0.1);
  k.metal.block(-0.013, 0.05, -0.04, 0.013, 0.075, 0.0, BLACK, 0.003);
  k.body.block(-0.022, -0.08, 0.12, 0.022, 0.03, 0.34, 0x4d5560, 0.012);
  k.dull.block(-0.024, -0.09, 0.33, 0.024, 0.034, 0.356, BLACK, 0.007);
  k.dull.bar([0, -0.04, 0.05], [0, -0.14, 0.09], 0.025, 0.021, 7, BLACK);
  k.metal.bar([0, -0.075, -0.04], [0, -0.075, 0.025], 0.004, 0.004, 5, BLACK);
  k.metal.bar([-0.012, -0.03, -0.7], [-0.03, -0.14, -0.58], 0.004, 0.004, 5, BLACK);
  k.metal.bar([0.012, -0.03, -0.7], [0.03, -0.14, -0.58], 0.004, 0.004, 5, BLACK);
  k.metal.bar([0, 0.034, -0.36], [0, 0.088, -0.36], 0.006, 0.006, 5, BLACK);
  const mag = new Kit();
  mag.dull.block(-0.036, -0.2, -0.18, 0.036, -0.06, -0.06, 0x3c4a34, 0.008);
  mag.accent.block(-0.038, -0.214, -0.184, 0.038, -0.195, -0.056, 0xd9762b, 0.004);
  const bolt = new Kit();
  bolt.metal.block(0.032, 0.0, -0.14, 0.05, 0.016, -0.1, STEEL, 0.003);
  const group = k.group(m);
  const magGroup = mag.group(m);
  const action = bolt.group(m);
  group.add(magGroup, action);
  return { group, mag: magGroup, action, travel: 0.06, muzzle: -0.9, sight: 0.0895, sightZ: -0.36, leftHand: [-0.008, -0.075, -0.4], rightHand: [0.002, -0.1, 0.09], port: [0.04, 0.02, -0.12] };
}

export function blade(m: GunMaterials): Gun {
  const k = new Kit();
  const hilt = 0x3b3029;
  k.body.bar([0, 0.0, 0.0], [0, 0.0, 0.13], 0.017, 0.015, 8, hilt);
  for (let i = 0; i < 4; i++) k.dull.bar([0, 0.0, 0.02 + i * 0.03], [0, 0.0, 0.03 + i * 0.03], 0.0185, 0.0185, 8, 0x1f1a16);
  k.accent.block(-0.034, -0.012, -0.03, 0.034, 0.012, 0.0, 0x9a6b2e, 0.003);
  k.accent.bar([0, 0.0, 0.13], [0, 0.0, 0.15], 0.021, 0.021, 8, 0x9a6b2e);
  k.metal.block(-0.0055, -0.022, -0.34, 0.0055, 0.024, -0.03, 0xc3cbd4, 0.002);
  k.metal.block(-0.0045, -0.014, -0.4, 0.0045, 0.02, -0.34, 0xc3cbd4, 0.003);
  k.metal.block(-0.0025, 0.002, -0.43, 0.0025, 0.018, -0.4, 0xe8eef4, 0.001);
  k.glow.box(-0.0015, 0.024, -0.33, 0.0015, 0.027, -0.05, 0x7fe6ff, 1.0);
  return { group: k.group(m), mag: null, action: null, travel: 0, muzzle: -0.42, sight: 0.05, sightZ: -0.2, leftHand: [-0.12, -0.2, 0.3], rightHand: [0.0, -0.01, 0.07], port: [0.03, 0.0, 0.0] };
}

// By weapon number; the sentry, strike and thrust (8 to 10) are never held, so they stand in with the blade.
export const GUN_MAKERS = [rifle, shotgun, sniper, pistol, smg, marksman, lmg, blade, blade, blade, blade, triad, anvil, hush, spindle, cinder, comet, sunlance];
