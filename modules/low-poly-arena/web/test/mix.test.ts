import test from 'node:test';
import assert from 'node:assert/strict';
import { SENTRY_GUN, WEAPONS } from '../src/combat.ts';
import { BEDS, DEFAULT_AMBIENCE, DEFAULT_VOLUME, HIT_GAIN, SHOT_GAIN, shotName, STEP_OTHER, STEP_OWN, THWACK_GAIN } from '../src/sound/mix.ts';
import { render } from '../src/sound/bank.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';
import { db, measure } from './meter.ts';

const fx = db(DEFAULT_VOLUME);
const amb = db(DEFAULT_AMBIENCE);
// A source heard through the panner's inverse rolloff.
const far = (near: number, metres: number): number => db(near / Math.max(near, metres));

// What reaches the ear, in dB, at the default settings: the effects bus carries every cue and the ambience bus every bed.
const cue = (name: string, gain: number, extra = 0): { punch: number; peak: number } => {
  const m = measure(name);
  return { punch: m.punch + db(gain) + extra + fx, peak: m.peak + db(gain) + extra + fx };
};

function bedLevel(map: number, metresFromStream = 6): number {
  let power = 0;
  for (const b of BEDS[map]) {
    const m = measure(b.name);
    const level = m.mean + db(b.gain) + amb + (b.stream ? far(2.5, metresFromStream) : 0);
    power += 10 ** (level / 10);
  }
  return 10 * Math.log10(power);
}

const worstBed = Math.max(...BEDS.map((_, i) => bedLevel(i)));

if (process.env.MIX_TABLE) {
  const rows: string[] = [];
  const add = (label: string, level: number, peak?: number): void => void rows.push(`${label.padEnd(34)} ${level.toFixed(1).padStart(7)} ${peak === undefined ? '' : peak.toFixed(1).padStart(7)}`);
  BEDS.forEach((_, i) => add(`bed, map ${i}`, bedLevel(i)));
  WEAPONS.forEach((w, i) => add(`own shot, ${w.name}`, cue(shotName(i), SHOT_GAIN[i]).punch, cue(shotName(i), SHOT_GAIN[i]).peak));
  for (const [n, g] of Object.entries(HIT_GAIN)) add(`confirm ${n}`, cue(n, g).punch, cue(n, g).peak);
  add('own footstep (stone)', cue('step-stone', STEP_OWN).punch);
  for (const d of [5, 15]) add(`other footstep at ${d} m`, cue('step-stone', STEP_OTHER.gain, far(STEP_OTHER.near, d)).punch);
  for (const d of [20, 60]) add(`other rifle at ${d} m`, cue('shot0', SHOT_GAIN[0], far(7, d)).punch);
  console.log(`${'cue'.padEnd(34)} punch dB   peak dB\n${rows.join('\n')}`);
}

test('the beds sit far below every cue that matters', () => {
  const margin = (level: number): number => level - worstBed;
  for (let i = 0; i < WEAPONS.length; i++) if (i !== SENTRY_GUN) assert.ok(margin(cue(shotName(i), SHOT_GAIN[i]).punch) >= 30, `own shot ${i}`);
  for (const [n, g] of Object.entries(HIT_GAIN)) assert.ok(margin(cue(n, g).punch) >= 28, `confirm ${n}`);
  assert.ok(margin(cue('step-stone', STEP_OWN).punch) >= 20, 'own footstep');
  for (const surface of ['stone', 'grass', 'metal', 'wood', 'earth']) assert.ok(margin(cue(`step-${surface}`, STEP_OTHER.gain, far(STEP_OTHER.near, 15)).punch) >= 18, `step on ${surface} at 15 m`);
  assert.ok(margin(cue('shot0', SHOT_GAIN[0], far(7, 60)).punch) >= 14, 'a rifle 60 m away');
  assert.ok(margin(cue('thwack', THWACK_GAIN).punch) >= 28, 'a strike that lands');
});

test('own shots and confirmations are the loudest things that are not a blast', () => {
  const steps = cue('step-stone', STEP_OTHER.gain, far(STEP_OTHER.near, 5)).punch;
  for (const [n, g] of Object.entries(HIT_GAIN)) if (n !== 'hurt') assert.ok(cue(n, g).punch > steps + 4, `confirm ${n} over a step`);
  assert.ok(cue('shot0', SHOT_GAIN[0]).punch > cue('shot0', SHOT_GAIN[0], far(7, 30)).punch + 8);
});

test('the limiter has nothing to do at the default volume, so a loud cue never squashes a quiet one', () => {
  for (const [i] of SHOT_GAIN.entries()) assert.ok(cue(shotName(i), SHOT_GAIN[i]).peak < -2, `shot ${i} peaks at ${cue(shotName(i), SHOT_GAIN[i]).peak}`);
  for (const [n, g] of Object.entries(HIT_GAIN)) assert.ok(cue(n, g).peak < -2, `confirm ${n}`);
  assert.ok(cue('boom', 1).peak < -2);
});

test('each confirmation has a shape of its own: how long it rings and how bright it is', () => {
  const names = ['hit', 'head', 'kill', 'armor', 'foe'];
  const shape = names.map((n) => {
    const w = render(n, 48000, mulberry32(1));
    let last = 0;
    let cross = 0;
    for (let i = 0; i < w.length; i++) {
      if (Math.abs(w[i]) > 0.02) last = i;
      if (i < 2400 && i > 0 && Math.sign(w[i]) !== Math.sign(w[i - 1])) cross++;
    }
    return { ring: last / 48000, bright: cross };
  });
  for (let a = 0; a < names.length; a++) {
    for (let b = a + 1; b < names.length; b++) {
      const ring = Math.abs(shape[a].ring - shape[b].ring) / Math.max(shape[a].ring, shape[b].ring);
      const bright = Math.abs(shape[a].bright - shape[b].bright) / Math.max(shape[a].bright, shape[b].bright);
      assert.ok(ring > 0.25 || bright > 0.25, `${names[a]} and ${names[b]} are alike`);
    }
  }
});
