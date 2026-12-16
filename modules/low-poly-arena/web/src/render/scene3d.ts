import {
  Color, DirectionalLight, DoubleSide, Fog, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial, PCFShadowMap, PerspectiveCamera,
  Scene, Vector3, WebGLRenderer,
} from 'three';
import type { ViewEnt } from '../interp.ts';
import type { World } from '../world.ts';
import { CharRenderer } from './chars.ts';
import { Fx } from './fx.ts';
import { buildBackdrop, buildMapGeometry } from './mapmesh.ts';
import { ViewModel, type VmState } from './viewmodel.ts';

export interface QualityLevel { dprCap: number; shadows: number; particles: number; label: string }

export const QUALITY: QualityLevel[] = [
  { dprCap: 0.75, shadows: 0, particles: 0.4, label: 'Low' },
  { dprCap: 1, shadows: 0, particles: 0.7, label: 'Medium' },
  { dprCap: 1.25, shadows: 1024, particles: 1, label: 'High' },
  { dprCap: 2, shadows: 2048, particles: 1, label: 'Ultra' },
];

export interface CameraState { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number }

export class Renderer3D {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(80, 1, 0.05, 1200);
  readonly chars: CharRenderer;
  readonly fx: Fx;
  readonly vm = new ViewModel();
  private readonly sun: DirectionalLight;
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
    this.scene.background = new Color(0xcfe6f7);
    this.scene.fog = new Fog(0xcfe6f7, 90, 420);
    this.scene.add(new HemisphereLight(0xdcecff, 0x8d7f6a, 2.1));
    this.sun = new DirectionalLight(0xfff0d0, 2.6);
    this.sun.position.set(34, 62, 22);
    this.sun.castShadow = false;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -46;
    sc.right = sc.top = 46;
    sc.near = 10;
    sc.far = 160;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);

    const map = new Mesh(buildMapGeometry(world), new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    map.castShadow = true;
    map.receiveShadow = true;
    this.scene.add(map);
    const bd = buildBackdrop();
    const back = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide, fog: false });
    const sky = new Mesh(bd.sky, back);
    sky.renderOrder = -2;
    const land = new Mesh(bd.land, new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide }));
    land.receiveShadow = false;
    const clouds = new Mesh(bd.clouds, new MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.scene.add(sky, land, clouds);
    this.chars = new CharRenderer(this.scene);
    this.fx = new Fx(this.scene, world);
    this.camera.rotation.order = 'YXZ';
    this.setQuality(quality);
  }

  setQuality(level: number): void {
    this.quality = Math.max(0, Math.min(QUALITY.length - 1, level));
    const q = QUALITY[this.quality];
    this.fx.density = q.particles;
    if (q.shadows !== this.shadowSize) {
      this.shadowSize = q.shadows;
      this.sun.castShadow = q.shadows > 0;
      this.renderer.shadowMap.enabled = q.shadows > 0;
      this.sun.shadow.mapSize.set(q.shadows || 1, q.shadows || 1);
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
    return Math.min(window.devicePixelRatio || 1, QUALITY[this.quality].dprCap);
  }

  private applySize(): void {
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.vm.resize(this.width / this.height, this.camera.fov);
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
      this.vm.resize(this.width / this.height, cam.fov);
    }
    this.camera.position.set(cam.x, cam.y, cam.z);
    this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
    this.chars.update(views, timeMs, dt, (slot, bot) => this.teamColor(slot, bot));
    this.fx.update(dt, mask, timeMs);
    this.frame++;
    this.renderer.info.reset();
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (showVm) {
      this.vm.update(dt, vm);
      this.renderer.clearDepth();
      this.renderer.render(this.vm.scene, this.vm.camera);
    }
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
