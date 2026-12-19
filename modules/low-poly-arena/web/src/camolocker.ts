import { camoById, cleanCamoSave, EMPTY_SAVE, openCrate, unlocked, type CamoSave } from './camo.ts';

const KEY = 'camos';
const RETRY_MS = 3000;

export interface OwnStore {
  get(key: string): Promise<{ value: unknown }>;
  update(key: string, change: (old: unknown) => unknown): Promise<{ value: unknown }>;
}

export type Opened = { won: number; repeat: boolean } | 'taken' | 'offline';

// The camos this player has picked and won, kept on the Space's storage with the player's other private data.
export class CamoLocker {
  private save: CamoSave = { ...EMPTY_SAVE };
  loaded = false;
  private tryAt = -1e9;
  private trying = false;

  constructor(private readonly store: () => OwnStore | null, private readonly changed: () => void) {}

  get state(): CamoSave {
    return this.save;
  }

  // The camo to hold: the one picked, unless it is not yet earned.
  effective(points: number): number {
    return unlocked(this.save.sel, points, this.save.own) ? this.save.sel : 0;
  }

  // Asks again every few seconds until the storage answers; it cannot be asked before the socket is ready.
  ensure(nowMs: number): void {
    if (this.loaded || this.trying || nowMs - this.tryAt < RETRY_MS) return;
    this.tryAt = nowMs;
    void this.load();
  }

  async load(): Promise<void> {
    const store = this.store();
    if (!store || this.trying) return;
    this.trying = true;
    try {
      this.save = cleanCamoSave((await store.get(KEY)).value);
      this.loaded = true;
      this.changed();
    } catch {
      // Left alone: the menu shows the camos as not loaded and ensure() asks again.
    } finally {
      this.trying = false;
    }
  }

  pick(id: number, points: number): boolean {
    if (!unlocked(id, points, this.save.own) || (id !== 0 && !camoById(id))) return false;
    this.save = { ...this.save, sel: id };
    this.changed();
    const store = this.store();
    void store?.update(KEY, (old) => ({ ...cleanCamoSave(old), sel: id })).catch(() => undefined);
    return true;
  }

  // The roll happens inside the write, so a crate opened on another device first is seen and not opened twice.
  async open(nowMs: number, rnd: () => number): Promise<Opened> {
    const store = this.store();
    if (!store || !this.loaded) return 'offline';
    let result: { won: number; repeat: boolean } | null = null;
    try {
      const written = await store.update(KEY, (old) => {
        const got = openCrate(cleanCamoSave(old), nowMs, rnd);
        if (!got) throw new Error('taken');
        result = { won: got.won, repeat: got.repeat };
        return { ...got.save, sel: got.won };
      });
      this.save = cleanCamoSave(written.value);
    } catch (e) {
      if (e instanceof Error && e.message === 'taken') {
        await this.load();
        return 'taken';
      }
      return 'offline';
    }
    this.changed();
    return result ?? 'offline';
  }
}
