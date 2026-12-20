import {
  AmbientLight, BackSide, BufferAttribute, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, SphereGeometry, Vector3, WebGLRenderer,
} from 'three';
import type { KartView } from '../session.ts';
import type { PodRec } from '../wire.ts';
import { LEGACY_TOP_SPEED } from '../kart.ts';
import { Track, type Near } from '../track.ts';
import type { TrackDef } from '../trackdefs.ts';
import { nearCamera, wrapAngle } from '../util.ts';
import { clamp } from '../../../../../web-shared/src/util.ts';
import { Decor } from './decor.ts';
import { Particles } from './fx.ts';
import { WindLines } from './wind.ts';
import { KartMesh } from './kartmesh.ts';
import { PodLayer } from './pods.ts';
import { SlickLayer, type SlickSpot } from './slicks.ts';
import { chaseYaw } from './chaseyaw.ts';
import { surfaceAt, type Surface } from './surface.ts';
import { Terrain } from './terrain.ts';
import { TrackMesh } from './trackmesh.ts';

export interface QualityLevel { ratio: number; aa: boolean }
export const QUALITY: QualityLevel[] = [{ ratio: 0.6, aa: false }, { ratio: 0.85, aa: false }, { ratio: 1, aa: true }, { ratio: 1.5, aa: true }];

interface Look { top: number; horizon: number; fogNear: number; fogFar: number; sun: number; sunPos: [number, number, number]; hemiSky: number; hemiGround: number; sunPower: number }
const LOOKS: Record<string, Look> = {
  cliff: { top: 0x3f7fd0, horizon: 0xf0dcc6, fogNear: 260, fogFar: 2100, sun: 0xfff0d2, sunPos: [-300, 520, 220], hemiSky: 0xd4e4ff, hemiGround: 0x8a7a5c, sunPower: 1.55 },
  dunes: { top: 0x5a7fc4, horizon: 0xf5c698, fogNear: 240, fogFar: 1900, sun: 0xffd6a0, sunPos: [-420, 300, 320], hemiSky: 0xffe2c4, hemiGround: 0xa5764a, sunPower: 1.6 },
  harbour: { top: 0x2d84e0, horizon: 0xd7edf8, fogNear: 320, fogFar: 2300, sun: 0xfff6e8, sunPos: [260, 560, -180], hemiSky: 0xe3f3ff, hemiGround: 0x9a9a8a, sunPower: 1.45 },
};

export type CamMode = 'chase' | 'orbit' | 'fly' | 'watch';

// The 3D world: sky, light, the track and its landscape, every kart, particles and the camera.
export class Scene3D {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(68, 1, 0.5, 4200);
  readonly fx = new Particles();
  track: Track | null = null;
  terrain: Terrain | null = null;
  private trackMesh: TrackMesh | null = null;
  private decor: Decor | null = null;
  private world: { dispose(): void } | null = null;
  private readonly sky: Mesh;
  private readonly sun = new DirectionalLight(0xffffff, 1.5);
  private readonly hemi = new HemisphereLight(0xffffff, 0x888888, 0.9);
  private readonly karts = new Map<number, KartMesh>();
  private readonly surf: Surface = { y: 0, yaw: 0, pitch: 0 };
  private readonly surfNear = {} as Near;
  private readonly slicks = new SlickLayer((x, z, out) => surfaceAt(this.track, (a, b) => this.terrain?.heightAt(a, b) ?? 0, x, z, out, this.surfNear));
  // The room's top speed, set by the page each frame from what the host decided.
  top = LEGACY_TOP_SPEED;
  readonly podLayer = new PodLayer((x, z) => this.groundAt(x, z));
  private podList: readonly PodRec[] = [];
  private podAge = 0;
  private camYaw = 0;
  private camPos = new Vector3();
  private fov = 68;
  private shake = 0;
  private readonly wind = new WindLines();
  private time = 0;
  private readonly v = new Vector3();
  private lastDef = -1;
  private width = 1;
  private height = 1;
  private quality = 2;

  constructor(readonly canvas: HTMLCanvasElement, quality: number) {
    this.quality = quality;
    this.renderer = new WebGLRenderer({ canvas, antialias: QUALITY[quality].aa, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x9ec6ee);
    const geo = new SphereGeometry(3000, 18, 12);
    const col = new Float32Array(geo.attributes.position.count * 3);
    geo.setAttribute('color', new BufferAttribute(col, 3));
    this.sky = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }));
    this.sky.renderOrder = -1;
    this.scene.add(this.sky, this.sun, this.hemi, new AmbientLight(0xffffff, 0.12), this.fx.glow.points, this.fx.soft.points, this.slicks.group, this.podLayer.group);
    this.scene.add(this.sun.target, this.camera);
    this.camera.add(this.wind.lines);
  }

  setSlicks(spots: readonly SlickSpot[]): void {
    this.slicks.set(spots);
  }

  setPods(pods: readonly PodRec[], age: number, mySlot: number): void {
    this.podList = pods;
    this.podAge = age;
    this.podLayer.set(pods, age, mySlot);
  }

  setQuality(q: number): void {
    this.quality = clamp(q, 0, QUALITY.length - 1);
    this.resize(this.width, this.height);
  }

  resize(w: number, h: number): void {
    this.width = w;
    this.height = h;
    const dpr = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
    const ratio = Math.min(dpr, QUALITY[this.quality].ratio) || 1;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.fx.scale(h * ratio);
  }

  setTrack(def: TrackDef, track: Track): void {
    if (this.lastDef === def.id && this.track === track) return;
    this.lastDef = def.id;
    if (this.trackMesh) this.scene.remove(this.trackMesh.group);
    if (this.decor) this.scene.remove(this.decor.group);
    if (this.terrain) this.scene.remove(this.terrain.mesh);
    this.track = track;
    this.slicks.set([]);
    this.terrain = new Terrain(track, def);
    this.trackMesh = new TrackMesh(track, def);
    this.decor = new Decor(track, def, this.terrain);
    this.scene.add(this.terrain.mesh, this.trackMesh.group, this.decor.group);
    const look = LOOKS[def.theme];
    const top = new Color(look.top);
    const hor = new Color(look.horizon);
    const pos = this.sky.geometry.attributes.position;
    const col = this.sky.geometry.attributes.color as BufferAttribute;
    const c = new Color();
    for (let i = 0; i < pos.count; i++) {
      const t = clamp(pos.getY(i) / 3000, 0, 1);
      c.copy(hor).lerp(top, Math.pow(t, 0.55));
      if (pos.getY(i) < 0) c.copy(hor).multiplyScalar(0.92);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
    this.scene.fog = new Fog(look.horizon, look.fogNear, look.fogFar);
    this.renderer.setClearColor(look.horizon);
    this.sun.color.set(look.sun);
    this.sun.intensity = look.sunPower;
    this.sun.position.set(...look.sunPos);
    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
  }

  // The height of whatever a thing lying at this point rests on: the road where there is one, else the terrain.
  groundAt(x: number, z: number): number {
    return surfaceAt(this.track, (a, b) => this.terrain?.heightAt(a, b) ?? 0, x, z, this.surf, this.surfNear).y;
  }

  kick(amount: number): void {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  // Poses every kart from its view, and creates or drops models as the field changes.
  setKarts(views: KartView[]): void {
    const live = new Set<number>();
    for (const v of views) {
      live.add(v.slot);
      let k = this.karts.get(v.slot);
      if (!k) {
        k = new KartMesh();
        this.karts.set(v.slot, k);
        this.scene.add(k.group);
      }
      k.update(v, this.time, v.y - 0.05);
    }
    for (const [slot, k] of this.karts) {
      if (!live.has(slot)) {
        this.scene.remove(k.group);
        this.karts.delete(slot);
      }
    }
  }

  clearKarts(): void {
    for (const k of this.karts.values()) this.scene.remove(k.group);
    this.karts.clear();
  }

  setBoxes(mask: number): void {
    this.trackMesh?.update(this.time, mask);
  }

  tick(dt: number): void {
    this.time += dt;
    this.fx.update(dt);
    this.slicks.tick(dt);
    this.podLayer.update(dt, this.fx, this.podList, this.podAge);
    this.decor?.update(this.time);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.hideCloseSign();
  }

  chase(v: KartView, dt: number, boost: boolean, shakeOn: boolean): void {
    const speedFrac = clamp(Math.abs(v.speed) / this.top, 0, 1.4);
    // A faster room gets a wider view and a longer chase, so the speed still reads as speed.
    const extra = clamp((this.top - LEGACY_TOP_SPEED) / 12, 0, 1);
    const target = chaseYaw(v.yaw, v.drift);
    this.camYaw += wrapAngle(target - this.camYaw) * (1 - Math.exp(-dt * (v.drift !== 0 ? 3.2 : 6.5)));
    const portrait = this.camera.aspect < 0.8;
    const push = clamp((speedFrac - 0.3) / 0.9, 0, 1);
    const dist = (portrait ? 9.4 : 7.6) + push * (1.7 + 0.9 * extra) + (boost ? 0.8 : 0);
    const wantX = v.x - Math.sin(this.camYaw) * dist;
    const wantZ = v.z - Math.cos(this.camYaw) * dist;
    const wantY = v.y + (portrait ? 4.6 : 3.5) - push * 0.25;
    const k = 1 - Math.exp(-dt * (14 - (6 - 2 * extra) * push));
    this.camPos.x += (wantX - this.camPos.x) * k;
    this.camPos.z += (wantZ - this.camPos.z) * k;
    this.camPos.y += (wantY - this.camPos.y) * (1 - Math.exp(-dt * 9));
    if (Math.hypot(this.camPos.x - wantX, this.camPos.z - wantZ) > 30) this.camPos.set(wantX, wantY, wantZ);
    const floor = Math.max(this.groundAt(this.camPos.x, this.camPos.z), v.y - 1) + 1.3;
    const y = Math.max(this.camPos.y, floor);
    const sh = shakeOn ? this.shake : 0;
    this.camera.position.set(this.camPos.x + (Math.random() - 0.5) * sh * 0.5, y + (Math.random() - 0.5) * sh * 0.5, this.camPos.z + (Math.random() - 0.5) * sh * 0.5);
    this.camera.lookAt(v.x + Math.sin(this.camYaw) * 4.5, v.y + 1.3, v.z + Math.cos(this.camYaw) * 4.5);
    const wantFov = 62 + Math.pow(Math.min(1.2, speedFrac), 1.5) * (17 + 5 * extra) + (boost ? 10 : 0);
    this.wind.update(dt, speedFrac, boost, this.top);
    this.fov += (wantFov - this.fov) * (1 - Math.exp(-dt * 5));
    if (Math.abs(this.camera.fov - this.fov) > 0.05) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // The countdown digit sits over the lettering, so the sign hides while it counts.
  signHidden = false;

  // Lettering right in front of a phone camera sits behind the HUD cards, so it hides within reach.
  private hideCloseSign(): void {
    const tm = this.trackMesh;
    if (!tm) return;
    const g = tm.gantryAt();
    const near = Math.hypot(this.camera.position.x - g.x, this.camera.position.z - g.z) < 70;
    tm.gantrySign.visible = !this.signHidden && !(near && this.camera.aspect < 0.8);
  }

  // Snap the chase camera behind a kart, for the start of a race.
  snapChase(v: KartView): void {
    this.camYaw = v.yaw;
    const portrait = this.camera.aspect < 0.8;
    const back = portrait ? 9.4 : 7.6;
    this.camPos.set(v.x - Math.sin(v.yaw) * back, v.y + (portrait ? 4.6 : 3.5), v.z - Math.cos(v.yaw) * back);
  }

  orbit(cx: number, cy: number, cz: number, radius: number, height: number, angle: number): void {
    this.camera.position.set(cx + Math.sin(angle) * radius, cy + height, cz + Math.cos(angle) * radius);
    this.camera.lookAt(cx, cy + 1.2, cz);
    this.setFov(56);
  }

  // Flies along the road at `s` metres, off to the side and looking ahead.
  fly(s: number, side: number, height: number): void {
    const t = this.track;
    if (!t) return;
    const at = t.at(s, side);
    const ahead = t.at(s + 40, side * 0.3);
    this.camera.position.set(at.x, at.y + height, at.z);
    this.camera.lookAt(ahead.x, ahead.y + 1, ahead.z);
    this.setFov(62);
  }

  private setFov(f: number): void {
    if (this.camera.fov !== f) {
      this.camera.fov = f;
      this.fov = f;
      this.camera.updateProjectionMatrix();
    }
  }

  project(x: number, y: number, z: number): { x: number; y: number; behind: boolean; d: number } {
    this.v.set(x, y, z).project(this.camera);
    const d = this.camera.position.distanceTo(this.v.set(x, y, z));
    this.v.set(x, y, z).project(this.camera);
    return { x: (this.v.x * 0.5 + 0.5) * this.width, y: (-this.v.y * 0.5 + 0.5) * this.height, behind: this.v.z > 1, d };
  }

  render(): void {
    const portrait = this.camera.aspect < 0.8;
    for (const k of this.karts.values()) k.group.visible = !nearCamera(k.group.position, this.camera.position, portrait);
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  info(): { calls: number; tris: number } {
    return { calls: this.renderer.info.render.calls, tris: this.renderer.info.render.triangles };
  }
}
