import amb from '../../assets/sounds/amb.mp3';
import beds from '../../assets/sounds/beds.mp3';
import fx from '../../assets/sounds/fx.mp3';
import guns from '../../assets/sounds/guns.mp3';
import voice from '../../assets/sounds/voice.mp3';
import { CLIPS, SHEET_FILES } from './clips.ts';
import { onsetOf, shotOnsetOf } from './onset.ts';

export interface Clip { buffer: AudioBuffer; start: number; dur: number; rate: number; gain: number; key: string }

const BYTES: Record<string, Uint8Array> = { 'voice.mp3': voice, 'fx.mp3': fx, 'guns.mp3': guns, 'amb.mp3': amb, 'beds.mp3': beds };
// What the first minute of play needs comes first: shots and steps, then the voices.
const ORDER = ['guns.mp3', 'voice.mp3', 'fx.mp3', 'amb.mp3', 'beds.mp3'];
// Decoded audio kept in memory may not pass this, counted as 32-bit samples at 48 kHz.
export const DECODED_LIMIT_BYTES = 40e6;

const SHOT = /^shot\d/;
const TRIMMED = /^(shot\d|magOut|magIn|rack|pump|bolt|dry)/;

export const hasClips = (name: string): boolean => name in CLIPS;

// The recorded sheets: decoded once, in the background, after the first gesture. Until a sheet is ready every lookup misses and the caller plays its synth.
export class Samples {
  private readonly sheets: Array<AudioBuffer | null> = SHEET_FILES.map(() => null);
  private readonly last = new Map<string, number>();
  private readonly busy = new Map<string, number>();
  private readonly leads = new Map<string, number>();

  done: Promise<void> = Promise.resolve();

  load(ctx: BaseAudioContext): void {
    this.done = (async () => {
      for (const file of ORDER) {
        const i = SHEET_FILES.indexOf(file);
        try {
          // A copy, because decoding detaches the buffer it is given and a retry would find it empty.
          this.sheets[i] = await decode(ctx, BYTES[file].slice().buffer);
        } catch {
          this.sheets[i] = null;
        }
        await new Promise((r) => window.setTimeout(r, 30));
      }
    })();
  }

  ready(name: string): boolean {
    const c = CLIPS[name];
    return !!c && !!this.sheets[c[0][0]];
  }

  // A take that is not the last one heard and not still sounding, so two copies never play at once.
  pick(name: string): Clip | null {
    const list = CLIPS[name];
    if (!list || !this.sheets[list[0][0]]) return null;
    const now = performance.now();
    const ok = list.map((_, i) => i).filter((i) => i !== this.last.get(name) && (this.busy.get(`${name}#${i}`) ?? 0) < now);
    const pool = ok.length ? ok : list.map((_, i) => i);
    const i = pool[Math.floor(Math.random() * pool.length)];
    this.last.set(name, i);
    const [sheet, start0, dur0, rate, gain] = list[i];
    const buffer = this.sheets[sheet];
    if (!buffer) return null;
    const key = `${name}#${i}`;
    const lead = TRIMMED.test(name) ? this.lead(key, buffer, start0, dur0) : 0;
    const start = start0 + lead;
    const dur = dur0 - lead;
    this.busy.set(key, now + dur * 1000);
    return { buffer, start, dur, rate, gain, key };
  }

  // The recorded gun clips begin with silence, so each is started where its sound is: it must be heard when the trigger is pulled.
  private lead(key: string, buffer: AudioBuffer, start: number, dur: number): number {
    let v = this.leads.get(key);
    if (v === undefined) {
      v = (SHOT.test(key) ? shotOnsetOf : onsetOf)(buffer.getChannelData(0), buffer.sampleRate, start, dur);
      this.leads.set(key, v);
    }
    return v;
  }

  release(key: string): void {
    this.busy.delete(key);
  }

  decodedBytes(): number {
    return this.sheets.reduce((n, b) => n + (b ? b.length * b.numberOfChannels * 4 * (48000 / b.sampleRate) : 0), 0);
  }
}

// The callback form too, because Safari before 14.1 has no promise.
function decode(ctx: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const r = ctx.decodeAudioData(data, resolve, reject) as Promise<AudioBuffer> | undefined;
    r?.then(resolve, reject);
  });
}
