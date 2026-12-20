import { KIND_CRAWLER, KIND_SKITTER, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DROP, ST_DYING, ST_SCALE, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP, FOES } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';

// What a foe should be playing this frame: a clip and either a rate (it loops) or an exact time (the host's clock drives it).
export type Clip = 'Walk' | 'Run' | 'Crawl' | 'Idle' | 'Idle_Attack' | 'Punch' | 'Run_Attack' | 'HitReact' | 'Death';
export interface Plan { clip: Clip; rate: number; at: number | null; fade: number }

export const CLIP_LENGTH: Record<Clip, number> = { Walk: 1.33, Run: 0.67, Crawl: 1.67, Idle: 1, Idle_Attack: 1.67, Punch: 0.75, Run_Attack: 0.67, HitReact: 0.58, Death: 0.75 };
// Metres a foot travels over the ground in one second of each travelling clip, for a body of scale 1.
export const GROUND: Partial<Record<Clip, number>> = { Walk: 0.75, Run: 2.3, Crawl: 0.8 };
// Above this share of a walk's pace the clip turns into the run.
const RUN_FROM = 1.7;
const STILL = 0.12;

export const crawls = (kind: number): boolean => kind === KIND_SKITTER || kind === KIND_CRAWLER;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// `scale` is how big the body is drawn, so a larger one takes longer strides and the feet keep to the ground.
export function plan(v: FoeView, scale: number): Plan {
  const s = FOES[v.kind];
  switch (v.state) {
    case ST_WINDUP: return { clip: 'Punch', rate: 0, at: clamp(v.age / s.windup, 0, 1) * 0.3, fade: 0.12 };
    case ST_STRIKE: return { clip: 'Punch', rate: 0, at: 0.3 + clamp(v.age / 0.3, 0, 1) * 0.42, fade: 0.04 };
    case ST_TEAR: return { clip: 'Idle_Attack', rate: 1.15, at: null, fade: 0.2 };
    case ST_CLIMB: return { clip: 'Run_Attack', rate: 0.75, at: null, fade: 0.2 };
    case ST_CAST: return { clip: 'Punch', rate: 0, at: 0.25 + Math.sin(v.age * 7) * 0.02, fade: 0.2 };
    case ST_STAGGER: return { clip: 'HitReact', rate: 0, at: clamp(v.age / 0.5, 0, 1) * 0.55, fade: 0.05 };
    case ST_STUN: return { clip: 'HitReact', rate: 0, at: 0.3, fade: 0.2 };
    case ST_CHARGE: return { clip: 'Run_Attack', rate: 1.35, at: null, fade: 0.15 };
    case ST_DYING: return { clip: 'Death', rate: 0, at: clamp(v.dying, 0, CLIP_LENGTH.Death - 0.01), fade: 0.06 };
    case ST_SCALE:
    case ST_DROP: return { clip: crawls(v.kind) ? 'Crawl' : 'Run', rate: 1.4, at: null, fade: 0.2 };
    case ST_WALK:
    case ST_CHASE: return travel(v, scale);
    default: return { clip: 'Idle', rate: 1, at: null, fade: 0.25 };
  }
}

// The speed it is really moving at sets the clip and how fast it plays, which is what keeps a foot from sliding.
function travel(v: FoeView, scale: number): Plan {
  if (v.speed < STILL) return { clip: crawls(v.kind) ? 'Crawl' : 'Idle', rate: crawls(v.kind) ? 0.2 : 1, at: null, fade: 0.25 };
  if (crawls(v.kind)) return { clip: 'Crawl', rate: clamp(v.speed / (GROUND.Crawl! * scale), 0.5, 3), at: null, fade: 0.2 };
  const run = v.speed > RUN_FROM * GROUND.Walk! * scale;
  const clip: Clip = run ? 'Run' : 'Walk';
  return { clip, rate: clamp(v.speed / (GROUND[clip]! * scale), 0.35, 2.2), at: null, fade: 0.25 };
}
