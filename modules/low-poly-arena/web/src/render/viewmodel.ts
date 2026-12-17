import {
  AdditiveBlending, BoxGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, OctahedronGeometry,
  PerspectiveCamera, Scene, Vector3,
} from 'three';
import { GeoBuilder } from './geo.ts';
import { clamp } from '../util.ts';

export interface VmState {
  speed: number;
  onGround: boolean;
  weapon: number;
  reloadFrac: number;
  dyaw: number;
  dpitch: number;
  alive: boolean;
  sprinting: boolean;
  aim: number;
}

function rifle(): Group {
  const g = new GeoBuilder();
  g.box(-0.03, -0.045, -0.31, 0.03, 0.045, 0.11, 0x7480a6);
  g.box(-0.02, -0.01, -0.36, 0.02, 0.03, -0.31, 0x9aa4c6);
  g.box(-0.012, 0.0, -0.74, 0.012, 0.025, -0.36, 0x2a2e40);
  g.box(-0.028, -0.02, -0.52, 0.028, 0.03, -0.34, 0xd9823b);
  g.box(-0.022, -0.04, 0.11, 0.022, 0.05, 0.34, 0x4a5272);
  g.box(-0.02, -0.17, -0.12, 0.02, -0.045, -0.04, 0x1b1e2b);
  g.box(-0.012, 0.045, -0.22, 0.012, 0.075, -0.17, 0x1b1e2b);
  g.box(-0.012, 0.045, -0.02, 0.012, 0.07, 0.02, 0x1b1e2b);
  g.box(-0.018, -0.1, -0.02, 0.018, -0.045, 0.06, 0x3b4258);
  g.box(-0.035, -0.012, -0.34, 0.035, 0.012, -0.31, 0x3fe0c0);
  const grp = new Group();
  grp.add(new Mesh(g.build(), new MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  return grp;
}

function shotgun(): Group {
  const g = new GeoBuilder();
  g.box(-0.032, -0.05, -0.22, 0.032, 0.05, 0.12, 0x5a4636);
  g.box(-0.016, 0.0, -0.92, 0.016, 0.034, -0.22, 0x22252f);
  g.box(-0.014, -0.032, -0.84, 0.014, -0.002, -0.3, 0x22252f);
  g.box(-0.03, -0.046, -0.5, 0.03, 0.0, -0.34, 0x8a6a4a);
  g.box(-0.024, -0.05, 0.12, 0.024, 0.045, 0.38, 0x7a5a3e);
  g.box(-0.012, 0.034, -0.9, 0.012, 0.05, -0.88, 0xe8c34d);
  g.box(-0.036, 0.0, -0.24, 0.036, 0.03, -0.14, 0xd9823b);
  const grp = new Group();
  grp.add(new Mesh(g.build(), new MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  return grp;
}

function sniper(): Group {
  const g = new GeoBuilder();
  g.box(-0.028, -0.045, -0.3, 0.028, 0.035, 0.12, 0x4d5a42);
  g.box(-0.024, -0.055, 0.12, 0.024, 0.03, 0.42, 0x4d5a42);
  g.box(-0.026, -0.03, 0.18, 0.026, 0.05, 0.34, 0x39432f);
  g.box(-0.024, -0.035, -0.58, 0.024, 0.012, -0.3, 0x3f4a36);
  g.box(-0.011, 0.0, -1.12, 0.011, 0.022, -0.3, 0x22252f);
  g.box(-0.019, -0.008, -1.22, 0.019, 0.03, -1.1, 0x1a1c25);
  g.box(-0.018, -0.12, -0.14, 0.018, -0.045, -0.04, 0x1b1e2b);
  g.box(-0.018, -0.14, 0.03, 0.018, -0.045, 0.1, 0x2b3124);
  g.box(-0.02, 0.06, -0.24, 0.02, 0.1, 0.1, 0x191b24);
  g.box(-0.029, 0.052, -0.34, 0.029, 0.11, -0.24, 0x191b24);
  g.box(-0.025, 0.055, 0.1, 0.025, 0.106, 0.15, 0x191b24);
  g.box(-0.022, 0.059, -0.344, 0.022, 0.103, -0.34, 0x6fc3e8);
  for (const z of [-0.16, 0.03]) g.box(-0.012, 0.03, z, 0.012, 0.064, z + 0.03, 0x2a2e3a);
  g.box(0.028, 0.0, 0.03, 0.07, 0.014, 0.05, 0x9aa0ad);
  const grp = new Group();
  grp.add(new Mesh(g.build(), new MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  return grp;
}

const FLASH_Z = [-0.8, -0.98, -1.26];

export class ViewModel {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(58, 1, 0.01, 10);
  private readonly holder = new Group();
  private readonly guns: Group[];
  private readonly flash: Mesh;
  private readonly arms: Group;
  private t = 0;
  private kickZ = 0;
  private kickP = 0;
  private flashLeft = 0;
  private swayX = 0;
  private swayY = 0;
  private raise = 1;
  private lastWeapon = 0;

  constructor() {
    this.scene.add(new HemisphereLight(0xdcecff, 0x8a7a66, 2.3));
    const sun = new DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(1.5, 2, 1);
    this.scene.add(sun);
    this.guns = [rifle(), shotgun(), sniper()];
    for (const gun of this.guns) gun.position.set(0.015, -0.01, 0);
    this.holder.add(...this.guns);
    this.arms = new Group();
    const sleeve = new MeshLambertMaterial({ color: 0x3a4466, flatShading: true });
    const glove = new MeshLambertMaterial({ color: 0x20243a, flatShading: true });
    const limb = (from: [number, number, number], to: [number, number, number], t: number, mat: MeshLambertMaterial): Mesh => {
      const a = new Vector3(...from);
      const b = new Vector3(...to);
      const m = new Mesh(new BoxGeometry(t, t, a.distanceTo(b)), mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.lookAt(b);
      return m;
    };
    this.arms.add(
      limb([0.12, -0.42, 0.5], [0.012, -0.11, 0.02], 0.085, sleeve),
      limb([0.012, -0.095, 0.045], [0.012, -0.07, -0.02], 0.07, glove),
      limb([-0.3, -0.45, 0.25], [-0.03, -0.075, -0.3], 0.085, sleeve),
      limb([-0.03, -0.07, -0.26], [-0.03, -0.06, -0.36], 0.07, glove),
    );
    this.holder.add(this.arms);
    this.flash = new Mesh(new OctahedronGeometry(0.07, 0), new MeshBasicMaterial({ color: 0xffd36a, blending: AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.visible = false;
    this.holder.add(this.flash);
    this.holder.scale.setScalar(0.42);
    this.holder.position.set(0.13, -0.12, -0.27);
    this.scene.add(this.holder);
    this.selectGun(0);
  }

  private selectGun(w: number): void {
    this.guns.forEach((g, i) => (g.visible = i === w));
    this.flash.position.set(0.015, 0.012, FLASH_Z[w]);
  }

  kick(weapon: number): void {
    this.kickZ = weapon === 0 ? 0.035 : 0.12;
    this.kickP = weapon === 0 ? 0.02 : 0.09;
    this.flashLeft = 0.045;
  }

  update(dt: number, s: VmState): void {
    this.t += dt;
    if (s.weapon !== this.lastWeapon) {
      this.lastWeapon = s.weapon;
      this.raise = 0;
      this.selectGun(s.weapon);
    }
    this.raise = Math.min(1, this.raise + dt * 4);
    this.kickZ *= Math.exp(-14 * dt);
    this.kickP *= Math.exp(-12 * dt);
    this.flashLeft -= dt;
    this.flash.visible = this.flashLeft > 0 && s.alive;
    this.flash.scale.setScalar(0.8 + Math.random() * 0.7);
    this.flash.rotation.z = Math.random() * 3;
    const steady = 1 - s.aim * 0.85;
    const moving = steady * clamp(s.speed / 6, 0, 1.3) * (s.onGround ? 1 : 0.15);
    const bobT = this.t * (s.sprinting ? 12 : 9);
    this.swayX += (clamp(-s.dyaw * 1.5, -0.05, 0.05) - this.swayX) * Math.min(1, dt * 10);
    this.swayY += (clamp(s.dpitch * 1.5, -0.04, 0.04) - this.swayY) * Math.min(1, dt * 10);
    const reload = s.reloadFrac > 0 ? Math.sin(s.reloadFrac * Math.PI) : 0;
    const sprintTilt = s.sprinting ? 0.5 : 0;
    this.holder.position.set(
      0.13 - s.aim * 0.136 + Math.cos(bobT * 0.5) * 0.01 * moving + this.swayX,
      -0.12 + s.aim * 0.076 + Math.abs(Math.sin(bobT * 0.5)) * 0.012 * moving + this.swayY - (1 - this.raise) * 0.3 - reload * 0.16 - sprintTilt * 0.03,
      -0.27 + this.kickZ,
    );
    this.holder.rotation.set(0.05 + this.kickP - reload * 0.55 + sprintTilt * 0.2, 0.05 * (1 - s.aim) + sprintTilt * -0.35 + reload * 0.2, reload * 0.25);
  }

  resize(aspect: number, fov: number): void {
    this.camera.aspect = aspect;
    this.camera.fov = clamp(fov * 0.76, 40, 75);
    this.camera.updateProjectionMatrix();
  }

  setVisible(v: boolean): void {
    this.holder.visible = v;
  }
}
