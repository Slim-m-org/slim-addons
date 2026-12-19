import { recOfPlayer, fillPlayer } from './gamesave.ts';
import { cutKey, type SvPlayer, type SvStash } from './pack.ts';
import { newPlayer, type Pl } from './shop.ts';

// Enough for a full table to step out and come back, and small enough for the roster to stay under its size limit.
export const STASH_MAX = 8;

// What a person who dropped out of a night leaves behind, kept by their member key (their name when they have none).
export class Stash {
  private list: SvStash[] = [];

  reset(): void {
    this.list = [];
  }

  put(key: string, p: Pl): void {
    this.putRec(key, { ...recOfPlayer(p, false), earned: p.earned });
  }

  putRec(key: string, rec: SvPlayer & { earned: number }): void {
    const k = cutKey(key);
    this.list = [...this.list.filter((e) => e.key !== k), { key: k, p: rec }].slice(-STASH_MAX);
  }

  // A returning person gets their own record back in place of the starting purse, and a downed one is still down.
  take(key: string, slot: number, lives: number): Pl | null {
    const k = cutKey(key);
    const at = this.list.findIndex((e) => e.key === k);
    if (at < 0) return null;
    const [{ p: rec }] = this.list.splice(at, 1);
    const p = newPlayer(slot, rec.points, lives);
    fillPlayer(p, { ...rec, ready: false });
    return p;
  }

  save(): SvStash[] {
    return this.list.map((e) => ({ key: e.key, p: { ...e.p } as SvPlayer & { earned: number } }));
  }

  restore(list: SvStash[] | undefined): void {
    this.list = (list ?? []).slice(-STASH_MAX);
  }
}
