import { AdditiveBlending, CylinderGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry } from 'three';
import { STEAM, STRIKE_NONE, STRIKE_ON_MS, STRIKE_WIDEN, steamAt, strikeState } from '../survival/layout.ts';

const PUFFS = 6;
const CYCLE_MS = 360000;

interface Vent { group: Group; ring: Mesh; column: Mesh; puffs: Mesh[]; ringMat: MeshBasicMaterial; steamMat: MeshBasicMaterial; puffMat: MeshBasicMaterial; disc: Mesh; was: 'on' | 'warn' | 'off' }

// The cracked main: an amber ring a second before it vents, then a column of white steam that rolls up and thins out.
export class SteamFx {
  readonly group = new Group();
  private readonly vents: Vent[] = [];
  private clockMs = 0;
  // Milliseconds until the clock strikes, counted down locally between frames; null when no strike is due.
  private strike: number | null = null;
  // Called with a vent's index when it starts to warn and when it starts to vent.
  onChange: (index: number, now: 'on' | 'warn' | 'off') => void = () => {};

  constructor() {
    for (const s of STEAM) {
      const ringMat = new MeshBasicMaterial({ color: 0xffb25c, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false });
      const steamMat = new MeshBasicMaterial({ color: 0xc9d2de, transparent: true, opacity: 0, depthWrite: false });
      const puffMat = new MeshBasicMaterial({ color: 0xc9d2de, transparent: true, opacity: 0, depthWrite: false });
      const disc = new Mesh(new RingGeometry(0.01, s.r, 36).rotateX(-Math.PI / 2), ringMat.clone());
      disc.position.y = 0.05;
      const ring = new Mesh(new RingGeometry(s.r - 0.3, s.r, 36).rotateX(-Math.PI / 2), ringMat);
      ring.position.y = 0.07;
      const column = new Mesh(new CylinderGeometry(s.r * 0.55, s.r * 0.9, 3.4, 18, 1, true), steamMat);
      column.position.y = 1.7;
      const puffs: Mesh[] = [];
      const group = new Group();
      group.position.set(s.x, 0, s.z);
      group.add(disc, ring, column);
      for (let i = 0; i < PUFFS; i++) {
        const puff = new Mesh(new SphereGeometry(0.7, 8, 6), puffMat);
        puffs.push(puff);
        group.add(puff);
      }
      group.visible = false;
      this.group.add(group);
      this.vents.push({ group, ring, column, puffs, ringMat, steamMat, puffMat, disc, was: 'off' });
    }
  }

  // The host clock in tenths of a second: a page that drifted a quarter second from it snaps back.
  sync(tenths: number): void {
    const to = tenths * 100;
    const gap = ((this.clockMs - to + CYCLE_MS * 1.5) % CYCLE_MS) - CYCLE_MS / 2;
    if (Math.abs(gap) > 250) this.clockMs = to;
  }

  // The host's count of tenths of a second to the strike, or STRIKE_NONE.
  setStrike(tenths: number): void {
    if (tenths >= STRIKE_NONE) {
      this.strike = null;
      return;
    }
    const to = tenths * 100;
    if (this.strike === null || Math.abs(this.strike - to) > 300) this.strike = to;
  }

  update(dt: number): void {
    this.clockMs = (this.clockMs + dt * 1000) % CYCLE_MS;
    if (this.strike !== null) this.strike -= dt * 1000;
    const struck = this.strike !== null ? strikeState(this.strike) : 'off';
    STEAM.forEach((s, i) => {
      const v = this.vents[i];
      const now = struck !== 'off' ? struck : steamAt(s, this.clockMs);
      if (now !== v.was) this.onChange(i, now);
      v.was = now;
      v.group.visible = now !== 'off';
      if (now === 'off') return;
      const phase = (this.clockMs / 1000 + s.offset) % s.every;
      const on = now === 'on';
      const widen = struck === 'off' ? 1 : STRIKE_WIDEN;
      v.ring.scale.setScalar(widen);
      v.ringMat.opacity = on ? 0.8 : 0.45 + 0.3 * Math.sin(this.clockMs / 60);
      v.disc.scale.setScalar(widen);
      (v.disc.material as MeshBasicMaterial).opacity = on ? 0.16 : 0.07 + 0.05 * Math.sin(this.clockMs / 60);
      const elapsed = struck === 'on' && this.strike !== null ? -this.strike : phase;
      const length = struck === 'on' ? STRIKE_ON_MS : s.on;
      const k = on ? Math.max(0, Math.min(1, elapsed / 250) * Math.min(1, (length - elapsed) / 500 + 0.2)) : 0;
      v.steamMat.opacity = 0.09 * k;
      v.puffMat.opacity = 0.07 * k;
      v.column.visible = on;
      v.column.scale.set(1, Math.max(0.01, k), 1);
      v.column.position.y = 1.7 * Math.max(0.01, k);
      v.puffs.forEach((p, j) => {
        p.visible = on;
        const t = ((this.clockMs / 1000) * 0.9 + j / PUFFS) % 1;
        p.position.set(Math.sin(j * 2.4 + t * 3) * s.r * 0.45 * t, 0.3 + t * 3.6, Math.cos(j * 2.4 + t * 3) * s.r * 0.45 * t);
        p.scale.setScalar(0.5 + t * 1.5);
      });
    });
  }
}
