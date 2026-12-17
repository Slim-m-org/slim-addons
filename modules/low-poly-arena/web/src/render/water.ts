import { BufferAttribute, BufferGeometry, Matrix4, Mesh, ShaderMaterial, Vector2, Vector3, Vector4, type PerspectiveCamera, type Scene, type Texture } from 'three';
import type { ViewEnt } from '../interp.ts';
import { creekZ } from '../surfaces.ts';
import type { Terrain } from '../terrain.ts';
import type { Look } from './looks.ts';
import { rtu } from './rtshared.ts';
import { air } from './surface.ts';
import { WATER_FRAGMENT, WATER_VERTEX } from './waterglsl.ts';

const RIPPLES = 16;
const ACROSS = 12;
const ALONG = 1;
const SURFACE_LIFT = 0.26;

// How far above the creek bed the water stands, along its length; a stretch of bed is averaged so the surface does not shake.
export function waterLevel(t: Terrain, x: number): number {
  let low = 0;
  for (let k = -3; k <= 3; k++) low += t.height(x + k * 1.5, creekZ(x + k * 1.5));
  return Math.max(low / 7 + SURFACE_LIFT, t.height(x, creekZ(x)) + 0.05);
}

// A ribbon along the creek, fine across so the depth at each vertex fades the shore smoothly.
export function streamGeometry(t: Terrain): BufferGeometry {
  const pos: number[] = [];
  const depth: number[] = [];
  const index: number[] = [];
  const cols = ACROSS * 2 + 1;
  const rows = Math.floor((t.extent * 2) / ALONG) + 1;
  for (let r = 0; r < rows; r++) {
    const x = -t.extent + r * ALONG;
    const y = waterLevel(t, x);
    for (let c = 0; c < cols; c++) {
      const z = creekZ(x) + ((c - ACROSS) / ACROSS) * 6;
      pos.push(x, y, z);
      depth.push(Math.max(0, y - t.height(x, z)));
    }
  }
  for (let r = 0; r + 1 < rows; r++) {
    for (let c = 0; c + 1 < cols; c++) {
      const a = r * cols + c;
      index.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aDepth', new BufferAttribute(new Float32Array(depth), 1));
  g.setIndex(index);
  return g;
}

export interface WaterLevel {
  // 0 one set of waves, 1 two sets with glints and foam, 2 sees through and reflects the scene.
  detail: 0 | 1 | 2;
  ripples: number;
  steps: number;
  traced: boolean;
}

// A creek, and a material other maps can use: hand it any ribbon with an `aDepth` attribute.
export class Water {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private readonly ripples = Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -100, 0));
  private next = 0;
  private level: WaterLevel = { detail: 1, ripples: 8, steps: 16, traced: false };
  private readonly step = new Map<number, number>();
  private readonly viewProj = new Matrix4();
  private last: Vector3 | null = null;
  private walk = 0;

  constructor(geometry: BufferGeometry, private readonly terrain: Terrain | null) {
    this.material = new ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      uniforms: {
        ...air, ...rtu,
        uSunColor: { value: new Vector3() }, uRip: { value: this.ripples }, uRipN: { value: 8 },
        uScene: { value: null as Texture | null }, uSceneDepth: { value: null as Texture | null },
        uDrawn: { value: new Vector2(1, 1) }, uPlanes: { value: new Vector2(0.1, 1300) }, uViewProj: { value: this.viewProj },
      },
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  setLook(look: Look): void {
    (this.material.uniforms.uSunColor.value as Vector3).set(...look.sun);
    rtu.uZenith.value.set(...look.zenith);
  }

  setLevel(level: WaterLevel): void {
    this.level = level;
    const m = this.material;
    m.defines = { LEVEL: level.detail, STEPS: level.steps, ...(level.traced && { TRACED: 1 }) };
    m.transparent = level.detail < 2;
    m.depthWrite = level.detail >= 2;
    m.uniforms.uRipN.value = level.ripples;
    m.needsUpdate = true;
  }

  // Full water reads the picture drawn so far, so it goes in a scene of its own and is drawn after it.
  attach(main: Scene, own: Scene): void {
    main.remove(this.mesh);
    own.remove(this.mesh);
    (this.level.detail >= 2 ? own : main).add(this.mesh);
  }

  get seesScene(): boolean {
    return this.level.detail >= 2;
  }

  surfaceAt(x: number): number {
    return this.terrain ? waterLevel(this.terrain, x) : 0;
  }

  detach(main: Scene, own: Scene): void {
    main.remove(this.mesh);
    own.remove(this.mesh);
    this.dispose();
  }

  depthAt(x: number, z: number): number {
    return this.terrain ? Math.max(0, waterLevel(this.terrain, x) - this.terrain.height(x, z)) : 0;
  }

  // Ripples spread from where something broke the surface.
  splash(x: number, z: number, strength: number, now: number): void {
    if (this.depthAt(x, z) < 0.03) return;
    this.ripples[this.next++ % RIPPLES].set(x, z, now, strength);
  }

  // Players wading leave rings, one for each stride.
  wade(views: ViewEnt[], cam: { x: number; y: number; z: number }, dt: number, now: number): void {
    for (const v of views) {
      if (!v.alive || v.speed < 0.6 || !v.ground) continue;
      const left = (this.step.get(v.slot) ?? 0) - dt * Math.min(3.2, v.speed * 0.5);
      if (left > 0) this.step.set(v.slot, left);
      else {
        this.step.set(v.slot, 1);
        this.splash(v.x, v.z, 0.5 + Math.min(0.5, v.speed * 0.06), now);
      }
    }
    const at = new Vector3(cam.x, 0, cam.z);
    if (this.last) {
      const moved = at.distanceTo(this.last);
      this.walk += moved;
      if (this.walk > 0.9) {
        this.walk = 0;
        this.splash(cam.x, cam.z, 0.6, now);
      }
    }
    this.last = at;
  }

  // The picture and depth drawn so far, and the camera they were drawn with.
  seeScene(color: Texture | null, depth: Texture | null, camera: PerspectiveCamera, drawn: Vector2): void {
    const u = this.material.uniforms;
    u.uScene.value = color;
    u.uSceneDepth.value = depth;
    u.uDrawn.value.copy(drawn);
    u.uPlanes.value.set(camera.near, camera.far);
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
