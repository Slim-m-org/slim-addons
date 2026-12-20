import { damageAt, WEAPONS } from '../combat.ts';
import { MAX_DMG } from '../consts.ts';
import { blastDamage, exposure } from '../grenades.ts';
import type { HostEnt } from '../host.ts';
import { BUFF_EMBER, EMBER_MUL } from './buffs.ts';
import { damageDealt } from './cards.ts';
import type { Foe } from './foeai.ts';
import { hitFoe } from './foehit.ts';
import { KIND_BLISTER, KIND_BOSS, ST_DYING, ST_STUN } from './foes.ts';
import type { SurvivalGame } from './game.ts';
import { runBurst, runDrop, runFlinch } from './gamesteps.ts';
import { forgeLevel, type Pl } from './shop.ts';
import { ASSIST_SHARE, hitPoints, killBonus, LAMP_PAY, SPECIAL_NONE } from './waves.ts';

// Foes are tougher than players, so a grenade counts for more against them.
const BLAST_SCALE = 2.2;
const STUN_BONUS = 1.5;

// Shots and blasts landing on foes, what they take off, and what a death pays.
export class Fire {
  private readonly shot = new Map<number, { foe: Foe; dmg: number; weak: boolean }>();

  constructor(private readonly game: SurvivalGame) {}

  reset(): void {
    this.shot.clear();
  }

  // The gain from what a shooter has bought and what the team is holding.
  private power(p: Pl, weapon: number, weak: boolean): number {
    return ((p.upg & 1) !== 0 ? 1.35 : 1) * (1 + 0.2 * forgeLevel(p.wl, weapon)) * (this.game.gifts.active(BUFF_EMBER) ? EMBER_MUL : 1) * damageDealt(p.cards, weak);
  }

  pellet(shooter: HostEnt, o: number[], d: number[], limit: number, seen: number, wi: number): number | undefined {
    const p = this.game.players.get(shooter.slot);
    if (!p) return undefined;
    let best = limit;
    let hit: { foe: Foe; weak: boolean; mul: number } | null = null;
    for (const f of this.game.foes) {
      if (f.state === ST_DYING) continue;
      const r = hitFoe(o[0], o[1], o[2], d[0], d[1], d[2], f.kind, this.game.history.poseAt(f, seen, this.game.host.t));
      if (r && r.t < best) {
        best = r.t;
        hit = { foe: f, weak: r.head, mul: r.mul };
      }
    }
    if (!hit) return undefined;
    const dmg = damageAt(WEAPONS[wi], best) * hit.mul * this.power(p, wi, hit.weak) * (hit.foe.state === ST_STUN ? STUN_BONUS : 1);
    const cur = this.shot.get(hit.foe.id) ?? { foe: hit.foe, dmg: 0, weak: false };
    // The rays of one swing are one blow.
    cur.dmg = WEAPONS[wi].melee ? Math.max(cur.dmg, dmg) : cur.dmg + dmg;
    cur.weak = cur.weak || hit.weak;
    this.shot.set(hit.foe.id, cur);
    return best;
  }

  blast(by: HostEnt, [x, y, z]: [number, number, number]): void {
    for (const f of this.game.foes) {
      if (f.state === ST_DYING) continue;
      const near = Math.max(f.body.y + 0.25, Math.min(f.body.y + 1.5, y));
      const base = blastDamage(Math.hypot(x - f.body.x, y - near, z - f.body.z));
      const seen = base > 0 ? exposure(this.game.host.world, x, y + 0.2, z, f.body.x, f.body.y, f.body.z, false) : 0;
      const boost = this.game.gifts.active(BUFF_EMBER) ? EMBER_MUL : 1;
      if (seen > 0) this.shot.set(f.id, { foe: f, dmg: base * BLAST_SCALE * (0.4 + 0.6 * seen) * boost, weak: false });
    }
    this.shotEnd(by);
  }

  shotEnd(shooter: HostEnt): void {
    const p = this.game.players.get(shooter.slot);
    const hits = [...this.shot.values()];
    this.shot.clear();
    if (!p) return;
    for (const h of hits) {
      if (h.foe.state === ST_DYING) continue;
      const dead = this.damage(h.foe, h.dmg, p.slot, h.weak);
      this.game.host.pushEvent({ k: 'hit', shooter: shooter.slot, victim: shooter.slot, dmg: Math.min(MAX_DMG, Math.round(h.dmg)), head: h.weak, kill: dead });
      if (dead) shooter.kills++;
    }
  }

  // Hurts a foe for somebody (slot -1 for nobody) and pays them; returns whether it died.
  damage(f: Foe, dmg: number, slot: number, weak: boolean): boolean {
    if (f.state === ST_DYING) return false;
    const p = this.game.players.get(slot);
    f.hp -= dmg;
    if (p) {
      p.dmg += dmg;
      this.game.pay(p, hitPoints(dmg));
      if (!f.by.includes(slot)) f.by.push(slot);
    }
    if (f.hp > 0) {
      this.flinch(f, dmg);
      return false;
    }
    this.kill(f, p, weak);
    return true;
  }

  burst(f: Foe, credit: number): void {
    runBurst(this.game, f, credit);
  }

  private flinch(f: Foe, dmg: number): void {
    runFlinch(f, dmg);
  }

  private kill(f: Foe, p: Pl | undefined, weak: boolean): void {
    if (f.kind === KIND_BLISTER) this.burst(f, p?.slot ?? -1);
    f.state = ST_DYING;
    f.t = 0;
    const bonus = Math.round(killBonus(f.kind, weak) * (this.game.special !== SPECIAL_NONE ? 1.5 : 1) * (this.game.grid === 2 ? LAMP_PAY : 1));
    if (p) {
      this.game.pay(p, bonus, true);
      p.kills++;
    }
    this.game.kills++;
    for (const slot of f.by) {
      const helper = this.game.players.get(slot);
      if (helper && helper !== p) this.game.pay(helper, Math.round(bonus * ASSIST_SHARE));
    }
    runDrop(this.game, f);
    if (f.kind === KIND_BOSS) this.game.quest.bossFell(this.game);
  }
}
