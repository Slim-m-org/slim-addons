import type { Audio3 } from '../audio.ts';
import { WEAPONS } from '../combat.ts';
import { GRENADE_KILL } from '../grenades.ts';
import type { ViewEnt } from '../interp.ts';
import { MODE_BOMB } from '../modes.ts';
import type { LocalPlayer, PlayerInput } from '../player.ts';
import type { FeedEntry, Session } from '../session.ts';
import { BombBoard } from './board.ts';
import { BuyMenu } from './buymenu.ts';
import { BOMB_CSS } from './css.ts';
import { BombHud, siteColor, type Mark } from './hud.ts';
import type { BombLayout } from './layout.ts';
import { bombLayoutOf } from './layouts.ts';
import { PH_BUY, PH_LIVE, PH_OVER, PH_PLANTED, type BombFrame } from './pack.ts';
import { ATTACK, beepGap, END_BLAST } from './rules.ts';
import { loadoutOf } from './shop.ts';
import { buyLeft, kitIn, sideIn, useAction, workKind } from './view.ts';

export interface BombSlots { top: HTMLElement; corner: HTMLElement; root: HTMLElement }

// What the page hands over each frame: who is on screen, how to put a point of the world on it, and whether play has the keys.
export interface BombView {
  views: readonly ViewEnt[];
  // Where the camera is and which way it looks, so nothing behind it is marked.
  eye: { x: number; z: number; yaw: number };
  project: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
  playing: boolean;
  showBoard: boolean;
}

// Everything the 5v5 mode adds to a page, kept out of main.ts: the HUD, the buy menu, the board, the weapons bought, and the keys.
export class BombClient {
  private readonly hud: BombHud;
  private readonly menu: BuyMenu;
  private readonly board = new BombBoard();
  private lastRound = -1;
  private wasOn = false;
  private lastEnd = '';
  beepAt = 0;
  // The pointer was let go to use the menu, so getting it back is not a pause.
  heldLock = false;
  // Set by the page: give the pointer back, or show the pause screen if it cannot be.
  relock: () => void = () => {};
  freeLock: () => void = () => {};
  pause: () => void = () => {};
  boom: (at: [number, number, number]) => void = () => {};

  constructor(private readonly session: Session, private readonly audio: Audio3, slots: BombSlots) {
    const style = document.createElement('style');
    style.textContent = BOMB_CSS;
    document.head.append(style);
    this.hud = new BombHud(slots.top, slots.corner);
    this.menu = new BuyMenu((item) => this.session.buy(item));
    this.menu.close.addEventListener('click', () => this.closeMenu(true));
    this.hud.buyBtn.addEventListener('click', () => this.openMenu());
    this.hud.root.append(this.menu.root, this.board.root);
    slots.root.append(this.hud.root);
    window.addEventListener('keydown', (e) => this.key(e), true);
  }

  get active(): boolean {
    return this.session.mode === MODE_BOMB && this.session.rounds !== null;
  }

  get menuOpen(): boolean {
    return this.menu.open;
  }

  private get frame(): BombFrame | null {
    return this.session.mode === MODE_BOMB ? this.session.rounds : null;
  }

  private get layout(): BombLayout {
    return bombLayoutOf(this.session.world.id);
  }

  private get side(): number {
    const f = this.frame;
    return f ? sideIn(f, this.session.teams.teamOf(this.session.mySlot)) : -1;
  }

  private buySecs(): number {
    const f = this.frame;
    const me = this.session.me;
    if (!f || !me.alive || !me.placed) return 0;
    return buyLeft(f, this.side, me.body.x, me.body.z, this.session.clockLeftMs(), this.layout);
  }

  private openMenu(): void {
    if (this.buySecs() <= 0 || this.menu.open) return;
    this.menu.show(true);
    if (document.pointerLockElement) {
      this.heldLock = true;
      this.freeLock();
    }
  }

  // Closing by a key or a click can take the pointer back; Escape leaves it free and so pauses.
  private closeMenu(relock: boolean): void {
    if (!this.menu.open) return;
    this.menu.show(false);
    if (!this.heldLock) return;
    this.heldLock = false;
    if (relock) this.relock();
    else this.pause();
  }

  private key(e: KeyboardEvent): void {
    if (!this.active || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'KeyB' && !e.repeat) {
      if (this.menu.open) this.closeMenu(true);
      else if (this.buySecs() > 0) this.openMenu();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (!this.menu.open) return;
    if (e.code === 'Escape') {
      this.closeMenu(false);
      return;
    }
    const item = BuyMenu.itemForKey(e.key);
    if (item < 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) this.session.buy(item);
  }

  // Weapons follow what the host says this player owns; a new round refills them, and a gun just bought is taken in hand full.
  syncMe(me: LocalPlayer): void {
    const f = this.frame;
    if (!f) return;
    const kit = kitIn(f, this.session.mySlot);
    if (f.r !== this.lastRound) {
      this.lastRound = f.r;
      me.refill();
    }
    if (!kit) return;
    const list = loadoutOf(kit);
    if (list.join() === me.loadout.join()) return;
    const added = list.find((w) => !me.loadout.includes(w));
    me.loadout = list;
    if (added !== undefined) {
      me.mag[added] = WEAPONS[added].mag;
      me.reserve[added] = WEAPONS[added].reserve;
      me.weapon = added;
      me.aim = 0;
      me.switchLeft = WEAPONS[added].draw ?? 0.35;
    } else if (!list.includes(me.weapon)) me.weapon = list[0];
  }

  // Nobody moves or shoots while the round is bought, and a player planting or defusing stands still.
  filter(p: PlayerInput): PlayerInput {
    const f = this.frame;
    if (!f) return p;
    const working = f.wk?.[0] === this.session.mySlot;
    if (f.ph !== PH_BUY && !working) return p;
    return { ...p, fwd: 0, side: 0, jump: false, sprint: false, fire: f.ph === PH_BUY ? false : p.fire, grenade: false, zip: false, melee: false };
  }

  // Players left to watch once out: teammates while any stand, so nobody calls out for the side they are on.
  watchPool(views: readonly ViewEnt[]): readonly ViewEnt[] {
    if (!this.active) return views;
    const t = this.session.teams;
    const mates = views.filter((v) => v.alive && t.allied(this.session.mySlot, v.slot));
    return mates.length > 0 ? mates : views;
  }

  // A death by the charge is not a kill and is not listed as somebody blowing themselves up.
  hidesFeed(f: FeedEntry): boolean {
    const r = this.frame;
    return r !== null && f.killerSlot === f.victimSlot && f.weapon === GRENADE_KILL && (r.ph === PH_PLANTED || r.ph === PH_OVER);
  }

  // Out for the rest of the round.
  waitingNextRound(): boolean {
    return this.active && this.session.me.placed && !this.session.me.alive;
  }

  frameUpdate(v: BombView): void {
    const f = this.frame;
    const on = this.active && f !== null;
    this.hud.show(on);
    if (!on || !f) {
      if (this.menu.open) this.closeMenu(false);
      if (this.wasOn) this.session.useIdle = false;
      this.wasOn = false;
      this.menu.show(false);
      this.board.show(false);
      return;
    }
    this.wasOn = true;
    const s = this.session;
    const me = s.me;
    const myTeam = s.teams.teamOf(s.mySlot);
    const side = sideIn(f, myTeam);
    const alive: [number, number] = [0, 0];
    const size: [number, number] = [0, 0];
    const up = new Set<number>();
    for (const r of s.scoreboard()) {
      if (r.team < 0 || r.team > 1 || r.watching || r.queued) continue;
      size[r.team]++;
      const live = r.me ? me.alive && me.placed : v.views.some((w) => w.slot === r.slot && w.alive);
      if (live) {
        alive[r.team]++;
        up.add(r.slot);
      }
    }
    const kit = kitIn(f, s.mySlot);
    const secs = this.buySecs();
    if (secs <= 0 && this.menu.open) this.closeMenu(true);
    if (this.menu.open && kit) this.menu.update(kit, side, secs);
    const action = me.alive && me.placed ? useAction(f, s.mySlot, side, me.body, this.layout) : null;
    s.useIdle = action === null && f.wk?.[0] !== s.mySlot;
    s.useOnce = false;
    const wk = f.wk;
    this.hud.update({
      frame: f, myTeam, clockMs: s.clockLeftMs(), alive, size, kit,
      carrying: f.car === s.mySlot && f.ph === PH_LIVE, buyLeft: secs, menuOpen: this.menu.open, action,
      work: wk && workKind(wk[0], s.mySlot, s.teams.allied(s.mySlot, wk[0])) !== 'foe' ? { label: wk[1] === 0 ? 'Planting the charge' : 'Defusing', pct: wk[2], who: workKind(wk[0], s.mySlot, s.teams.allied(s.mySlot, wk[0])) === 'mine' ? 'mine' : 'team' } : null,
      placed: me.placed && v.playing, boardUp: v.showBoard, layout: this.layout,
    });
    this.hud.drawMarks(this.marks(f, side, v));
    this.board.show(v.showBoard);
    if (v.showBoard) this.board.update(f, s.scoreboard(), myTeam, up, f.car);
    this.sounds(f);
  }

  private marks(f: BombFrame, side: number, v: BombView): Mark[] {
    const out: Mark[] = [];
    const me = this.session.me.body;
    const ahead = (x: number, z: number): boolean => -(x - v.eye.x) * Math.sin(v.eye.yaw) - (z - v.eye.z) * Math.cos(v.eye.yaw) > 0.5;
    const layout = this.layout;
    layout.sites.forEach((site, i) => {
      if (f.pl && f.pl[0] !== i) return;
      const p = v.project(site.at.x, 3.2, site.at.z);
      if (!p.visible || !ahead(site.at.x, site.at.z)) return;
      const d = Math.round(Math.hypot(site.at.x - me.x, site.at.z - me.z));
      out.push({ x: p.x, y: p.y, kind: 'site', label: site.name, color: siteColor(layout, i), note: this.session.me.placed ? `${d} m` : '' });
    });
    const charge = f.pl ? [f.pl[1], f.pl[2], f.pl[3]] : f.drop && side === ATTACK ? f.drop : null;
    if (charge) {
      const p = v.project(charge[0] / 100, charge[1] / 100 + 0.6, charge[2] / 100);
      if (p.visible && ahead(charge[0] / 100, charge[2] / 100)) out.push({ x: p.x, y: p.y, kind: 'charge', label: '', color: '#ff6a3d', note: f.pl ? 'CHARGE' : 'DROPPED' });
    }
    return out;
  }

  // The charge beeps faster as it runs down, and goes off with the biggest blast in the game.
  private sounds(f: BombFrame): void {
    const end = f.end ? `${f.r}:${f.end.join()}` : '';
    if (end !== this.lastEnd) {
      this.lastEnd = end;
      if (f.end?.[1] === END_BLAST && this.lastPlanted) this.boom(this.lastPlanted);
    }
    if (f.pl) this.lastPlanted = [f.pl[1] / 100, f.pl[2] / 100, f.pl[3] / 100];
    else if (f.ph !== PH_OVER) this.lastPlanted = null;
    if (f.ph !== PH_PLANTED || !f.pl) return;
    const left = this.session.clockLeftMs();
    const gap = beepGap(left);
    const now = this.session.time;
    if (now - this.beepAt < gap) return;
    this.beepAt = now;
    this.audio.play('tick', { at: this.lastPlanted ?? undefined, gain: 0.7, near: 14 });
  }

  private lastPlanted: [number, number, number] | null = null;
}
