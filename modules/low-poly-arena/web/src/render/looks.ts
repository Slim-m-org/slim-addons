// Light and air of each map. Colours are linear light, not sRGB; brightness above 1 is normal and tone mapped later.
export type Rgb = [number, number, number];

export interface Look {
  // Direction towards the sun.
  sunAt: Rgb;
  sun: Rgb;
  zenith: Rgb;
  horizon: Rgb;
  // The sky and the haze around a low sun.
  glow: Rgb;
  // What sunlight bouncing off the ground sends back up.
  bounce: Rgb;
  // How much of the sky is cloud, 0 to 1.
  cover: number;
  // Haze per metre, and how fast it thins with height.
  haze: number;
  hazeFall: number;
  exposure: number;
  // Radius where the surrounding hills begin, their ground level and their colour.
  hillsFrom: number;
  hillsLevel: number;
  hillsTall: number;
  shafts: number;
  // Hills painted as snow and dark spruce instead of meadow.
  snow?: boolean;
  // How the map's own surfaces are finished; anything left out takes the default.
  finish?: Finish;
}

// Strengths of the painted finish, 0 to 1 unless noted. A dark map asks for less of the darkening ones so that it stays readable.
export interface Finish {
  // Contact darkening where walls meet the floor and neighbours stand close.
  ao?: number;
  // Dirt on the lowest metre of every upright face.
  grime?: number;
  // How much brighter than its face a bevelled edge is, as a multiplier.
  wear?: number;
  // Seeded variation of colour across a map.
  tint?: number;
  // Triplanar detail in the shader, from Medium up.
  detail?: number;
  // Fine grain on flat faces: terrain maps use less.
  grain?: number;
  // A map lit by moon and lamps, which the exposure check judges by its own band.
  night?: boolean;
}

export const FINISH: Required<Finish> = { ao: 0.7, grime: 0.55, wear: 1.32, tint: 0.09, detail: 0.28, grain: 0.5, night: false };

export const finishOf = (look: Look): Required<Finish> => ({ ...FINISH, ...look.finish });

export const LOOKS: Look[] = [
  {
    sunAt: [34, 30, 24], sun: [10.4, 7.9, 5.3], zenith: [0.15, 0.34, 0.78], horizon: [0.8, 0.95, 1.1], glow: [1.7, 1.18, 0.72], bounce: [0.4, 0.36, 0.3],
    cover: 0.47, haze: 0.0011, hazeFall: 0.012, exposure: 0.56, hillsFrom: 60, hillsLevel: -0.1, hillsTall: 1, shafts: 0.3,
  },
  {
    sunAt: [52, 34, 14], sun: [10.2, 7.4, 4.5], zenith: [0.18, 0.37, 0.76], horizon: [0.82, 0.94, 1.0], glow: [1.9, 1.3, 0.75], bounce: [0.24, 0.27, 0.13],
    cover: 0.43, haze: 0.0036, hazeFall: 0.03, exposure: 0.62, hillsFrom: 168, hillsLevel: 4, hillsTall: 1.15, shafts: 0.6,
  },
  {
    // A hot, low sun over salt: orange light, dusty haze, hardly a cloud.
    sunAt: [58, 27, 30], sun: [13.2, 8.4, 3.8], zenith: [0.3, 0.38, 0.62], horizon: [1.1, 0.84, 0.58], glow: [2.6, 1.4, 0.6], bounce: [0.62, 0.42, 0.22],
    cover: 0.08, haze: 0.0052, hazeFall: 0.026, exposure: 0.6, hillsFrom: 60, hillsLevel: 0, hillsTall: 1, shafts: 0.8,
  },
  {
    sunAt: [-30, 38, 20], sun: [0.9, 1.2, 2.1], zenith: [0.006, 0.014, 0.05], horizon: [0.05, 0.085, 0.17], glow: [0.1, 0.16, 0.3], bounce: [0.5, 0.62, 0.9],
    cover: 0.7, haze: 0.012, hazeFall: 0.05, exposure: 1.05, hillsFrom: 70, hillsLevel: -0.1, hillsTall: 1, shafts: 0, snow: true, finish: { ao: 0.38, grime: 0.3, detail: 0.18, night: true },
  },
  {
    // A truly dark night over a fogbound town: the moon a smear behind the clock tower, a few lamps, and fog lighter than anything standing in it.
    sunAt: [-12, 30, -40], sun: [0.42, 0.52, 0.8], zenith: [0.004, 0.007, 0.02], horizon: [0.06, 0.075, 0.11], glow: [0.12, 0.15, 0.24], bounce: [0.2, 0.23, 0.32],
    cover: 0.85, haze: 0.03, hazeFall: 0.1, exposure: 1.0, hillsFrom: 70, hillsLevel: -0.1, hillsTall: 1.2, shafts: 0, finish: { ao: 0.38, grime: 0.3, detail: 0.18, night: true },
  },
  {
    // Late afternoon over a quarry: a warm, fairly high sun from the south-west, so both sites get light and long but not blinding shadows.
    sunAt: [-38, 34, 26], sun: [11.2, 8.3, 5.4], zenith: [0.17, 0.33, 0.72], horizon: [0.9, 0.94, 1.0], glow: [1.9, 1.25, 0.7], bounce: [0.46, 0.38, 0.28],
    cover: 0.32, haze: 0.0018, hazeFall: 0.016, exposure: 0.57, hillsFrom: 72, hillsLevel: -0.1, hillsTall: 1.1, shafts: 0.4,
  },
  {
    // A clear morning over a rail town: a cooler sun from the south-east, so the station front and both sites' open sides catch it.
    sunAt: [30, 36, 34], sun: [10.6, 8.6, 6.4], zenith: [0.16, 0.33, 0.74], horizon: [0.86, 0.94, 1.04], glow: [1.6, 1.2, 0.8], bounce: [0.42, 0.36, 0.3],
    cover: 0.38, haze: 0.0022, hazeFall: 0.018, exposure: 0.58, hillsFrom: 100, hillsLevel: -0.1, hillsTall: 1.1, shafts: 0.35,
  },
];

const unit = (v: Rgb): Rgb => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};

export const sunDir = (look: Look): Rgb => unit(look.sunAt);

// The same clear sky as the shader in sky.ts, for working out ambient light without reading the picture back.
export function skyAt(look: Look, dir: Rgb): Rgb {
  const s = sunDir(look);
  if (dir[1] < 0) {
    const k = Math.min(1, -dir[1] * 4);
    return [0, 1, 2].map((i) => look.horizon[i] * (1 - k) + look.bounce[i] * look.sun[i] * s[1] * k) as Rgb;
  }
  const y = dir[1];
  const mu = Math.max(0, dir[0] * s[0] + dir[1] * s[1] + dir[2] * s[2]);
  const up = 1 - (1 - y) ** 3.2;
  const warm = Math.exp(-y * 5) * (0.5 + 0.5 * mu) ** 5 * 0.8;
  return [0, 1, 2].map((i) => {
    const c = look.horizon[i] + (look.zenith[i] - look.horizon[i]) * up;
    return c + (look.glow[i] - c) * warm + look.glow[i] * (mu ** 8 * 0.16 + mu ** 90 * 0.55);
  }) as Rgb;
}

// Nine spherical harmonic coefficients of the sky, which is ambient light that knows which way a surface faces.
export function skyHarmonics(look: Look): Rgb[] {
  const out: Rgb[] = Array.from({ length: 9 }, () => [0, 0, 0]);
  const n = 1600;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.399963;
    const d: Rgb = [Math.cos(a) * r, y, Math.sin(a) * r];
    const raw = skyAt(look, d);
    const grey = raw[0] * 0.3 + raw[1] * 0.5 + raw[2] * 0.2;
    // Clouds and everything standing around fill shade with greyer light than a clear sky would.
    const c = raw.map((v) => (v * 0.55 + grey * 0.45) * 1.25);
    const [x, z] = [d[0], d[2]];
    const basis = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
    for (let k = 0; k < 9; k++) for (let ch = 0; ch < 3; ch++) out[k][ch] += (c[ch] * basis[k] * 4 * Math.PI) / n;
  }
  return out;
}
