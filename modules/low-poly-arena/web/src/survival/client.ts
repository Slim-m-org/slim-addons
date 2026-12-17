import type { Audio3 } from '../audio.ts';
import type { ViewEnt } from '../interp.ts';
import type { Renderer3D } from '../render/scene3d.ts';
import type { Session } from '../session.ts';
import { rayFoe, ST_DYING, type FoePose } from './foes.ts';
import { SurvivalHud } from './hud.ts';
import { SURVIVAL_MAP } from './layout.ts';
import type { FoeView, SvEvent } from './mirror.ts';

// What the survival mode needs from the page each frame, kept out of main.ts: foes to the renderer, sounds for what happened, the HUD.
export class SurvivalClient {
  private readonly hud = new SurvivalHud();
  private foes: FoeView[] = [];

  constructor(private readonly session: Session, private readonly audio: Audio3) {}

  get active(): boolean {
    return this.session.world.id === SURVIVAL_MAP;
  }

  // The foe a shot would touch first within `limit`, so the page can draw the tracer ending on it.
  hit(o: number[], d: number[], limit: number): number | null {
    let best = limit;
    let found = false;
    for (const f of this.foes) {
      if (f.state === ST_DYING) continue;
      const pose: FoePose = { x: f.x, y: f.y, z: f.z, yaw: f.yaw, state: f.state };
      const r = rayFoe(o[0], o[1], o[2], d[0], d[1], d[2], f.kind, pose);
      if (r && r.t < best) {
        best = r.t;
        found = true;
      }
    }
    return found ? best : null;
  }

  frame(r: Renderer3D, views: ViewEnt[], secondsLeft: number): void {
    if (!this.active) {
      this.foes = [];
      this.hud.hide();
      r.setFoes([]);
      return;
    }
    const s = this.session;
    this.foes = s.foes();
    r.setFoes(this.foes);
    for (const e of s.sv.drain()) this.sound(e);
    const me = s.me;
    const where = (slot: number): { x: number; y: number; z: number } | null => {
      if (slot === s.mySlot) return { x: me.body.x, y: me.body.y, z: me.body.z };
      const v = views.find((q) => q.slot === slot);
      return v ? { x: v.x, y: v.y, z: v.z } : null;
    };
    const flat = (slot: number): { x: number; z: number } | null => where(slot);
    this.hud.update({
      mirror: s.sv,
      slot: s.mySlot,
      name: (slot) => s.nameOf(slot),
      where,
      project: (x, y, z) => r.project(x, y, z),
      prompt: me.placed && me.alive ? s.sv.prompt(me.body.x, me.body.z, s.mySlot, flat, (slot) => s.nameOf(slot)) : null,
      summaryLeftSec: secondsLeft,
    });
  }

  private sound(e: SvEvent): void {
    const a = this.audio;
    if (e.k === 'board') a.own(e.up ? 'sv-set' : 'sv-rip', e.up ? 0.4 : 0.55);
    else if (e.k === 'door') a.own('sv-door', 0.6);
    else if (e.k === 'wave') a.own('sv-horn', 0.55);
    else if (e.k === 'down') a.own('sv-down', 0.5);
    else if (e.k === 'up') a.own('sv-up', 0.45);
    else if (e.k === 'foe') {
      const at: [number, number, number] = [e.x, e.y, e.z];
      const name = e.what === 'windup' ? 'sv-growl' : e.what === 'strike' ? 'sv-strike' : e.what === 'die' ? 'sv-shatter' : 'sv-climb';
      a.play(name, { at, gain: e.what === 'die' ? 0.6 : 0.5, near: 4, echo: 0.2, rate: e.kind === 1 ? 1.5 : e.kind === 2 ? 0.7 : 1 });
    }
  }
}

