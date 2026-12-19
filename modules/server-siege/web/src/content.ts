// Every number a tower or an enemy has lives here, so balance is one file.
export type StatKey =
  | 'dmg' | 'cd' | 'range' | 'rad' | 'fly' | 'linger' | 'slow' | 'slowT' | 'stunT' | 'shred' | 'shredT'
  | 'burn' | 'chain' | 'chainR' | 'pierce' | 'exec' | 'knock' | 'count' | 'mines' | 'income' | 'buff' | 'dbuff'
  | 'air' | 'zdps' | 'ztime' | 'zrad';
export type Stats = Record<StatKey, number>;
export const ZERO: Stats = {
  dmg: 0, cd: 1, range: 2, rad: 0, fly: 0, linger: 0, slow: 0, slowT: 0, stunT: 0, shred: 0, shredT: 0, burn: 0, chain: 0, chainR: 0,
  pierce: 0, exec: 0, knock: 0, count: 1, mines: 0, income: 0, buff: 0, dbuff: 0, air: 1, zdps: 0, ztime: 0, zrad: 0,
};

export type Attack = 'aura' | 'lob' | 'pulse' | 'support' | 'chain' | 'hammer' | 'groan' | 'mines';
export type Tier = { name: string; cost: number; text: string; set: Partial<Stats> };
export interface TowerDef {
  id: number;
  key: string;
  name: string;
  role: string;
  blurb: string;
  cost: number;
  attack: Attack;
  aimed: boolean;
  base: Partial<Stats>;
  paths: [string, string];
  up: [Tier[], Tier[]];
}

const T = (name: string, cost: number, text: string, set: Partial<Stats>): Tier => ({ name, cost, text, set });

export const TOWERS: TowerDef[] = [
  {
    id: 0, key: 'gamer', name: 'The Gamer', role: 'Stink aura', cost: 125, attack: 'aura', aimed: false,
    blurb: 'Has not showered since the patch notes. Everything nearby, flying or not, takes damage that ignores armor.',
    base: { dmg: 5.1, cd: 0.5, range: 1.8, pierce: 1 },
    paths: ['Unwashed', 'Grindset'],
    up: [
      [T('Week-old hoodie', 90, 'Stronger stink', { dmg: 8.4 }), T('No-shower streak', 230, 'Stronger, and enemies take 15% more damage', { dmg: 11, shred: 0.15, shredT: 1.2 }), T('Biohazard', 560, 'Huge stink, enemies take 30% more damage', { dmg: 17.5, shred: 0.3, shredT: 1.2, range: 2.1 })],
      [T('Energy drinks', 80, 'Pulses faster', { cd: 0.38 }), T('Wide gaming chair', 210, 'Reaches further and slows enemies', { cd: 0.38, range: 2.3, slow: 0.25, slowT: 0.7 }), T('Gamer fuel', 500, 'Reaches far, pulses fast, slows a lot', { cd: 0.3, range: 2.8, slow: 0.4, slowT: 0.8 })],
    ],
  },
  {
    id: 1, key: 'fursuiter', name: 'Fursuiter', role: 'Plush lobber', cost: 150, attack: 'lob', aimed: true,
    blurb: 'Lobs plush cats and dogs. They land, sit around for a moment and hurt and slow whatever walks through. Ground only.',
    base: { dmg: 22, cd: 1.5, range: 3.2, rad: 0.9, fly: 0.55, linger: 1, slow: 0.25, slowT: 0.5, zdps: 13, zrad: 0.9, air: 0 },
    paths: ['Cats', 'Dogs'],
    up: [
      [T('Quick paws', 100, 'Throws faster', { cd: 1.1 }), T('Claws out', 240, 'Harder landings, nastier lingering', { cd: 1.1, dmg: 36, zdps: 25 }), T('Cat shower', 540, 'Throws three cats at once', { cd: 1.25, dmg: 40, zdps: 25, count: 3 })],
      [T('Big plush', 90, 'Wider landing', { rad: 1.3, zrad: 1.3 }), T('Sticky drool', 220, 'Stays longer and slows more', { rad: 1.3, zrad: 1.3, linger: 1.7, slow: 0.45, slowT: 0.7 }), T('Very good boy', 520, 'Giant dog stuns what it lands on', { rad: 1.7, zrad: 1.7, dmg: 81, linger: 2.4, slow: 0.5, stunT: 0.6 })],
    ],
  },
  {
    id: 2, key: 'gigachad', name: 'Gigachad', role: 'Shockwave', cost: 520, attack: 'pulse', aimed: false,
    blurb: 'A cartoon mountain of muscle. Flexes, and a shockwave hits everything around him and shoves it back. Bosses, firewalls and blimps feel it most.',
    base: { dmg: 78, cd: 5.2, range: 2.6, rad: 2.6, knock: 0.45, stunT: 0.3, buff: 0, dbuff: 0 },
    paths: ['Gains', 'Aura'],
    up: [
      [T('Protein shake', 260, 'Flexes more often', { cd: 3.9 }), T('Skipped leg day never', 560, 'Bigger, harder shockwave', { cd: 4.3, dmg: 125, rad: 3.1, range: 3.1, knock: 0.7 }), T('Earthquake', 1200, 'Cracks the ground: heavy damage, long stun', { cd: 3.9, dmg: 220, rad: 3.7, range: 3.7, knock: 1.0, stunT: 1.2 })],
      [T('Sunglasses', 240, 'Towers nearby fire 12% faster', { buff: 0.12 }), T('Tight tank top', 520, 'Nearby towers fire 22% faster and hit 15% harder', { buff: 0.22, dbuff: 0.15 }), T('Sigma grindset', 1100, 'Nearby towers fire 32% faster, hit 30% harder', { buff: 0.32, dbuff: 0.3, cd: 4.2, range: 3.2 })],
    ],
  },
  {
    id: 3, key: 'streamer', name: 'Streamer', role: 'Income and hype', cost: 160, attack: 'support', aimed: false,
    blurb: 'Does not fight. Chat sends subs after every wave, so long games pay off, and the hype makes towers nearby fire faster.',
    base: { income: 50, buff: 0.2, range: 2.3 },
    paths: ['Subs', 'Hype'],
    up: [
      [T('Sub goal', 100, 'More income per wave', { income: 62 }), T('Donation alerts', 240, 'Much more income', { income: 105 }), T('Partner program', 600, 'Huge income', { income: 190 })],
      [T('Emote spam', 110, 'Nearby towers fire 25% faster', { buff: 0.25, range: 2.4 }), T('Raid', 260, 'Fire 33% faster, hit 10% harder', { buff: 0.33, dbuff: 0.1, range: 2.8 }), T('Went viral', 600, 'Fire 42% faster, hit 20% harder', { buff: 0.42, dbuff: 0.2, range: 3.2 })],
    ],
  },
  {
    id: 4, key: 'hacker', name: 'Hacker', role: 'Chain lightning', cost: 240, attack: 'chain', aimed: true,
    blurb: 'Hoodie, three monitors. Arcs that jump between enemies and ignore armor. Pop-ups, blimps and speedrunners cannot hide from it.',
    base: { dmg: 16, cd: 1, range: 3.4, chain: 1, chainR: 1.6, pierce: 1 },
    paths: ['Overclock', 'Botnet'],
    up: [
      [T('Liquid cooling', 140, 'Fires faster', { cd: 0.85 }), T('Custom firmware', 330, 'Hits much harder', { cd: 0.85, dmg: 34 }), T('Zero-day', 760, 'Very hard hits that expose enemies to 25% more damage', { cd: 0.7, dmg: 62, shred: 0.25, shredT: 3 })],
      [T('More proxies', 120, 'Jumps to more enemies', { chain: 3 }), T('Mass ping', 300, 'Jumps a lot and stuns briefly', { chain: 5, chainR: 2, stunT: 0.25 }), T('DDoS', 720, 'Jumps to eight enemies, stuns, reaches further', { chain: 8, chainR: 2.3, stunT: 0.5, range: 4 })],
    ],
  },
  {
    id: 5, key: 'mod', name: 'The Mod', role: 'Ban hammer', cost: 230, attack: 'hammer', aimed: true,
    blurb: 'Slams the ban hammer: a heavy hit that slows, and weak enemies are banned on the spot. Trolls, healers and speedrunners suffer most. Bosses cannot be banned. Ground only.',
    base: { dmg: 175, cd: 1.8, range: 2.8, rad: 1.0, exec: 0.14, slow: 0.45, slowT: 1.2, air: 0 },
    paths: ['Ban wave', 'Slowmode'],
    up: [
      [T('Strict rules', 170, 'Bans enemies below 18% health', { exec: 0.18 }), T('Zero tolerance', 400, 'Bans below 26%, hits harder', { exec: 0.26, dmg: 230 }), T('Permaban', 880, 'Bans below 36%, huge slam', { exec: 0.36, dmg: 380, rad: 1.4, cd: 1.8 })],
      [T('Cooldown timer', 150, 'Wider slam, slows more', { rad: 1.2, slow: 0.6, slowT: 2 }), T('Slowmode on', 340, 'Wide slam, slows almost to a stop', { rad: 1.7, slow: 0.75, slowT: 2.8 }), T('Timeout corner', 780, 'Everything hit is frozen in place for a moment', { rad: 2.2, slow: 0.8, slowT: 3, stunT: 1.2, cd: 2 })],
    ],
  },
  {
    id: 6, key: 'dad', name: 'Dad', role: 'Stun and grill', cost: 150, attack: 'groan', aimed: true,
    blurb: 'Tells a joke so bad that everything nearby stops to groan. With the grill, leaves burning patches on the road.',
    base: { dmg: 15, cd: 3.6, range: 2.3, stunT: 0.8 },
    paths: ['Dad jokes', 'Grill'],
    up: [
      [T('Pun intended', 100, 'Longer groans', { stunT: 1.2 }), T('Knock knock', 240, 'Groans sooner, a little damage', { stunT: 1.2, cd: 3.1, dmg: 30 }), T('Dad of the year', 560, 'Huge groan: long stun and real damage', { stunT: 1.4, cd: 2.9, dmg: 70, range: 3 })],
      [T('Charcoal', 110, 'Leaves a burning patch on the first enemy', { zdps: 22, ztime: 3, zrad: 0.8 }), T('Marinade', 250, 'Hotter and longer burn', { zdps: 34, ztime: 4.5, zrad: 1.1 }), T('Spatula of justice', 580, 'Huge firestorm patch', { zdps: 68, ztime: 6, zrad: 1.5, range: 3.2, burn: 1 })],
    ],
  },
  {
    id: 7, key: 'tinkerer', name: 'Tinkerer', role: 'Road mines', cost: 130, attack: 'mines', aimed: false,
    blurb: 'Hot glue, spare batteries, questionable ideas. Leaves mines on the road that blow up when something steps on them. Ground only.',
    base: { dmg: 68, cd: 3, range: 2.6, rad: 0.9, mines: 3, air: 0 },
    paths: ['Bigger bang', 'Mass production'],
    up: [
      [T('More gunpowder', 100, 'Bigger explosions', { dmg: 117 }), T('Rocket fuel', 240, 'Much bigger explosions', { dmg: 198, rad: 1.2 }), T('Cluster bomb', 560, 'Huge explosions that stun', { dmg: 306, rad: 1.5, stunT: 0.5 })],
      [T('Assembly line', 90, 'More mines, restocked faster', { mines: 5, cd: 2.4 }), T('Second shift', 220, 'Many more mines', { mines: 8, cd: 1.8 }), T('Factory', 520, 'Mines everywhere, and they slow', { mines: 12, cd: 1.2, slow: 0.5, slowT: 1 })],
    ],
  },
];

export const TOWER_COUNT = TOWERS.length;
export const MAX_TIER = 3;
export const MAX_TIER_SUM = 5;

export function canUpgrade(a: number, b: number, path: 0 | 1): boolean {
  const next = path === 0 ? a + 1 : b + 1;
  return next <= MAX_TIER && a + b + 1 <= MAX_TIER_SUM;
}

export function statsOf(kind: number, a: number, b: number): Stats {
  const d = TOWERS[kind];
  const s: Stats = { ...ZERO, ...d.base };
  for (let i = 0; i < a; i++) Object.assign(s, d.up[0][i].set);
  for (let i = 0; i < b; i++) Object.assign(s, d.up[1][i].set);
  return s;
}

// Each extra copy of the same tower costs 5% more than the last, so one tower spammed over and over is a bad plan.
export const priceOf = (kind: number, owned: number): number => Math.round(TOWERS[kind].cost * (1 + 0.05 * owned));

export function spentOn(kind: number, a: number, b: number): number {
  const d = TOWERS[kind];
  let c = d.cost;
  for (let i = 0; i < a; i++) c += d.up[0][i].cost;
  for (let i = 0; i < b; i++) c += d.up[1][i].cost;
  return c;
}

export type Flag = 'air' | 'boss' | 'heal' | 'split' | 'armor' | 'fast';
export interface EnemyDef {
  id: number;
  key: string;
  name: string;
  hp: number;
  speed: number;
  armor: number;
  bounty: number;
  leak: number;
  air: boolean;
  boss: boolean;
  size: number;
  note: string;
  cost: number;
  res: Record<number, number>;
}

const E = (id: number, key: string, name: string, hp: number, speed: number, armor: number, bounty: number, leak: number, size: number, note: string, extra: Partial<EnemyDef> = {}): EnemyDef => ({
  id, key, name, hp, speed, armor, bounty, leak, size, note, air: false, boss: false, cost: 0, res: {}, ...extra,
});

export const ENEMIES: EnemyDef[] = [
  E(0, 'spam', 'Spambot', 40, 1.5, 0, 4, 1, 0.34, 'Plain and numerous'),
  E(1, 'lag', 'Lag spike', 25, 2.7, 0, 4, 1, 0.3, 'Very fast'),
  E(2, 'troll', 'Troll', 170, 1, 1, 10, 2, 0.46, 'Tough, and not bothered by the stink', { res: { 0: 0.5 } }),
  E(3, 'popup', 'Pop-up ad', 36, 1.7, 0, 5, 1, 0.34, 'Flies over the road', { air: true }),
  E(4, 'firewall', 'Firewall', 200, 0.95, 4, 15, 2, 0.46, 'Armored, and shrugs off most hacking', { res: { 4: 0.6 } }),
  E(5, 'medic', 'Support main', 100, 1.3, 0, 13, 2, 0.4, 'Heals the enemies around it'),
  E(6, 'clone', 'Clone', 120, 1.2, 0, 7, 2, 0.42, 'Splits in two when it dies'),
  E(7, 'mini', 'Mini clone', 45, 1.8, 0, 2, 1, 0.28, 'What a clone leaves behind'),
  E(8, 'blimp', 'Ad blimp', 520, 0.8, 2, 45, 5, 0.62, 'Slow, armored flier', { air: true }),
  E(9, 'botnet', 'Botnet', 80, 1.4, 0, 9, 2, 0.4, 'Bursts into three spambots'),
  E(10, 'sprinter', 'Speedrunner', 55, 3.4, 0, 8, 2, 0.3, 'Skips the whole road'),
  E(11, 'boss1', 'Mega Troll', 1500, 0.7, 2, 260, 6, 0.8, 'Boss: gets faster when hurt', { boss: true }),
  E(12, 'boss2', 'The Algorithm', 2900, 0.75, 2, 380, 7, 0.8, 'Boss: speeds up and spawns others', { boss: true }),
  E(13, 'boss3', 'Server Meltdown', 2300, 0.45, 4, 700, 8, 0.9, 'Boss: flies, mends itself', { boss: true, air: true, res: { 4: 0.4 } }),
];
// Negative numbers are weaknesses: what each of the four support towers answers best.
const WEAK: Array<[number, number[], number]> = [
  [2, [11, 12, 13], -0.8], [2, [4], -0.6], [2, [8], -0.5], [2, [2], -0.4],
  [4, [3, 8], -0.8], [4, [1, 10], -0.5],
  [5, [2], -0.8], [5, [5, 10], -0.6], [5, [6, 9], -0.3],
];
for (const [kind, enemies, v] of WEAK) for (const id of enemies) ENEMIES[id].res[kind] = v;
for (const e of ENEMIES) e.cost = (e.hp * (1 + e.armor * 0.08) * Math.sqrt(e.speed)) / 40;

export const ENEMY_COUNT = ENEMIES.length;
export const E_SPAM = 0, E_LAG = 1, E_TROLL = 2, E_POPUP = 3, E_FIREWALL = 4, E_MEDIC = 5, E_CLONE = 6, E_MINI = 7, E_BLIMP = 8, E_BOTNET = 9, E_SPRINTER = 10, E_BOSS1 = 11, E_BOSS2 = 12, E_BOSS3 = 13;

export interface Difficulty { key: string; name: string; hp: number; lives: number; money: number; bounty: number; bonus: number; note: string }
export const DIFFICULTIES: Difficulty[] = [
  { key: 'easy', name: 'Easy', hp: 0.98, lives: 26, money: 430, bounty: 1.1, bonus: 1.1, note: 'Softer enemies, more uptime, more cash' },
  { key: 'normal', name: 'Normal', hp: 1.0, lives: 24, money: 400, bounty: 1, bonus: 1, note: 'The intended game' },
  { key: 'hard', name: 'Hard', hp: 1.24, lives: 20, money: 390, bounty: 0.95, bonus: 0.95, note: 'Tough enemies, little room for mistakes' },
];
