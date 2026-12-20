import type { Audio3 } from '../audio.ts';
import type { ViewEnt } from '../interp.ts';
import type { Renderer3D } from '../render/scene3d.ts';
import type { Session } from '../session.ts';
import { BUFFS } from './buffs.ts';
import { Atmosphere } from '../sound/atmosphere.ts';
import { tramDing, toll } from '../sound/cues.ts';
import { Horde } from '../sound/horde.ts';
import { surfaceAt } from '../surfaces.ts';
import { hitFoe } from './foehit.ts';
import { CAST_CALL, CAST_LANE, CAST_RUSH, CAST_WAIL, KIND_BLISTER, KIND_BOSS, ST_DYING, type FoePose } from './foes.ts';
import { SurvivalHud } from './hud.ts';
import { DOORS, GARAGE, STEAM, STRIKE_NONE, bossName, exitGateName, exitName, isSurvivalMap, strikeState } from './layout.ts';
import type { FoeView, SvEvent } from './mirror.ts';
import { SPECIAL_BLACKOUT, SPECIAL_NAMES, specialRule, SPECIAL_RUSH, SPECIAL_WHITEOUT } from './waves.ts';

// What the survival mode needs from the page each frame, kept out of main.ts: foes to the renderer, sounds for what happened, the HUD.
export class SurvivalClient {
  private readonly hud = new SurvivalHud();
  private foes: FoeView[] = [];

  private readonly horde: Horde;
  private readonly atmosphere: Atmosphere;
  private lastFrame = 0;
  private wasActive = false;

  constructor(private readonly session: Session, private readonly audio: Audio3) {
    this.horde = new Horde(audio, (x, y, z) => surfaceAt(session.world, x, y - 0.01, z));
    this.atmosphere = new Atmosphere(audio);
  }

  // A vent hisses a moment before it vents, and roars as it does; both are heard from where it is.
  private steamChanged(index: number, now: 'on' | 'warn' | 'off'): void {
    const s = STEAM[index];
    if (!s || now === 'off') return;
    this.audio.play('sv-steam', { at: [s.x, 0.6, s.z], gain: now === 'on' ? 1 : 0.35, near: 9, echo: 0.3, rate: now === 'on' ? 1 : 1.35 });
  }

  private struck: 'on' | 'warn' | 'off' = 'off';

  // The bell: a toll and a warning as the clock is about to strike, and a second toll as the whole square vents.
  private watchStrike(tenths: number): void {
    const now = tenths >= STRIKE_NONE ? 'off' : strikeState(tenths * 100);
    if (now === this.struck) return;
    this.struck = now;
    if (now === 'off') return;
    if (now === 'on') toll([0, 12, 0]);
    else this.audio.play('sv-horn', { at: [0, 12, 0], gain: 1.2, near: 40, echo: 0.8, rate: 0.7 });
    if (now === 'warn') this.hud.banner('THE CLOCK STRIKES', 'the whole square vents in three seconds: get off the grates, or lead them on', 0xffb25c);
  }

  get active(): boolean {
    return isSurvivalMap(this.session.world.id);
  }

  // The foe a shot would touch first within `limit`, so the page can draw the tracer ending on it.
  hit(o: number[], d: number[], limit: number): number | null {
    let best = limit;
    let found = false;
    for (const f of this.foes) {
      if (f.state === ST_DYING) continue;
      const pose: FoePose = { x: f.x, y: f.y, z: f.z, yaw: f.yaw, state: f.state };
      const r = hitFoe(o[0], o[1], o[2], d[0], d[1], d[2], f.kind, pose);
      if (r && r.t < best) {
        best = r.t;
        found = true;
      }
    }
    return found ? best : null;
  }

  frame(r: Renderer3D, views: ViewEnt[], secondsLeft: number, pad = false): void {
    if (!this.active) {
      if (this.wasActive) this.audio.endBeds();
      this.wasActive = false;
      this.foes = [];
      this.hud.hide();
      r.setFoes([]);
      return;
    }
    const s = this.session;
    this.foes = s.foes();
    this.wasActive = true;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.horde.update(this.foes, dt);
    this.atmosphere.update(s.sv.frame?.wave ?? 0, this.foes, dt);
    r.setFoes(this.foes, s.sv.frame?.drops ?? [], s.sv.frame?.special ?? 0, s.sv.frame?.traps ?? [], s.sv.frame?.exit ?? 0);
    r.setLamp(s.sv.frame?.power ?? 0, (s.sv.frame?.beam ?? 0) / 100);
    r.setSteam(s.sv.frame?.steam ?? 0, s.sv.frame?.strike ?? STRIKE_NONE, (i, now) => this.steamChanged(i, now));
    this.watchStrike(s.sv.frame?.strike ?? STRIKE_NONE);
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
      prompt: me.placed && me.alive ? s.sv.prompt(me.body.x, me.body.z, me.body.y, s.mySlot, flat, (slot) => s.nameOf(slot), me.weapon) : null,
      held: me.weapon,
      summaryLeftSec: secondsLeft,
      pad,
    });
  }

  private announce(wave: number, special: number, boss: boolean): void {
    const a = this.audio;
    if (boss) {
      toll();
      a.play('zm-brute', { gain: 1.1, rate: 0.55, echo: 1, delay: 0.4, exact: true });
      this.hud.banner(`WAVE ${wave}`, `${bossName()} comes. Watch the floor.`, 0xff5a2a);
    } else if (special === SPECIAL_WHITEOUT) {
      a.own('sv-whiteout', 0.6);
      this.hud.banner(`WAVE ${wave}: ${SPECIAL_NAMES[special]}`, specialRule(special), 0xcfe6ff);
    } else if (special === SPECIAL_BLACKOUT) {
      a.own('sv-blackout', 0.7);
      this.hud.banner(`WAVE ${wave}: ${SPECIAL_NAMES[special]}`, specialRule(special), 0x8a9bb5);
    } else if (special === SPECIAL_RUSH) {
      a.own('sv-rush', 0.7);
      this.hud.banner(`WAVE ${wave}: ${SPECIAL_NAMES[special]}`, specialRule(special), 0xff7a5a);
    } else a.own('sv-horn', 0.55);
  }

  private sound(e: SvEvent): void {
    const a = this.audio;
    if (e.k === 'board') a.own(e.up ? 'sv-set' : 'sv-rip', e.up ? 0.4 : 0.55);
    else if (e.k === 'door') {
      a.own('sv-door', 0.6);
      if (DOORS[e.id].auto === true && DOORS[e.id].cost === 0 && e.id !== GARAGE) return;
      this.hud.banner(`${DOORS[e.id].label} opened`, 'more of the town is yours, and more ways in for them', 0xffd36a);
    } else if (e.k === 'clear') {
      a.own('sv-horn', 0.3, 1.3);
      this.hud.banner(`WAVE ${e.wave} CLEARED`, 'repair, spend, move on', 0x9dffb0);
    } else if (e.k === 'earn') this.hud.pop(`+${e.amount}`, 0xffd36a);
    else if (e.k === 'break') {
      a.play('sv-shatter', { at: [e.x, e.y, e.z], gain: 0.6, near: 8, echo: 0.2, rate: 0.8 });
      this.hud.pop(e.stage === 1 ? 'PLATE BROKEN' : 'ARMOUR GONE', 0x9fd3e8);
    }
    else if (e.k === 'wave') this.announce(e.wave, e.special, e.boss);
    else if (e.k === 'gift') {
      a.own('sv-gift', 0.55);
      this.hud.banner(BUFFS[e.type].name, BUFFS[e.type].text, BUFFS[e.type].color);
    } else if (e.k === 'drop') a.play('sv-drop', { at: [e.x, 1, e.z], gain: 0.5, near: 8, echo: 0.2 });
    else if (e.k === 'wind') a.own('sv-wind', 0.6);
    else if (e.k === 'card') a.own('sv-card', 0.5);
    else if (e.k === 'trap') a.own('sv-steam', 0.55);
    else if (e.k === 'exit') {
      tramDing();
      this.hud.banner(`THE ${exitName().toUpperCase()} IS HERE`, `Everyone to the pad past the ${exitGateName()}, or stay for the endless night`, 0x9dffb0);
    }
    else if (e.k === 'forge') a.own('sv-forge', 0.6);
    else if (e.k === 'bought') a.own('sv-buy', 0.5);
    else if (e.k === 'down') {
      a.own('sv-down', 0.5);
      const mine = e.slot === this.session.mySlot;
      if (!mine) this.hud.banner(`${this.session.nameOf(e.slot)} IS DOWN`, 'get to them and hold use', 0xff6a5a);
    } else if (e.k === 'up') {
      a.own('sv-up', 0.45);
      this.hud.banner(e.slot === this.session.mySlot ? 'BACK ON YOUR FEET' : `${this.session.nameOf(e.slot)} IS BACK UP`, 'keep moving', 0x9dffb0);
    }
    else if (e.k === 'foe') {
      const at: [number, number, number] = [e.x, e.y, e.z];
      if (e.what === 'cast') {
        const loud = e.kind === KIND_BOSS ? 0.8 : 0.55;
        const cue = e.cast === CAST_LANE ? 'sv-warn' : e.cast === CAST_CALL ? 'sv-call' : e.cast === CAST_RUSH ? 'sv-rush' : e.cast === CAST_WAIL ? 'sv-wail' : 'sv-slam';
        a.play(cue, { at, gain: loud, near: e.kind === KIND_BOSS ? 14 : 8, echo: 0.2 });
        return;
      }
      if (e.what === 'die') {
        this.horde.died(e.kind, at);
        if (e.kind === KIND_BLISTER) a.play('sv-burst', { at, gain: 0.7, near: 4, echo: 0.2 });
        return;
      }
      const name = e.what === 'windup' ? (e.kind === KIND_BLISTER ? 'sv-burst' : 'sv-growl') : e.what === 'strike' ? 'sv-strike' : e.what === 'drop' ? 'sv-thud' : 'sv-climb';
      const voiced = e.what === 'windup' && e.kind !== KIND_BLISTER;
      a.play(name, { at, gain: 0.7, near: 4, echo: 0.2, rate: e.kind === 1 ? 1.3 : e.kind === 2 ? 0.75 : 1, bus: voiced ? 'voices' : undefined });
    }
  }
}

