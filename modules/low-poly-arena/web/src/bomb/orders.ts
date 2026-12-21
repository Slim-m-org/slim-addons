import type { BotOrder } from '../bot.ts';
import type { HostEnt } from '../host.ts';
import { teamOfEnt } from '../teams.ts';
import { planFor, PUSH_BY_MS, STAGE_REACH, STOP_REACH, THREAT_REACH } from './botplan.ts';
import { siteIn } from './layout.ts';
import type { BombMatch } from './match.ts';

const CALL_REACH = 10;

// Reads the round for the bots: who carries or fetches the charge, whether the attack has gathered, and which site is being hit.
export class BotOrders {
  private pushed = false;

  constructor(private readonly m: BombMatch) {}

  reset(): void {
    this.pushed = false;
  }

  orderFor(ent: HostEnt): BotOrder | null {
    const m = this.m;
    const side = m.sideOfEnt(ent);
    if (side < 0) return null;
    const mates = m.alive(teamOfEnt(ent)).filter((e) => e.kind === 1);
    const d = m.dropped;
    const far = (e: HostEnt): number => (d ? Math.hypot(e.body.x - d.x, e.body.z - d.z) : 0);
    const fetcher = d ? m.alive(m.attackers).filter((e) => e.kind === 1).sort((a, b) => far(a) - far(b))[0] : undefined;
    const w = m.work;
    const p = m.planted;
    const defuser = w && w.kind === 1 && p ? { slot: w.slot } : null;
    const reach = p !== null && Math.hypot(ent.body.x - p.x, ent.body.z - p.z) < STOP_REACH;
    return planFor({
      defuser, reach, layout: m.layout,
      side, index: Math.max(0, mates.indexOf(ent)), carrier: ent.slot === m.carrier, site: m.site,
      planted: m.planted, dropped: d, fetch: fetcher === ent, threat: this.threat(), push: this.pushing()
    });
  }

  // The attack goes in once most of it has gathered, when it has waited long enough, or when a person on it already has.
  private pushing(): boolean {
    if (this.pushed) return true;
    const m = this.m;
    const att = m.alive(m.attackers);
    const l = m.layout;
    const spots = [l.stages[m.site], ...(l.flanks ? [l.flanks[m.site]] : [])];
    const there = att.filter((e) => spots.some((st) => Math.hypot(e.body.x - st.x, e.body.z - st.z) < STAGE_REACH * 1.5)).length;
    this.pushed = m.liveMs > PUSH_BY_MS || there >= Math.ceil(att.length * 0.6) || att.some((e) => e.kind === 0 && siteIn(l, e.body.x, e.body.z, e.body.y) >= 0);
    return this.pushed;
  }

  // The site with the most attackers near it, as if the defenders called it out to each other.
  private threat(): number {
    const m = this.m;
    const l = m.layout;
    const reach = l.threatReach ?? THREAT_REACH;
    const seen = (e: HostEnt, i: number): boolean => {
      const s = l.sites[i].at;
      const c = l.calls?.[i];
      return Math.hypot(e.body.x - s.x, e.body.z - s.z) < reach || (c !== undefined && Math.hypot(e.body.x - c.x, e.body.z - c.z) < CALL_REACH);
    };
    const near = l.sites.map((_, i) => m.alive(m.attackers).filter((e) => seen(e, i)).length);
    if (near[0] === 0 && near[1] === 0) return -1;
    return near[0] >= near[1] ? 0 : 1;
  }
}
