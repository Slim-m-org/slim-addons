import { TEAM_DEFS } from '../teamdefs.ts';
import {
  Color, DirectionalLight, Group, LightProbe, Mesh, Vector2, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
  type BufferGeometry, type InstancedMesh, type Object3D, type Texture,
} from 'three';
import type { ViewEnt } from '../interp.ts';
import type { World } from '../world.ts';
import { CharRenderer } from './chars.ts';
import { ForestView } from './forestmesh.ts';
import { Fx } from './fx.ts';
import { GpuTimer } from './gputimer.ts';
import { Adaptive } from '../perf.ts';
import { NadeRenderer } from './nades.ts';
import { buildZiplines } from './zipmesh.ts';
import type { NadePose } from '../nadefield.ts';
import { DEFAULT_EDGE_LIFT, setEdgeLift } from './geo.ts';
import { LOOKS, finishOf, skyHarmonics } from './looks.ts';
import { MapMaterials } from './materials.ts';
import { contactDecal, paintGeometry } from './paint.ts';
import { defOf } from '../mapkit/registry.ts';
import { SurvivalView } from './survivalview.ts';
import { isSurvivalMap } from '../survival/layout.ts';
import type { FoeView } from '../survival/mirror.ts';
import type { Drop } from '../survival/pack.ts';
import { HAND_DEPTH, Post, type PostLevel } from './post.ts';
import { RayLight, SOLID_LAYER } from './rtpass.ts';
import { rtState } from './rtshared.ts';
import { Sky } from './sky.ts';
import { air, dress, setAir } from './surface.ts';
import { CAMO_FACES, CAMO_GRAIN, CAMO_PIXELS, type CamoDetail } from './camoshader.ts';
import { ViewModel, type VmState } from './viewmodel.ts';
import type { WaterLevel } from './water.ts';

export interface QualityLevel {
  // Drawn pixels per screen pixel along each side; above 1 the picture is drawn larger and scaled down.
  scale: number;
  shadows: number;
  shadowReach: number;
  particles: number;
  grass: number;
  grassReach: number;
  post: PostLevel;
  water: WaterLevel;
  // Sun shadows, occlusion and mirrors worked out by following rays through the map.
  traced?: boolean;
  // Triplanar detail on the map's surfaces.
  detail: boolean;
  // How much of a camo's finish the held gun shows.
  camo: CamoDetail;
  label: string;
}

export const QUALITY: QualityLevel[] = [
  { scale: 0.75, shadows: 0, shadowReach: 0, particles: 0.4, grass: 0, grassReach: 0, post: { occlusion: 0, bloom: false, shafts: false, samples: 2 }, water: { detail: 0, ripples: 4, steps: 0, traced: false }, detail: false, camo: CAMO_FACES, label: 'Low' },
  { scale: 1, shadows: 2048, shadowReach: 40, particles: 0.7, grass: 0.12, grassReach: 35, post: { occlusion: 0, bloom: true, shafts: false, samples: 4 }, water: { detail: 1, ripples: 8, steps: 0, traced: false }, detail: true, camo: CAMO_PIXELS, label: 'Medium' },
  { scale: 1, shadows: 4096, shadowReach: 55, particles: 1, grass: 0.45, grassReach: 60, post: { occlusion: 9, bloom: true, shafts: true, samples: 4 }, water: { detail: 2, ripples: 8, steps: 14, traced: false }, detail: true, camo: CAMO_GRAIN, label: 'High' },
  { scale: 2, shadows: 8192, shadowReach: 85, particles: 1, grass: 1, grassReach: 110, post: { occlusion: 16, bloom: true, shafts: true, samples: 2 }, water: { detail: 2, ripples: 16, steps: 26, traced: false }, detail: true, camo: CAMO_GRAIN, label: 'Ultra' },
  { scale: 2, shadows: 8192, shadowReach: 85, particles: 1, grass: 1, grassReach: 110, post: { occlusion: 16, bloom: true, shafts: true, samples: 2 }, water: { detail: 2, ripples: 16, steps: 26, traced: true }, traced: true, detail: true, camo: CAMO_GRAIN, label: 'Ray traced' },
];

export const TRACED_LEVEL = QUALITY.length - 1;

// About 5K by 4K: past this a frame costs a lot of video memory for nothing the eye can see.
const MAX_PIXELS = 20_000_000;

// Adaptive resolution never goes below this many drawn pixels per screen pixel along a side.
const MIN_SCALE = 0.5;

// The render scale for a window: what the quality asks for, held under the pixel and texture limits.
export function renderScale(quality: number, deviceRatio: number, w: number, h: number, maxSide: number): number {
  const want = QUALITY[quality].scale * deviceRatio;
  return Math.min(want, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)), maxSide / Math.max(1, w, h));
}

export interface CameraState { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; fov: number; baseFov: number }

const disposeAll = (root: Object3D): void => root.traverse((o) => {
  const m = o as Mesh;
  m.geometry?.dispose();
  if (m.material && !Array.isArray(m.material)) m.material.dispose();
  if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose();
});

export class Renderer3D {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(80, 1, 0.1, 1300);
  readonly chars: CharRenderer;
  readonly fx: Fx;
  readonly nades: NadeRenderer;
  private nadeList: NadePose[] = [];
  readonly vm = new ViewModel();
  private readonly sun = new DirectionalLight();
  private readonly ambient = new LightProbe();
  private readonly sky = new Sky();
  private readonly post = new Post();
  private readonly hdr: boolean;
  private readonly canTrace: boolean;
  private rays: RayLight | null = null;
  private readonly waterScene = new Scene();
  private casters: Mesh[] = [];
  private traceGeo: BufferGeometry[] = [];
  private map = new Group();
  private mats: MapMaterials | null = null;
  private clockFrozen = false;
  private forest: ForestView | null = null;
  private survival: SurvivalView | null = null;
  private foeViews: FoeView[] = [];
  private baseSun = 1;
  private readonly sunDir = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly focus = new Vector3();
  private quality = 2;
  private readonly gpu: GpuTimer;
  private readonly adaptive = new Adaptive();
  private adaptOn = true;
  private shadowSize = 0;
  private drawnHeight = 720;
  private width = 1;
  private height = 1;
  private readonly teamColors = new Map<number, Color>();
  private readonly drawn = new Vector2(1, 1);

  constructor(private readonly canvas: HTMLCanvasElement, private world: World, quality: number) {
    this.renderer = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Without float pictures the light above white is cut off, which costs the bloom and little else.
    this.hdr = this.renderer.extensions.has('EXT_color_buffer_float') || this.renderer.extensions.has('EXT_color_buffer_half_float');
    const gl = this.renderer.getContext();
    this.gpu = new GpuTimer(this.renderer.getContext() as WebGL2RenderingContext);
    this.canTrace = this.renderer.extensions.has('EXT_color_buffer_float') && gl.getParameter(0x8824) >= 2 && this.renderer.capabilities.maxTextureSize >= 4096;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.ambient, this.sun, this.sun.target, this.sky.mesh);
    this.chars = new CharRenderer(this.scene);
    this.fx = new Fx(this.scene, world);
    this.nades = new NadeRenderer(this.scene, this.fx);
    this.fx.onImpact = (at) => this.splashAt(at);
    this.camera.rotation.order = 'YXZ';
    this.buildMap(world);
    this.setQuality(quality);
  }

  setWorld(world: World): void {
    this.adaptive.reset(performance.now());
    this.world = world;
    this.scene.remove(this.map);
    disposeAll(this.map);
    this.buildMap(world);
    this.fx.setWorld(world);
  }

  private buildMap(world: World): void {
    const look = LOOKS[world.id];
    setAir(look);
    this.sky.setLook(look);
    this.post.setLook(look);
    const harmonics = skyHarmonics(look);
    harmonics.forEach((c, i) => this.ambient.sh.coefficients[i].set(...c));
    this.sun.color.setRGB(1, look.sun[1] / look.sun[0], look.sun[2] / look.sun[0]);
    this.sun.intensity = this.baseSun = look.sun[0];
    this.sunDir.copy(air.uSunDir.value);
    this.right.crossVectors(new Vector3(0, 1, 0), this.sunDir).normalize();
    this.up.crossVectors(this.sunDir, this.right);
    const mirror: Texture = this.sky.reflections(this.renderer);
    this.scene.environment = mirror;
    this.scene.environmentIntensity = 0.75;
    this.vm.setLight(harmonics, this.sunDir, look.sun, mirror);

    this.map = new Group();
    const { render } = defOf(world.id);
    const finish = finishOf(look);
    setEdgeLift(finish.wear);
    const raw = render.meshes(world);
    // Only this map's meshes take the finish's edge lift; guns and props built later keep the default.
    setEdgeLift(DEFAULT_EDGE_LIFT);
    const built = { dull: paintGeometry(raw.dull, world, finish, world.id).geometry, metal: paintGeometry(raw.metal, world, finish, world.id + 50).geometry, glow: raw.glow };
    for (const g of [raw.dull, raw.metal]) g.dispose();
    this.mats = new MapMaterials({ terrain: !!world.terrain, finish, detail: QUALITY[this.quality].detail });
    const dull = new Mesh(built.dull, this.mats.dull);
    const metal = new Mesh(built.metal, this.mats.metal);
    const glow = new Mesh(built.glow, this.mats.glow);
    for (const m of [dull, metal]) m.castShadow = m.receiveShadow = true;
    const decal = contactDecal(world, finish);
    if (decal) {
      const band = new Mesh(decal, this.mats.contact);
      band.renderOrder = 1;
      this.map.add(band);
    }
    this.map.add(dull, metal, glow, ...render.surround(world, look), buildZiplines(world));
    this.forest?.water.detach(this.scene, this.waterScene);
    this.chars.keepBodies = isSurvivalMap(world.id);
    this.survival = isSurvivalMap(world.id) ? new SurvivalView(world) : null;
    if (this.survival) {
      this.survival.dust = (at, big): void => {
        this.fx.burst(at, [0, 1, 0], 0x6b5638, Math.round(4 * big), 3);
        for (let i = 0; i < 2; i++) this.fx.puff(at, [(Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6], 0.3 * big + 0.15, 1, [0.34, 0.28, 0.19], 0.45);
      };
      this.map.add(this.survival.group);
      this.survival.setPixels(this.drawnHeight);
    }
    this.forest = world.forest ? new ForestView(world) : null;
    if (this.forest) this.map.add(this.forest.group);
    this.scene.add(this.map);
    this.casters = [dull, metal, ...(this.forest ? [this.forest.ground] : [])];
    this.scene.traverse((o) => o.castShadow && o.layers.enable(SOLID_LAYER));
    if (this.forest) {
      this.forest.water.setLook(look);
      this.forest.water.setLevel(QUALITY[this.quality].water);
      this.forest.water.attach(this.scene, this.waterScene);
    }
    this.traceGeo = [built.dull, built.metal];
    this.rays?.setWorld(world, look, this.traceGeo);
    this.setTracedCasting();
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
    this.sun.position.copy(this.focus).addScaledVector(this.sunDir, 140);
  }

  // Without ray traced light the map's own shadow casters stay in the shadow map; with it the rays take over their shadows.
  private setTracedCasting(): void {
    const traced = !!QUALITY[this.quality].traced;
    for (const m of this.casters) m.castShadow = !traced;
  }

  // Returns the level actually used: ray traced light falls back to Ultra where the graphics card cannot do it.
  setQuality(level: number): number {
    this.adaptive.reset(performance.now());
    this.quality = Math.max(0, Math.min(QUALITY.length - 1, level));
    if (QUALITY[this.quality].traced && !this.canTrace) this.quality = TRACED_LEVEL - 1;
    const q = QUALITY[this.quality];
    const traced = !!q.traced;
    if (traced !== rtState.on) {
      rtState.on = traced;
      this.scene.traverse((o) => {
        const m = (o as Mesh).material;
        if (m && !Array.isArray(m)) m.needsUpdate = true;
      });
    }
    if (traced && !this.rays) {
      this.rays = new RayLight();
      this.rays.setWorld(this.world, LOOKS[this.world.id], this.traceGeo);
    }
    if (!traced && this.rays) {
      this.rays.dispose();
      this.rays = null;
    }
    this.setTracedCasting();
    this.mats?.setDetail(q.detail);
    this.vm.setDetail(q.camo);
    this.post.traced = traced;
    if (this.forest) {
      this.forest.water.setLevel(q.water);
      this.forest.water.attach(this.scene, this.waterScene);
    }
    this.fx.density = q.particles;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -q.shadowReach;
    sc.right = sc.top = q.shadowReach;
    sc.near = 1;
    sc.far = 300;
    sc.updateProjectionMatrix();
    const size = Math.min(q.shadows, this.renderer.capabilities.maxTextureSize);
    this.sun.shadow.radius = size > 4096 ? 2.6 : 1.6;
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
    return this.quality;
  }

  // A blackout puts out the lamps and takes most of the moon and sky with them.
  private dim(dark: number): void {
    this.sun.intensity = this.baseSun * (1 - 0.8 * dark);
    this.ambient.intensity = 1 - 0.8 * dark;
    this.scene.environmentIntensity = 0.75 * (1 - 0.85 * dark);
  }

  // Stops the shader clock at zero and everything that animates, so that a still picture does not depend on when it was taken.
  freezeClock(on: boolean): void {
    this.clockFrozen = on;
    if (on) air.uTime.value = 0;
  }

  get qualityLevel(): number {
    return this.quality;
  }

  // The foes of the survival mode, as the page sees them this frame.
  setFoes(views: FoeView[], drops: Drop[] = [], special = 0, traps: number[] = [], exit = 0): void {
    this.foeViews = views;
    this.survival?.setNight(drops, special, traps, exit);
  }

  setBox(box: number): void {
    this.survival?.setBox(box);
  }

  // The generator and the lamp of the survival mode, and the angle its beam points.
  setLamp(grid: number, beam: number): void {
    this.survival?.setLamp(grid, beam);
  }

  // 0 in good health, 1 at death's door: the picture loses colour.
  set hurt(v: number) {
    this.post.hurt = v;
  }

  resize(w: number, h: number): void {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.applySize();
  }

  pixelRatio(): number {
    const base = renderScale(this.quality, window.devicePixelRatio || 1, this.width, this.height, this.renderer.capabilities.maxTextureSize);
    return this.adaptOn ? Math.min(base, Math.max(base * this.adaptive.scale, MIN_SCALE)) : base;
  }

  // Lets the drawn size follow how the frames are going; false means the player has turned it off.
  setAdaptive(on: boolean, nowMs: number): void {
    this.adaptOn = on;
    this.adaptive.reset(nowMs);
    if (this.width > 1) this.applySize();
  }

  // True once making the picture smaller has nothing more to give, so a lower quality level is the next thing to try.
  get scaleSpent(): boolean {
    return !this.adaptOn || this.adaptive.exhausted;
  }

  // The card's time for the last measured frame, where the browser reports it.
  get gpuMs(): number | null {
    return this.gpu.last;
  }

  get drawScale(): number {
    return this.adaptOn ? this.adaptive.scale : 1;
  }

  // Feeds one frame's timings; returns true when the drawn size changed.
  adapt(dtMs: number, cpuMs: number, nowMs: number): boolean {
    if (!this.adaptOn) return false;
    this.adaptive.push(dtMs, cpuMs, this.gpu.last);
    if (this.adaptive.update(nowMs) === 0) return false;
    this.applySize();
    return true;
  }

  private applySize(): void {
    const want = this.pixelRatio();
    this.renderer.setPixelRatio(Math.min(want, window.devicePixelRatio || 1));
    this.renderer.setSize(this.width, this.height, false);
    const drawn = [Math.max(1, Math.round(this.width * want)), Math.max(1, Math.round(this.height * want))];
    this.post.resize(drawn[0], drawn[1], this.canvas.width, this.canvas.height, QUALITY[this.quality].post, this.hdr);
    const k = this.drawScale;
    this.rays?.resize(Math.round(this.canvas.width * k), Math.round(this.canvas.height * k), drawn[0], drawn[1]);
    this.fx.setPixels(drawn[1]);
    this.drawn.set(drawn[0], drawn[1]);
    this.drawnHeight = drawn[1];
    this.survival?.setPixels(drawn[1]);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.vm.resize(this.width / this.height, this.camera.fov);
  }

  drawnSize(): string {
    return this.post.size;
  }

  // The team a player is on, or -1; teams are drawn in their own colours.
  teamLookup: (slot: number) => number = () => -1;
  camoLookup: (slot: number) => number = () => 0;
  private readonly sides = TEAM_DEFS.map((t) => new Color(t.color));

  teamColor(slot: number, bot: boolean): Color {
    const side = this.teamLookup(slot);
    if (side >= 0) return this.sides[side];
    const key = slot * 2 + (bot ? 1 : 0);
    let c = this.teamColors.get(key);
    if (!c) {
      c = new Color().setHSL((slot * 0.61803 + 0.04) % 1, bot ? 0.45 : 0.7, bot ? 0.42 : 0.46);
      this.teamColors.set(key, c);
    }
    return c;
  }

  render(cam: CameraState, views: ViewEnt[], timeMs: number, dt: number, mask: number, vm: VmState, showVm: boolean): void {
    if (Math.abs(this.camera.fov - cam.fov) > 0.01) {
      this.camera.fov = cam.fov;
      this.camera.updateProjectionMatrix();
    }
    if (!this.clockFrozen) air.uTime.value += dt;
    const live = !this.clockFrozen;
    this.vm.resize(this.width / this.height, cam.baseFov);
    this.camera.position.set(cam.x, cam.y, cam.z);
    this.camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
    this.camera.updateMatrixWorld();
    this.survival?.aimTorch(cam.x, cam.y, cam.z, cam.yaw, cam.pitch);
    this.aimSun(cam);
    const grass = QUALITY[this.quality];
    this.forest?.update(cam.x, cam.z, grass.grass, Math.min(200, (grass.grassReach * cam.baseFov) / cam.fov));
    this.chars.team = this.teamLookup;
    this.chars.camo = this.camoLookup;
    if (live) {
      this.chars.update(views, timeMs, dt, cam, (slot, bot) => this.teamColor(slot, bot));
      this.nades.update(this.nadeList, dt, this.camera);
    }
    this.dim(this.survival?.update(this.foeViews, live ? dt : 0) ?? 0);
    this.fx.setView({ x: cam.x, y: cam.y, z: cam.z, fovDeg: this.camera.fov, tall: this.drawnHeight });
    if (live) {
      this.fx.update(dt, mask, timeMs);
      this.vm.update(dt, vm, this.camera.quaternion);
    }
    this.renderer.info.reset();
    this.gpu.begin();
    const water = this.forest?.water;
    water?.wade(views, cam, dt, air.uTime.value);
    if (this.rays) {
      this.rays.setPlayers(views.filter((v) => v.alive).map((v) => ({ x: v.x, y: v.y, z: v.z, tall: v.crouch ? 1.2 : 1.8, color: this.teamColor(v.slot, v.bot).getHex() })));
      this.rays.update(this.renderer, this.scene, this.camera);
    }
    this.post.begin(this.renderer);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    if (water?.seesScene) {
      water.seeScene(this.post.sceneColor, this.post.sceneDepth, this.camera, this.drawn);
      this.renderer.render(this.waterScene, this.camera);
    }
    if (showVm) {
      // The hands get the nearest sliver of depth, so they are never buried in a wall.
      const gl = this.renderer.getContext();
      gl.depthRange(0, HAND_DEPTH * 0.9);
      this.renderer.render(this.vm.scene, this.vm.camera);
      gl.depthRange(0, 1);
    }
    this.post.finish(this.renderer, this.camera);
    this.gpu.end();
  }

  showNades(list: NadePose[]): void {
    this.nadeList = list;
  }

  // A shot or a foot that lands on the creek makes rings and spray; true when the water took it.
  private splashAt(at: number[]): boolean {
    const water = this.forest?.water;
    if (!water || water.depthAt(at[0], at[2]) < 0.03 || at[1] - water.surfaceAt(at[0]) > 0.6) return false;
    water.splash(at[0], at[2], 1, air.uTime.value);
    this.fx.burst([at[0], water.surfaceAt(at[0]), at[2]], [0, 1, 0], 0xd8eef5, 10, 3.2);
    return true;
  }

  // Where a spent case leaves the gun in hand, in the world.
  casePort(out: Vector3): Vector3 {
    return this.vm.port(out).add(this.camera.position);
  }

  stats(): { calls: number; triangles: number } {
    return { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles };
  }

  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const p = this.tmpVec.set(x, y, z).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.width, y: (-p.y * 0.5 + 0.5) * this.height, visible: p.z > -1 && p.z < 1 };
  }

  private readonly tmpVec = new Vector3();

  dispose(): void {
    this.renderer.dispose();
  }
}
