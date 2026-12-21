export const LEVEL_EASY = 0;
export const LEVEL_NORMAL = 1;
export const LEVEL_HARD = 2;
export const LEVEL_LABELS = ['Easy', 'Normal', 'Hard'];

export interface BotProfile {
  // Seconds from first sight to first shot, before the per-bot spread.
  reactMin: number;
  reactSpread: number;
  // Aim error in degrees: standing still at point blank, then per 20 m of range, then per m/s of target speed.
  sigma: number;
  perRange: number;
  perTargetSpeed: number;
  perOwnSpeed: number;
  // Rounds in a burst and the pause that follows, in seconds.
  burstMin: number;
  burstMax: number;
  pauseMin: number;
  pauseMax: number;
  // Degrees of upward kick for each second of held fire, and how quickly the bot pulls it back.
  recoil: number;
  recover: number;
  // Turn speed in degrees a second at skill 0, and the extra at skill 1.
  turnBase: number;
  turnSkill: number;
  // Multiplier on how often a grenade is thrown, and the hit points at which it looks for cover.
  nades: number;
  coverHp: number;
  // With a sniper rifle: the extra seconds its scope is on somebody before the first shot, and how much looser that shot is than a settled one.
  scopeWait: number;
  scopeError: number;
  // Skill is drawn from this range for each bot.
  skillMin: number;
  skillMax: number;
}

const PROFILES: BotProfile[] = [
  { reactMin: 0.6, reactSpread: 0.45, sigma: 4, perRange: 1.4, perTargetSpeed: 0.8, perOwnSpeed: 0.4, burstMin: 1, burstMax: 3, pauseMin: 0.5, pauseMax: 1.1, recoil: 9, recover: 8, turnBase: 150, turnSkill: 160, nades: 0.4, coverHp: 25, scopeWait: 1.5, scopeError: 0.6, skillMin: 0.1, skillMax: 0.5 },
  { reactMin: 0.32, reactSpread: 0.3, sigma: 1.4, perRange: 0.6, perTargetSpeed: 0.35, perOwnSpeed: 0.2, burstMin: 3, burstMax: 6, pauseMin: 0.25, pauseMax: 0.7, recoil: 6, recover: 11, turnBase: 220, turnSkill: 260, nades: 1, coverHp: 38, scopeWait: 1.25, scopeError: 0.7, skillMin: 0.35, skillMax: 0.85 },
  { reactMin: 0.17, reactSpread: 0.14, sigma: 0.5, perRange: 0.25, perTargetSpeed: 0.15, perOwnSpeed: 0.08, burstMin: 4, burstMax: 8, pauseMin: 0.15, pauseMax: 0.4, recoil: 4, recover: 16, turnBase: 340, turnSkill: 340, nades: 1.6, coverHp: 45, scopeWait: 1.2, scopeError: 2, skillMin: 0.8, skillMax: 1 },
];

export function profileOf(level: number): BotProfile {
  return PROFILES[level] ?? PROFILES[LEVEL_NORMAL];
}
