// What every held weapon looks like, as parts. Colours are the body and accent of the gun; the steel is shared.
import type { GunLook } from '../render/gunkit.ts';

const BLACK = 0x30343b;
const ORANGE = 0xd9762b;
const GOLD = 0xe0a82e;
const TEAL = 0x3aa38a;
const WOOD = 0x7a4a28;

export const RIFLE: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.2, z1: 0.1, top: 0.034, bottom: -0.042, w: 0.026, color: 0x66717d, plate: [-0.16, -0.05] },
    { part: 'handguard', z0: -0.5, z1: -0.2, top: 0.032, bottom: -0.03, w: 0.029, color: 0x7a8693, ribs: 6 },
    { part: 'strip', z0: -0.49, z1: -0.21, y0: -0.029, y1: -0.021, w: 0.0305, color: ORANGE },
    { part: 'rail', y: 0.033, z0: -0.49, z1: 0.09 },
    { part: 'barrel', z0: -0.5, z1: -0.66, y: 0.004, r: 0.0105, tip: { kind: 'hider', len: 0.065, r: 0.0165 } },
    { part: 'barrel', z0: 0.1, z1: 0.24, y: 0.002, r: 0.0135, color: 0x565d67 },
    { part: 'stock', z0: 0.17, z1: 0.3, top: 0.026, bottom: -0.062, w: 0.019, color: 0x66717d },
    { part: 'grip', top: [-0.03, 0.035], bottom: [-0.135, 0.078], guard: [-0.068, -0.035, 0.028] },
    { part: 'sight', kind: 'dot', z: -0.0722, base: 0.044, h: 0.044, w: 0.017, color: 0xff2a1a },
    { part: 'magazine', kind: 'box', z0: -0.14, z1: -0.072, top: -0.045, bottom: -0.172, hw: 0.0135, color: 0x343a41, trim: ORANGE, well: true },
    { part: 'action', kind: 'bolt', z0: -0.06, z1: -0.045, y0: 0.004, y1: 0.014, x: 0.024, travel: 0.06 },
  ],
  leftHand: [-0.008, -0.05, -0.34], rightHand: [0.002, -0.085, 0.06], port: [0.032, 0.012, -0.1],
};

export const PUMP: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.14, z1: 0.1, top: 0.038, bottom: -0.045, w: 0.026, color: 0x454b52, plate: [-0.09, -0.01] },
    { part: 'barrel', z0: -0.14, z1: -0.72, y: 0.02, r: 0.0155, color: 0x5a6068, tip: { kind: 'brake', len: 0.03, r: 0.0185 } },
    { part: 'barrel', z0: -0.14, z1: -0.6, y: -0.018, r: 0.0135, color: 0x454b52 },
    { part: 'stock', z0: 0.08, z1: 0.17, top: 0.0, bottom: -0.062, w: 0.021, color: WOOD },
    { part: 'stock', z0: 0.15, z1: 0.34, top: -0.018, bottom: -0.098, w: 0.018, color: WOOD, wood: true },
    { part: 'strip', z0: -0.1, z1: -0.04, y0: -0.03, y1: 0.0, w: 0.0275, color: 0xb8372c },
    { part: 'grip', top: [0, 0], bottom: [0, 0], guard: [-0.066, -0.03, 0.045], bar: false },
    { part: 'sight', kind: 'iron', front: -0.7075, rear: -0.1, top: 0.044, color: 0xffc24a },
    { part: 'action', kind: 'pump', z0: -0.46, z1: -0.3, y0: -0.044, y1: 0.004, x: 0.025, travel: 0.1, color: WOOD },
  ],
  leftHand: [-0.004, -0.055, -0.38], rightHand: [0.002, -0.07, 0.115], port: [0.032, 0.01, -0.05],
};

export const BOLT_SNIPER: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.34, z1: 0.1, top: 0.012, bottom: -0.055, w: 0.026, color: 0x5b6747 },
    { part: 'handguard', z0: -0.56, z1: -0.34, top: 0.006, bottom: -0.05, w: 0.023, color: 0x5b6747 },
    { part: 'barrel', z0: -0.2, z1: -0.96, y: 0.02, r: 0.0125, color: 0x4a5058, tip: { kind: 'brake', len: 0.09, r: 0.0185 } },
    { part: 'stock', z0: 0.08, z1: 0.18, top: 0.014, bottom: -0.04, w: 0.019, color: 0x5b6747 },
    { part: 'stock', z0: 0.16, z1: 0.36, top: 0.022, bottom: -0.088, w: 0.02, color: 0x5b6747 },
    { part: 'strip', z0: 0.19, z1: 0.3, y0: 0.018, y1: 0.042, w: 0.0215, color: 0x2d3327 },
    { part: 'grip', top: [-0.04, 0.065], bottom: [-0.14, 0.1] },
    { part: 'bipod', z0: -0.54, z1: -0.36, y: -0.045, spread: 0.008, drop: 0.017 },
    { part: 'sight', kind: 'scope', y: 0.078, z0: -0.2, z1: 0.08, r: 0.0155, lens: 0x3a6fb0 },
    { part: 'magazine', kind: 'box', z0: -0.14, z1: -0.05, top: -0.045, bottom: -0.1, hw: 0.016, color: BLACK },
    { part: 'action', kind: 'bolt', z0: 0.05, z1: 0.065, y0: 0.004, y1: 0.024, x: 0.022, travel: 0.075 },
  ],
  leftHand: [-0.004, -0.072, -0.38], rightHand: [0.002, -0.095, 0.085], port: [0.03, 0.03, -0.02],
};

export const PISTOL: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.2, z1: 0.06, top: 0.034, bottom: -0.002, w: 0.0165, color: 0x7d8791, plate: [0.0, 0.048] },
    { part: 'receiver', z0: -0.17, z1: 0.05, top: -0.002, bottom: -0.03, w: 0.0145, color: 0x3d444c },
    { part: 'barrel', z0: -0.2, z1: -0.235, y: 0.018, r: 0.009 },
    { part: 'grip', top: [-0.02, 0.03], bottom: [-0.115, 0.075], guard: [-0.036, -0.015, 0.02] },
    { part: 'strip', z0: 0.036, z1: 0.07, y0: -0.052, y1: -0.044, w: 0.0155, color: ORANGE },
    { part: 'sight', kind: 'iron', front: -0.18, rear: 0.03, top: 0.043, color: 0xffffff },
    { part: 'magazine', kind: 'box', z0: 0.03, z1: 0.075, top: -0.11, bottom: -0.17, hw: 0.0125, color: 0x2c3238 },
    { part: 'action', kind: 'slide', z0: 0.02, z1: 0.06, y0: 0.004, y1: 0.03, x: 0.0185, travel: 0.035, color: 0x7d8791 },
  ],
  leftHand: [-0.012, -0.095, 0.02], rightHand: [0.002, -0.09, 0.062], port: [0.02, 0.022, -0.02],
};

export const SMG: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.3, z1: 0.08, top: 0.03, bottom: -0.04, w: 0.026, color: 0x3f5f66, plate: [-0.18, -0.07] },
    { part: 'handguard', z0: -0.38, z1: -0.3, top: 0.024, bottom: -0.034, w: 0.022, color: 0x2f464b, ribs: 1 },
    { part: 'strip', z0: -0.3, z1: -0.2, y0: -0.03, y1: -0.022, w: 0.0275, color: GOLD },
    { part: 'rail', y: 0.03, z0: -0.3, z1: 0.06 },
    { part: 'barrel', z0: -0.38, z1: -0.5, y: 0.0, r: 0.0095, tip: { kind: 'brake', len: 0.04, r: 0.0135 } },
    { part: 'stock', z0: 0.08, z1: 0.26, top: -0.002, bottom: -0.012, w: 0.006, color: 0x565d67 },
    { part: 'stock', z0: 0.24, z1: 0.27, top: 0.03, bottom: -0.05, w: 0.014, color: BLACK },
    { part: 'grip', top: [-0.03, 0.03], bottom: [-0.13, 0.062], guard: [-0.062, -0.04, 0.01] },
    { part: 'sight', kind: 'dot', z: -0.1155, base: 0.036, h: 0.02, w: 0.014, color: 0xff4a2a },
    { part: 'magazine', kind: 'box', z0: -0.13, z1: -0.09, top: -0.04, bottom: -0.2, hw: 0.012, color: 0x2c3238, trim: GOLD },
    { part: 'action', kind: 'bolt', z0: -0.1, z1: -0.06, y0: 0.0, y1: 0.012, x: 0.024, travel: 0.04 },
  ],
  leftHand: [-0.006, -0.05, -0.27], rightHand: [0.002, -0.08, 0.05], port: [0.03, 0.01, -0.08],
};

export const MARKSMAN: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.22, z1: 0.1, top: 0.026, bottom: -0.05, w: 0.026, color: 0x4c5640, plate: [-0.2, -0.08] },
    { part: 'handguard', z0: -0.62, z1: -0.22, top: 0.02, bottom: -0.03, w: 0.024, color: 0x59634b, ribs: 7 },
    { part: 'strip', z0: -0.46, z1: -0.3, y0: -0.026, y1: -0.018, w: 0.0245, color: TEAL },
    { part: 'rail', y: 0.026, z0: -0.6, z1: 0.09 },
    { part: 'barrel', z0: -0.62, z1: -0.8, y: 0.004, r: 0.0105, color: 0x4a5058, tip: { kind: 'brake', len: 0.06, r: 0.0165 } },
    { part: 'stock', z0: 0.1, z1: 0.31, top: 0.022, bottom: -0.08, w: 0.019, color: 0x4c5640 },
    { part: 'grip', top: [-0.03, 0.04], bottom: [-0.13, 0.08], guard: [-0.066, -0.04, 0.02] },
    { part: 'bipod', z0: -0.7, z1: -0.55, y: -0.025, spread: 0, drop: 0.025 },
    { part: 'sight', kind: 'scope', y: 0.058, z0: -0.2, z1: 0.0, r: 0.0155, lens: TEAL },
    { part: 'magazine', kind: 'box', z0: -0.13, z1: -0.07, top: -0.045, bottom: -0.115, hw: 0.014, color: 0x2c3238 },
    { part: 'action', kind: 'bolt', z0: -0.1, z1: -0.07, y0: 0.0, y1: 0.012, x: 0.024, travel: 0.05 },
  ],
  leftHand: [-0.006, -0.05, -0.4], rightHand: [0.002, -0.085, 0.06], port: [0.03, 0.012, -0.1],
};

export const LMG: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.24, z1: 0.12, top: 0.04, bottom: -0.06, w: 0.032, color: 0x4d5560, plate: [-0.18, -0.05] },
    { part: 'handguard', z0: -0.62, z1: -0.24, top: 0.034, bottom: -0.04, w: 0.034, color: 0x7c6c4c, ribs: 7 },
    { part: 'rail', y: 0.048, z0: -0.4, z1: -0.1 },
    { part: 'barrel', z0: -0.62, z1: -0.82, y: 0.0, r: 0.0145, color: 0x4a5058, tip: { kind: 'brake', len: 0.06, r: 0.0215 } },
    { part: 'stock', z0: 0.12, z1: 0.34, top: 0.03, bottom: -0.08, w: 0.022, color: 0x4d5560 },
    { part: 'grip', top: [-0.04, 0.05], bottom: [-0.14, 0.09], guard: [-0.075, -0.04, 0.025] },
    { part: 'bipod', z0: -0.7, z1: -0.58, y: -0.03, spread: 0.018, drop: 0.11 },
    { part: 'sight', kind: 'iron', front: -0.36, rear: -0.05, top: 0.0885, color: 0xff6a3a },
    { part: 'magazine', kind: 'box', z0: -0.18, z1: -0.06, top: -0.06, bottom: -0.2, hw: 0.036, color: 0x3c4a34, trim: ORANGE },
    { part: 'action', kind: 'bolt', z0: -0.14, z1: -0.1, y0: 0.0, y1: 0.016, x: 0.032, travel: 0.06 },
  ],
  leftHand: [-0.008, -0.075, -0.4], rightHand: [0.002, -0.1, 0.09], port: [0.04, 0.02, -0.12],
};

export const KNIFE: GunLook = {
  parts: [{ part: 'blade', hilt: 0x3b3029, steel: 0xc3cbd4, len: 0.43 }],
  leftHand: [-0.12, -0.2, 0.3], rightHand: [0.0, -0.01, 0.07], port: [0.03, 0.0, 0.0],
};

export const BURST_CARBINE: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.26, z1: 0.13, top: 0.03, bottom: -0.046, w: 0.026, color: 0x56626e, plate: [-0.2, -0.06] },
    { part: 'handguard', z0: -0.54, z1: -0.26, top: 0.024, bottom: -0.034, w: 0.022, color: 0x66737f, ribs: 3, bands: [-0.34, -0.41, -0.48], bandColor: 0x2fb5a3 },
    { part: 'rail', y: 0.03, z0: -0.5, z1: 0.08 },
    { part: 'barrel', z0: -0.54, z1: -0.64, y: 0.0, r: 0.0095, tip: { kind: 'hider', len: 0.06, r: 0.0145 } },
    { part: 'stock', z0: 0.12, z1: 0.3, top: 0.024, bottom: -0.074, w: 0.018, color: 0x56626e },
    { part: 'grip', top: [-0.03, 0.04], bottom: [-0.13, 0.075], guard: [-0.062, -0.04, 0.012] },
    { part: 'sight', kind: 'dot', z: -0.1055, base: 0.038, h: 0.036, w: 0.0125, color: 0xffb02e },
    { part: 'magazine', kind: 'box', z0: -0.09, z1: -0.044, top: -0.04, bottom: -0.17, hw: 0.0125, color: 0x343a41, trim: 0x2fb5a3 },
    { part: 'action', kind: 'bolt', z0: -0.12, z1: -0.075, y0: 0.0, y1: 0.012, x: 0.024, travel: 0.04 },
  ],
  leftHand: [-0.006, -0.05, -0.34], rightHand: [0.002, -0.085, 0.05], port: [0.03, 0.01, -0.1],
};

export const HAND_CANNON: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.1, z1: 0.07, top: 0.04, bottom: -0.02, w: 0.0185, color: 0x7d8791 },
    { part: 'receiver', z0: -0.46, z1: -0.1, top: 0.036, bottom: 0.01, w: 0.0155, color: 0x6f7983 },
    { part: 'barrel', z0: -0.1, z1: -0.47, y: 0.022, r: 0.0125, color: 0x6f7983, tip: { kind: 'brake', len: 0.02, r: 0.0165 } },
    { part: 'barrel', z0: -0.1, z1: -0.4, y: -0.006, r: 0.011, color: 0x565d67 },
    { part: 'cylinder', y: 0.012, z0: -0.095, z1: -0.012, r: 0.034 },
    { part: 'grip', top: [-0.02, 0.05], bottom: [-0.13, 0.11], guard: [-0.044, -0.01, 0.03], color: 0x6b3f22 },
    { part: 'sight', kind: 'iron', front: -0.455, rear: 0.03, top: 0.0515, color: 0xff5a3a },
    { part: 'magazine', kind: 'rounds', z0: -0.095, z1: -0.095, top: 0.012, bottom: 0.012, hw: 0, color: 0, r: 0.027, trim: 0xd2a13a },
  ],
  leftHand: [-0.01, -0.1, 0.05], rightHand: [0.002, -0.095, 0.1], port: [0.02, 0.012, -0.05],
};

export const CROSSBOW: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.4, z1: 0.12, top: 0.016, bottom: -0.05, w: 0.022, color: 0x7b6a52 },
    { part: 'stock', z0: 0.1, z1: 0.34, top: 0.016, bottom: -0.07, w: 0.018, color: 0x7b6a52 },
    { part: 'rail', y: 0.014, z0: -0.42, z1: 0.04 },
    { part: 'strip', z0: -0.3, z1: -0.1, y0: -0.044, y1: -0.036, w: 0.0225, color: 0x7aa35a },
    { part: 'barrel', z0: -0.36, z1: -0.58, y: 0.03, r: 0.004 },
    { part: 'limbs', z: -0.5, y: 0.012, span: 0.2, sweep: 0.08 },
    { part: 'grip', top: [-0.03, 0.04], bottom: [-0.13, 0.07], guard: [-0.062, -0.04, 0.015] },
    { part: 'sight', kind: 'scope', y: 0.058, z0: -0.3, z1: -0.06, r: 0.0145, lens: TEAL },
    { part: 'action', kind: 'string', z0: -0.375, z1: -0.355, y0: 0.008, y1: 0.03, x: 0, travel: 0.1 },
  ],
  leftHand: [-0.004, -0.06, -0.3], rightHand: [0.002, -0.085, 0.09], port: [0.03, 0.01, -0.05],
};

export const CHAINGUN: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.2, z1: 0.14, top: 0.042, bottom: -0.06, w: 0.034, color: 0x4d555e, plate: [-0.16, -0.04] },
    { part: 'handguard', z0: -0.34, z1: -0.2, top: 0.034, bottom: -0.04, w: 0.026, color: 0x8a5a3a },
    { part: 'barrel', z0: -0.34, z1: -0.4, y: 0.0, r: 0.034, color: 0x565d67 },
    { part: 'cluster', z0: -0.4, z1: -0.76, r: 0.0095, offset: 0.02, rings: [-0.43, -0.58, -0.72] },
    { part: 'stock', z0: 0.12, z1: 0.34, top: 0.03, bottom: -0.08, w: 0.02, color: 0x4d555e },
    { part: 'strip', z0: 0.0, z1: 0.1, y0: -0.012, y1: 0.0, w: 0.0345, color: GOLD },
    { part: 'grip', top: [-0.04, 0.05], bottom: [-0.14, 0.09], guard: [-0.075, -0.04, 0.025] },
    { part: 'sight', kind: 'ring', z: -0.1, base: 0.036, yc: 0.085, r: 0.034, color: 0xff4a2a },
    { part: 'magazine', kind: 'drum', z0: -0.06, z1: -0.06, top: -0.03, bottom: -0.03, hw: 0.026, color: 0x3c4a34, trim: GOLD, x: -0.062, r: 0.068 },
  ],
  leftHand: [-0.008, -0.075, -0.3], rightHand: [0.002, -0.1, 0.09], port: [0.04, 0.02, -0.1],
};

export const AUTO_SHOTGUN: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.2, z1: 0.12, top: 0.034, bottom: -0.05, w: 0.031, color: 0x3b3432, plate: [-0.15, -0.04] },
    { part: 'handguard', z0: -0.5, z1: -0.2, top: 0.034, bottom: -0.04, w: 0.03, color: 0xa8492c, vents: 6 },
    { part: 'rail', y: 0.034, z0: -0.46, z1: 0.08 },
    { part: 'barrel', z0: -0.5, z1: -0.6, y: 0.004, r: 0.021, tip: { kind: 'brake', len: 0.045, r: 0.028 } },
    { part: 'stock', z0: 0.11, z1: 0.29, top: 0.026, bottom: -0.07, w: 0.021, color: 0x3b3432 },
    { part: 'grip', top: [-0.035, 0.04], bottom: [-0.135, 0.078], guard: [-0.07, -0.035, 0.02] },
    { part: 'sight', kind: 'iron', front: -0.43, rear: 0.03, top: 0.0615, color: 0xffb02e },
    { part: 'magazine', kind: 'drum', z0: -0.11, z1: -0.11, top: -0.1, bottom: -0.1, hw: 0.032, color: 0x4a4340, trim: 0xa8492c, r: 0.062 },
    { part: 'action', kind: 'bolt', z0: -0.12, z1: -0.07, y0: 0.004, y1: 0.017, x: 0.03, travel: 0.05 },
  ],
  leftHand: [-0.006, -0.055, -0.36], rightHand: [0.002, -0.09, 0.055], port: [0.034, 0.012, -0.1],
};

export const HEAVY_RIFLE: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.22, z1: 0.13, top: 0.032, bottom: -0.048, w: 0.025, color: 0x2d3a58, plate: [-0.2, -0.08] },
    { part: 'handguard', z0: -0.44, z1: -0.22, top: 0.0, bottom: -0.042, w: 0.023, color: 0xc9d6e6 },
    { part: 'barrel', z0: -0.22, z1: -0.86, y: 0.004, r: 0.011 },
    { part: 'strip', z0: -0.83, z1: -0.24, y0: 0.02, y1: 0.026, w: 0.004, color: 0x7fd0ff },
    { part: 'rail', y: 0.032, z0: -0.2, z1: 0.09 },
    { part: 'stock', z0: 0.12, z1: 0.33, top: 0.022, bottom: -0.076, w: 0.019, color: 0x2d3a58 },
    { part: 'strip', z0: 0.15, z1: 0.3, y0: -0.012, y1: -0.002, w: 0.0205, color: 0x7fd0ff },
    { part: 'grip', top: [-0.03, 0.045], bottom: [-0.135, 0.08], guard: [-0.066, -0.035, 0.018] },
    { part: 'sight', kind: 'scope', y: 0.07, z0: -0.16, z1: 0.03, r: 0.0155, lens: 0x5aa9e6 },
    { part: 'magazine', kind: 'cell', z0: -0.12, z1: -0.055, top: -0.045, bottom: -0.125, hw: 0.017, color: 0x343a48, glow: 0x7fd0ff },
  ],
  leftHand: [-0.006, -0.058, -0.33], rightHand: [0.002, -0.09, 0.06], port: [0.028, 0.01, -0.1],
};

export const ENERGY_RIFLE: GunLook = {
  parts: [
    { part: 'receiver', z0: -0.24, z1: 0.12, top: 0.034, bottom: -0.046, w: 0.027, color: 0xe9dfc6, plate: [-0.2, -0.08] },
    { part: 'strip', z0: -0.2, z1: 0.08, y0: -0.016, y1: -0.006, w: 0.0285, color: 0xb98a35 },
    { part: 'strip', z0: -0.56, z1: -0.24, y0: -0.0125, y1: 0.0125, w: 0.0125, color: 0xffd257, glow: true },
    { part: 'barrel', z0: -0.24, z1: -0.58, y: 0.0, r: 0.014, color: 0xb98a35, tip: { kind: 'hider', len: 0.04, r: 0.026 } },
    { part: 'rail', y: 0.034, z0: -0.2, z1: 0.08 },
    { part: 'stock', z0: 0.11, z1: 0.28, top: 0.022, bottom: -0.064, w: 0.018, color: 0xe9dfc6 },
    { part: 'grip', top: [-0.032, 0.04], bottom: [-0.132, 0.076], guard: [-0.066, -0.04, 0.016] },
    { part: 'sight', kind: 'dot', z: -0.0875, base: 0.044, h: 0.04, w: 0.0165, color: 0xff5a2a },
    { part: 'magazine', kind: 'cell', z0: -0.1, z1: -0.05, top: -0.044, bottom: -0.165, hw: 0.0145, color: 0x4a4234, glow: 0xffd257 },
    { part: 'action', kind: 'bolt', z0: -0.11, z1: -0.065, y0: 0.004, y1: 0.016, x: 0.025, travel: 0.035, color: 0xb98a35 },
  ],
  leftHand: [-0.006, -0.05, -0.3], rightHand: [0.002, -0.086, 0.052], port: [0.03, 0.01, -0.09],
};
