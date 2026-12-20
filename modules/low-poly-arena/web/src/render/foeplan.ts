import { AnimationClip } from 'three';
import { KIND_CRAWLER, KIND_SKITTER, ST_CAST, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_DROP, ST_DYING, ST_RISE, ST_SCALE, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP, FOES } from '../survival/foes.ts';
import type { FoeView } from '../survival/mirror.ts';

// What a foe should be playing this frame: a clip and either a rate (it loops) or an exact time (the host's clock drives it).
export type Clip = 'Walk' | 'Run' | 'Crawl' | 'Idle' | 'Idle_Attack' | 'Punch' | 'Run_Attack' | 'HitReact' | 'Death';
export interface Plan { clip: Clip; rate: number; at: number | null; fade: number }

export const CLIP_LENGTH: Record<Clip, number> = { Walk: 1.33, Run: 0.67, Crawl: 1.67, Idle: 1, Idle_Attack: 1.67, Punch: 0.75, Run_Attack: 0.67, HitReact: 0.58, Death: 0.75 };
// Metres a foot travels over the ground in one second of each travelling clip once its legs are held to a stride, for a body of scale 1.
export const GROUND: Partial<Record<Clip, number>> = { Walk: 1.1, Run: 1.75, Crawl: 1.85 };
// Above this share of a walk's pace the clip turns into the run.
const RUN_FROM = 1.7;
const STILL = 0.12;
// Until this far up, all that shows of a rising foe is the hands, held up.
const RISE_HANDS = 0.5;
const HOLD = 0.85;

// The walk and run were keyed for a zombie whose hips sit 0.378 up; a person's hips sit higher, so the hip track is lifted by the ratio.
export const ZOMBIE_HIPS = 0.378;
// A person drawn at a kind's scale stands a little under what the old zombie boxes were fitted to.
export const FIT = 1;
// The kind scales were written for a model 1.6 times its size, so a person is drawn at the scale over this.
export const SCALE_BASE = 1.6;

// A copy of a clip whose position keys are stretched for a taller skeleton.
// The crawl lays the hips on the ground, which sinks a thick body; this is how far the hip key is raised, in the skeleton's own units.
const CRAWL_LIFT = 0.0032;

export function lifted(clip: AnimationClip, k: number): AnimationClip {
  const tracks = clip.tracks.map((t) => {
    if (!t.name.endsWith('.position')) return t;
    const c = t.clone();
    c.values = c.values.map((x) => x * k);
    if (clip.name === 'Crawl' && t.name === 'Body.position') for (let i = 1; i < c.values.length; i += 3) c.values[i] += CRAWL_LIFT;
    return c;
  });
  return new AnimationClip(clip.name, clip.duration, tracks);
}

export const crawls = (kind: number): boolean => kind === KIND_SKITTER || kind === KIND_CRAWLER;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

// `scale` is how big the body is drawn, so a larger one takes longer strides and the feet keep to the ground.
export function plan(v: FoeView, scale: number, pace = v.speed, running = false): Plan {
  const s = FOES[v.kind];
  switch (v.state) {
    case ST_WINDUP: return { clip: 'Punch', rate: 0, at: clamp(v.age / s.windup, 0, 1) * 0.3, fade: 0.12 };
    case ST_STRIKE: return { clip: 'Punch', rate: 0, at: 0.3 + clamp(v.age / 0.3, 0, 1) * 0.42, fade: 0.04 };
    case ST_TEAR: return { clip: 'Idle_Attack', rate: 1.15, at: null, fade: 0.2 };
    case ST_CLIMB: return { clip: 'Run_Attack', rate: 0.75, at: null, fade: 0.2 };
    case ST_CAST: return { clip: 'Punch', rate: 0, at: 0.25 + Math.sin(v.age * 7) * 0.02, fade: 0.2 };
    case ST_STAGGER: return { clip: 'HitReact', rate: 0, at: clamp(v.age / 0.5, 0, 1) * 0.55, fade: 0.05 };
    case ST_RISE: return (v.rise ?? 1) < RISE_HANDS ? { clip: 'Punch', rate: 0, at: 0.25 + Math.sin(v.age * 9) * 0.015, fade: 0.1 } : { clip: 'Idle_Attack', rate: 1.4, at: null, fade: 0.3 };
    case ST_STUN: return { clip: 'HitReact', rate: 0, at: 0.3, fade: 0.2 };
    case ST_CHARGE: return { clip: 'Run_Attack', rate: 1.35, at: null, fade: 0.15 };
    case ST_DYING: return { clip: 'Death', rate: 0, at: clamp(v.dying, 0, CLIP_LENGTH.Death - 0.01), fade: 0.06 };
    case ST_SCALE:
    case ST_DROP: return { clip: crawls(v.kind) ? 'Crawl' : 'Run', rate: 1.4, at: null, fade: 0.2 };
    case ST_WALK:
    case ST_CHASE: return travel(v, scale, pace, running);
    default: return { clip: 'Idle', rate: 1, at: null, fade: 0.25 };
  }
}

// The speed it is really moving at sets the clip and how fast it plays, which is what keeps a foot from sliding.
// A foe near the pace where it breaks into a run keeps the gait it has, so that a jittery speed does not swap walk and run every few frames.
function travel(v: FoeView, scale: number, pace: number, running: boolean): Plan {
  if (pace < STILL) return { clip: crawls(v.kind) ? 'Crawl' : 'Idle', rate: crawls(v.kind) ? 0.2 : 1, at: null, fade: 0.25 };
  if (crawls(v.kind)) return { clip: 'Crawl', rate: clamp(pace / (GROUND.Crawl! * scale), 0.5, 3), at: null, fade: 0.2 };
  const run = pace > RUN_FROM * GROUND.Walk! * scale * (running ? HOLD : 1);
  const clip: Clip = run ? 'Run' : 'Walk';
  return { clip, rate: clamp(pace / (GROUND[clip]! * scale), 0.35, run ? 1.6 : 1.9), at: null, fade: 0.25 };
}
