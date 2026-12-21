/**
 * Pine Ridge's river: its line, its bed and its water level, read by the ground, the water, the props and the sound alike.
 * The water falls toward +x, and the bed falls with it, so the depth at x and at -x is the same: a crouched player in the river
 * has the same cover on either side of the duel. Past the walls the valley climbs to where it comes from and turns away where it goes.
 */

// Pine Ridge's wire id, here so the protocol can name it without building the map.
export const PINE_MAP = 1;

const BOUND = 101;
const BEND = 0.015;
const SURFACE_IN = -2.65;
const SLOPE = 0.0006;
const CLIMB = 0.07;
const RUN_OUT = 0.004;
const BANK = 0.55;
const CURVE = 0.05;
// Upstream past the wall the banks lie back, so the climbing valley is a grassy slope rather than a cut wall.
const BANK_OUT = 0.28;
const CURVE_OUT = 0.015;
const DISH = 0.25;
const POOL = 0.75;
// Rock bars, the gorges by the stand and the bastion, and the island's arms: where the water shallows and over how long.
const BARS: ReadonlyArray<readonly [number, number, number]> = [[70, 0.5, 4.5], [26, 0.5, 4.5], [58, 0.25, 7], [0, 0.45, 10]];
// Where the water steps down along its way: the downstream face of each bar, and the gorges.
const STEPS: ReadonlyArray<readonly [number, number, number]> = [[-68.5, 0.07, 2.5], [-58, 0.04, 6], [-24.5, 0.06, 2.5], [27.5, 0.06, 2.5], [58, 0.04, 6], [71.5, 0.07, 2.5]];
// The island in the middle, where the pickup lies, splits the river into two shallow arms that are the easy way across.
export const ISLAND = { half: 12, top: 1.1, fall: 4.6, rise: 0.3 };

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

export const creekZ = (x: number): number => 6 * Math.sin(x * 0.05) + Math.sign(x) * BEND * Math.max(0, Math.abs(x) - BOUND) ** 2;

// Depth of the water over the deepest line of the bed, the same at x and -x.
export function riverDepth(x: number): number {
  const a = Math.min(Math.abs(x), BOUND);
  return BARS.reduce((d, [at, rise, w]) => d - rise * Math.exp(-(((a - at) / w) ** 2)), POOL);
}

// The deepest line of the bed.
export function riverBed(x: number): number {
  if (x < -BOUND) return riverBed(-BOUND) + CLIMB * (-BOUND - x);
  return riverSurface(x) - riverDepth(x);
}

// Height of the water along the river: it only ever falls toward +x.
export function riverSurface(x: number): number {
  if (x < -BOUND) return Math.max(riverBed(x) + 0.2, riverSurface(-BOUND));
  const along = STEPS.reduce((s, [at, drop, len]) => s - drop * smooth((x - at) / (2 * len) + 0.5), SURFACE_IN - SLOPE * (x + BOUND));
  return x > BOUND ? along - RUN_OUT * (x - BOUND) : along;
}

// Half the width of the bed's floor: wider and shallow over a bar, narrow through a gorge, widest where the island splits it.
export function riverHalf(x: number): number {
  const a = Math.min(Math.abs(x), BOUND);
  const bar = Math.max(Math.exp(-(((a - 70) / 6) ** 2)), Math.exp(-(((a - 26) / 6) ** 2)));
  const gorge = Math.exp(-(((a - 58) / 7) ** 2));
  return 3.2 + 1.4 * bar - 1.0 * gorge + 4.4 * smooth(1 - a / (ISLAND.half + 6));
}

function islandTop(x: number, u: number): number {
  const k = 1 - (x / ISLAND.half) ** 2;
  if (k <= 0) return -Infinity;
  const top = riverSurface(x) + ISLAND.rise;
  // A long falloff, so the waterline crosses a gentle slope rather than stepping along the ground's 2 m cells.
  return top - (top - riverBed(x) - 0.1) * smooth((u - ISLAND.top * Math.sqrt(k)) / (ISLAND.fall * Math.sqrt(k) + 1));
}

// The water level halfway between x and -x; banks well above the water are laid from it, so they mirror exactly.
const midLevel = (x: number): number => (Math.abs(x) > BOUND ? riverSurface(x) : (riverSurface(x) + riverSurface(-x)) / 2);

// Up to SHORE[0] above the water the banks follow the water, so the shore mirrors; past SHORE[1] they follow the mid level, so everything on them does.
const SHORE = [1.4, 1.8] as const;
const FILL = 1.4;
// How high above the water cover has to stand to be clear of the banks that follow the water, with a ground cell's rise to spare.
export const SHORE_TOP = SHORE[1] + 1.2;

// The bed and banks across the river at this spot: the ground is cut down to this.
export function riverCut(x: number, z: number): number {
  const u = Math.abs(z - creekZ(x));
  const w = riverHalf(x);
  const b = riverBed(x);
  // Downstream the steep banks and their trees stay, since they hide the low sun from a player looking out east.
  const out = x < 0 ? smooth((-x - BOUND) / 12) : 0;
  const [bank, curve] = [BANK + (BANK_OUT - BANK) * out, CURVE + (CURVE_OUT - CURVE) * out];
  // By the island the arms are shallow, so the flat floor would meet the bank right at the waterline; a shallower dish lets the waterline cross the bank instead.
  const dish = DISH - 0.2 * smooth(1 - Math.abs(x) / (ISLAND.half + 6));
  const cut = u <= w ? b + dish * (u / w) ** 2 : b + dish + (u - w) * bank + curve * (u - w) ** 2;
  const s = riverSurface(x);
  const mid = midLevel(x);
  const h = Math.max(cut, islandTop(x, u)) - s;
  return mid + h + (s - mid) * (1 - smooth((h - SHORE[0]) / (SHORE[1] - SHORE[0])));
}

// The ground near the river: cut to the channel, lifted along with the bed where the valley climbs out of bounds, and an old hollow filled above the waterline.
export function riverGround(x: number, z: number, natural: number): number {
  const d = Math.abs(z - creekZ(x));
  if (d > 22) return natural;
  const lift = x < -BOUND ? (riverBed(x) - riverBed(-BOUND)) * Math.exp(-((d / 16) ** 2)) : 0;
  const cut = riverCut(x, z);
  if (d <= riverHalf(x)) return cut;
  // An old hollow is filled to the cut near the water, so every ground point a shoreline cell reads comes from the cut.
  return Math.max(Math.min(natural + lift, cut), Math.min(cut, midLevel(x) + FILL));
}

// How much the edge hills give way to the valley, so the river is seen to come in and go out past the walls.
export const valleyOpen = (x: number, z: number): number => Math.exp(-(((z - creekZ(x)) / (24 - 5 * smooth((x - 100) / 10))) ** 2));
