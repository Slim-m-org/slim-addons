import {
  Color, DirectionalLight, DoubleSide, Fog, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera,
  Group, Scene, Vector3, WebGLRenderer, type InstancedMesh, type Object3D,
} from 'three';
import type { ViewEnt } from '../interp.ts';
import type { World } from '../world.ts';
import { CharRenderer } from './chars.ts';
import { Fx } from './fx.ts';
import { ForestView } from './forestmesh.ts';
import { buildBackdrop, buildMapGeometry, type BackdropLook } from './mapmesh.ts';
import { Supersampler } from './supersample.ts';
import { ViewModel, type VmState } from './viewmodel.ts';

export interface QualityLevel {
  // Drawn pixels per screen pixel along each side; above 1 the picture is drawn larger and scaled down.
  scale: number;
  shadows: number;
  shadowReach: number;
  particles: number;
  grass: number;
  grassReach: number;
  label: string;
}

export const QUALITY: QualityLevel[] = [
  { scale: 0.75, shadows: 0, shadowReach: 0, particles: 0.4, grass: 0, grassReach: 0, label: 'Low' },
  { scale: 1, shadows: 1024, shadowReach: 40, particles: 0.7, grass: 0.12, grassReach: 30, label: 'Medium' },
  { scale: 1, shadows: 4096, shadowReach: 55, particles: 1, grass: 0.4, grassReach: 50, label: 'High' },
  { scale: 2, shadows: 8192, shadowReach: 80, particles: 1, grass: 1, grassReach: 100, label: 'Ultra' },
];

// About 5K by 4K: past this a frame costs a lot of video memory for nothing the eye can see.
const MAX_PIXELS = 20_000_000;

// The render scale for a window: what the quality asks for, held under the pixel and texture limits.
export function renderScale(quality: number, deviceRatio: number, w: number, h: number, maxSide: number): number {
  const want = QUALITY[quality].scale * deviceRatio;
  return Math.min(want, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)), maxSide / Math.max(1, w, h));
}

interface Look { sky: number; fogNear: number; fogFar: number; sun: number; sunPower: number; sunAt: [number, number, number]; above: number; below: number; ambient: number; backdrop: BackdropLook }

const LOOKS: Look[] = [
  {
    sky: 0xcfe6f7, fogNear: 90, fogFar: 420, sun: 0xfff0d0, sunPower: 2.6, sunAt: [34, 62, 22], above: 0xdcecff, below: 0x8d7f6a, ambient: 2.1,
    backdrop: { ground: 0x6f9a63, level: -0.05, zenith: 0x4f8fe0, horizon: 0xcfe6f7, segments: 14, far: 1 },
  },
  {
    sky: 0xd9e4dc, fogNear: 50, fogFar: 480, sun: 0xffdfa8, sunPower: 3.3, sunAt: [52, 46, 14], above: 0xcfe2f5, below: 0x6f7a4c, ambient: 1.7,
    backdrop: { ground: 0x5f8a50, level: -9, zenith: 0x5c97d6, horizon: 0xe6ead9, segments: 40, far: 1.6 },
  },
];

export interface CameraState { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number; baseFov: number }

export class Renderer3D {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(80, 1, 0.05, 1200);
  readonly chars: CharRenderer;
  readonly fx: Fx;
  readonly vm = new ViewModel();
  private readonly sun = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly fog = new Fog(0, 1, 2);
  private readonly super = new Supersampler();
  private map = new Group();
  private forest: ForestView | null = null;
  private readonly sunDir = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();
  private quality = 2;
  private shadowSize = 0;
  private width = 1;
  private height = 1;
  private frame = 0;
  private readonly teamColors = new Map<number, Color>();

  constructor(private readonly canvas: HTMLCanvasElement, world: World, quality: number) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color();
    this.scene.fog = this.fog;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sky, this.sun, this.sun.target);
    this.chars = new CharRenderer(this.scene);
    this.fx = new Fx(this.scene, world);
    this.camera.rotation.order = 'YXZ';
    this.buildMap(world);
    this.setQuality(quality);
  }

  setWorld(world: World): void {
    this.scene.remove(this.map);
    this.map.traverse((o: Object3D) => {
      const m = o as Mesh;
      m.geometry?.dispose();
      if (m.material && !Array.isArray(m.material)) m.material.dispose();
      (o as InstancedMesh).isInstancedMesh && (o as InstancedMesh).dispose();
    });
    this.buildMap(world);
    this.fx.setWorld(world);
  }

  private buildMap(world: World): void {
    const look = LOOKS[world.id];
    (this.scene.background as Color).setHex(look.sky);
    this.fog.color.setHex(look.sky);
    this.fog.near = look.fogNear;
    this.fog.far = look.fogFar;
    this.sky.color.setHex(look.above);
    this.sky.groundColor.setHex(look.below);
    this.sky.intensity = look.ambient;
    this.sun.color.setHex(look.sun);
    this.sun.intensity = look.sunPower;
    this.sunDir.set(...look.sunAt).normalize();
    this.right.crossVectors(new Vector3(0, 1, 0), this.sunDir).normalize();
    this.up.crossVectors(this.sunDir, this.right);

    this.map = new Group();
    const built = new Mesh(buildMapGeometry(world), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    built.castShadow = built.receiveShadow = true;
    const bd = buildBackdrop(look.backdrop);
    const sky = new Mesh(bd.sky, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false }));
    sky.renderOrder = -2;
    const land = new Mesh(bd.land, new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide }));
    const clouds = new Mesh(bd.clouds, new MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.map.add(built, sky, land, clouds);
    this.forest = world.forest ? new ForestView(world) : null;
    if (this.forest) this.map.add(this.forest.group);
    this.scene.add(this.map);
  }

  // Shadows cover a square ahead of the eye, moved in whole shadow pixels so that edges do not crawl.
  private aimSun(cam: CameraState): void {
    const q = QUALITY[this.quality];
    if (q.shadows === 0) return;
    const zoom = cam.baseFov / cam.fov;
    const ahead = q.shadowReach * Math.min(1.6, 0.6 * zoom);
    this.focus.set(cam.x - Math.sin(cam.yaw) * ahead, cam.y, cam.z - Math.cos(cam.yaw) * ahead);
    const texel = (q.shadowReach * 2) / this.sun.shadow.mapSize.x;
    const snap = (axis: Vector3): void => {
      const d = this.focus.dot(axis);
      this.focus.addScaledVector(axis, Math.round(d / texel) * texel - d);
    };
    snap(this.right);
    snap(this.up);
    this.sun.target.position.copy(this.focus);
    this.sun.position.copy(this.focus).addScaledVector(this.sunDir, 120);
  }

  setQuality(level: number): void {
    this.quality = Math.max(0, Math.min(QUALITY.length - 1, level));
    const q = QUALITY[this.quality];
    this.fx.density = q.particles;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -q.shadowReach;
    sc.right = sc.top = q.shadowReach;
    sc.near = 1;
    sc.far = 260;
    sc.updateProjectionMatrix();
    const size = Math.min(q.shadows, this.renderer.capabilities.maxTextureSize);
    if (size !== this.shadowSize) {
      this.shadowSize = size;
      this.sun.castShadow = q.shadows > 0;
      this.renderer.shadowMap.enabled = q.shadows > 0;
      this.sun.shadow.mapSize.set(size || 1, size || 1);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.scene.traverse((o) => {
        const m = (o as Mesh).material;
        if (m && !Array.isArray(m)) m.needsUpdate = true;
      });
    }
    this.applySize();
  }

  get qualityLevel(): number {
    return this.quality;
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.applySize();
  }

  pixelRatio(): number {
    return renderScale(this.quality, window.devicePixelRatio || 1, this.width, this.height, this.renderer.capabilities.maxTextureSize);
  }

  private applySize(): void {
    const want = this.pixelRatio();
    const shown = Math.min(want, window.devicePixelRatio || 1);
    this.renderer.setPixelRatio(shown);
    this.renderer.setSize(this.width, this.height, false);
    const larger = want > shown * 1.01;
    this.super.resize(larger ? Math.round(this.width * want) : 0, larger ? Math.round(this.height * want) : 0);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.vm.resize(this.width / this.height, this.camera.fov);
  }

  drawnSize(): string {
    return this.super.size ?? `${this.canvas.width}x${this.canvas.height}`;
  }

  teamColor(slot: number, bot: boolean): Color {
    let c = this.teamColors.get(slot * 2 + (bot ? 1 : 0));
    if (!c) {
      c = new Color().setHSL((slot * 0.61803) % 1, bot ? 0.42 : 0.72, bot ? 0.5 : 0.52);
      this.teamColors.set(slot * 2 + (bot ? 1 : 0), c);
    }
    return c;
  }

  render(cam: CameraState, views: ViewEnt[], timeMs: number, dt: number, mask: number, vm: VmState, showVm: boolean): void {
    if (Math.abs(this.camera.fov - cam.fov) > 0.01) {
      this.camera.fov = cam.fov;
      this.camera.updateProjectionMatrix();
    }
    this.vm.resize(this.width / this.height, cam.baseFov);
    this.camera.position.set(cam.x, cam.y, cam.z);
    this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
    this.aimSun(cam);
    const grass = QUALITY[this.quality];
    this.forest?.update(cam.x, cam.z, grass.grass, Math.min(200, (grass.grassReach * cam.baseFov) / cam.fov));
    this.chars.update(views, timeMs, dt, cam, (slot, bot) => this.teamColor(slot, bot));
    this.fx.update(dt, mask, timeMs);
    this.frame++;
    this.renderer.info.reset();
    this.super.begin(this.renderer);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (showVm) {
      this.vm.update(dt, vm);
      this.renderer.clearDepth();
      this.renderer.render(this.vm.scene, this.vm.camera);
    }
    this.super.finish(this.renderer);
  }

  stats(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const v = { x, y, z } as { x: number; y: number; z: number };
    const p = this.tmpVec.set(v.x, v.y, v.z).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, visible: p.z > -1 && p.z < 1 };
  }

  private readonly tmpVec = new Vector3();

  dispose(): void {
    this.renderer.dispose();
  }
}
