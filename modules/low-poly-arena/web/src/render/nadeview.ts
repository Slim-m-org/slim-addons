import { Group, Mesh, type MeshStandardMaterial } from 'three';
import { FUSE_MS } from '../grenades.ts';
import { DRAW_S, RELEASE_S, THROW_S, type HandPhase } from '../grenadehand.ts';
import { clamp } from '../../../../../web-shared/src/util.ts';
import { nadeParts } from './nade.ts';

export interface NadeVm { phase: HandPhase; t: number; cook: number }

type V3 = [number, number, number];

const LOW_R: V3 = [0.22, -0.42, -0.22];
const HOLD_R: V3 = [0.15, -0.15, -0.4];
const BACK_R: V3 = [0.26, -0.02, -0.1];
const FWD_R: V3 = [0.07, -0.05, -0.66];
const END_R: V3 = [-0.02, -0.38, -0.6];
const LOW_L: V3 = [-0.24, -0.42, -0.26];
const PIN_L: V3 = [0.1, -0.15, -0.4];
const PULL_L: V3 = [-0.06, -0.17, -0.36];
const REST_L: V3 = [-0.22, -0.34, -0.32];

const ease = (t: number): number => {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
};
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// The grenade in the player's hands: the pin comes out, the hand holds it, and the arm throws it.
export class NadeView {
  readonly group = new Group();
  private readonly nade: Group;
  private readonly lever: Mesh;
  private readonly pin: Mesh;
  // 1 while the hands hold the view, easing out so that the gun does not pop.
  blend = 0;

  constructor(private readonly right: Group, private readonly left: Group, mat: MeshStandardMaterial, scale: number) {
    const parts = nadeParts();
    this.nade = new Group();
    this.nade.add(new Mesh(parts.body, mat));
    this.lever = new Mesh(parts.lever, mat);
    this.nade.add(this.lever);
    this.pin = new Mesh(parts.pin, mat);
    this.nade.scale.setScalar(1.5);
    this.right.scale.setScalar(scale);
    this.left.scale.setScalar(scale);
    this.group.add(this.right, this.left, this.nade, this.pin);
    this.group.visible = false;
  }

  update(dt: number, s: NadeVm | undefined, time: number): void {
    const on = !!s && s.phase !== 'idle';
    this.blend += ((on ? 1 : 0) - this.blend) * Math.min(1, dt * 10);
    this.group.visible = on;
    if (!s || !on) return;
    let r = HOLD_R;
    let l = REST_L;
    let pinAt: V3 | null = null;
    let shake = 0;
    let leverOn = true;
    let showNade = true;
    if (s.phase === 'draw') {
      const u = clamp(s.t / DRAW_S, 0, 1);
      r = mix(LOW_R, HOLD_R, ease(u));
      l = u < 0.55 ? mix(LOW_L, PIN_L, ease(u / 0.55)) : mix(PIN_L, PULL_L, ease((u - 0.55) / 0.45));
      pinAt = u < 0.55 ? mix(LOW_L, PIN_L, ease(u / 0.55)) : l;
    } else if (s.phase === 'cook') {
      l = mix(PULL_L, REST_L, ease((s.cook / 1000 - DRAW_S) / 0.25));
      shake = 0.0015 + 0.006 * clamp(s.cook / FUSE_MS, 0, 1) ** 2;
    } else {
      const t = s.t;
      leverOn = false;
      showNade = t < RELEASE_S;
      l = mix(REST_L, LOW_L, ease(t / 0.2));
      if (t < 0.1) r = mix(HOLD_R, BACK_R, ease(t / 0.1));
      else if (t < RELEASE_S) r = mix(BACK_R, FWD_R, ease((t - 0.1) / (RELEASE_S - 0.1)));
      else r = mix(FWD_R, END_R, ease((t - RELEASE_S) / (THROW_S - RELEASE_S)));
    }
    const wob = (k: number): number => Math.sin(time * 61 + k) * shake;
    this.right.position.set(r[0] + wob(0), r[1] + wob(1), r[2]);
    this.left.position.set(l[0], l[1], l[2]);
    this.right.rotation.set(s.phase === 'throw' ? (s.t < RELEASE_S ? 0.5 : -0.4) : 0.2, 0, 0);
    this.nade.visible = showNade;
    this.nade.position.set(r[0] + wob(0) - 0.004, r[1] + wob(1) + 0.05, r[2] - 0.02);
    this.nade.rotation.set(0.3, 0.4, 0);
    this.lever.visible = leverOn;
    this.pin.visible = pinAt !== null;
    if (pinAt) this.pin.position.set(pinAt[0] + 0.02, pinAt[1] + 0.02, pinAt[2] - 0.03);
  }
}
