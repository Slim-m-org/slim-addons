import { Embers } from './embers.ts';
import { AdditiveBlending, BoxGeometry, SpotLight, DoubleSide, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, PointLight, Points, ShaderMaterial } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { World } from '../world.ts';
import { SQUARE_MAP, LAMP_ARC, LAMP_REACH, type Lamp, type LayoutDef } from '../survival/layout.ts';
import type { FoeView } from '../survival/mirror.ts';
import type { Drop } from '../survival/pack.ts';
import { SPECIAL_BLACKOUT, SPECIAL_WHITEOUT } from '../survival/waves.ts';
import { BoxShow } from './boxshow.ts';
import { wallGuns } from './wallguns.ts';
import { barricade, plankGeometry } from './barricade.ts';
import { doorGeometry } from './night/door.ts';
import { mapEdge } from './night/kit.ts';
import { lampRigOf } from './night/lights.ts';
import { FoeRenderer } from './foemesh.ts';
import { RiseFx } from './risefx.ts';
import type { RiggedFoes } from './foerig.ts';
import { NightFx } from './nightfx.ts';
import { air, dress } from './surface.ts';
import { PLANK_T, planksOf } from '../survival/planks.ts';

const FLAKES = 1100;
const DEBRIS = 10;

interface Gate { mesh: Mesh; gate: number; slat: number; was: boolean }
interface Chip { mesh: Mesh; life: number; vx: number; vy: number; vz: number; spin: number }

function snowfall(): Points {
  const rnd = mulberry32(31);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(FLAKES * 3).map(() => rnd() * 40), 3));
  const mat = new ShaderMaterial({
    uniforms: { uTime: air.uTime, tall: { value: 720 }, storm: { value: 0 } },
    vertexShader: 'uniform float uTime; uniform float tall; uniform float storm; varying float vA; void main() { vec3 drift = vec3(uTime * (2.2 + storm * 6.0) + sin(uTime * 0.7 + position.y) * 0.8, -uTime * (1.1 + 0.5 * fract(position.x * 7.1)), uTime * 0.4 + cos(uTime * 0.5 + position.x) * 0.7); vec3 at = mod(position + drift - cameraPosition, 40.0) - 20.0; float d = length(at); vA = smoothstep(20.0, 12.0, d) * smoothstep(0.3, 1.2, d); vec4 p = viewMatrix * vec4(at + cameraPosition, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = max(1.5, 0.02 * (1.0 + storm * 1.6) * tall * projectionMatrix[1][1] / -p.z); }',
    fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.3, 1.45, 1.7), vA * max(0.0, 1.0 - d) * 0.85); }',
    transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const p = new Points(g, mat);
  p.frustumCulled = false;
  p.renderOrder = 22;
  return p;
}

function stars(): Points {
  const rnd = mulberry32(77);
  const pos = new Float32Array(500 * 3);
  for (let i = 0; i < 500; i++) {
    const y = 0.12 + rnd() * 0.88;
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    pos.set([Math.cos(a) * r * 1000, y * 1000, Math.sin(a) * r * 1000], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  const mat = new ShaderMaterial({
    vertexShader: 'void main() { vec4 p = viewMatrix * vec4(position + cameraPosition, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.9999; gl_PointSize = 1.0 + 1.4 * fract(position.x * 0.137); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(vec3(0.7, 0.85, 1.3), 0.8); }',
    transparent: true, depthWrite: false,
  });
  const p = new Points(g, mat);
  p.frustumCulled = false;
  p.renderOrder = -1;
  return p;
}

// Everything about the station that moves or glows: boards and doors, the lamps, the foes, the snow in the air.
export class SurvivalView {
  readonly group = new Group();
  private readonly gates: Gate[] = [];
  private readonly chips: Chip[] = [];
  private readonly foes = new FoeRenderer();
  // The skinned foes are loaded after the page is up, and a host without the model files keeps the boxes.
  private rigs: RiggedFoes | null = null;
  // Where the page puts a puff of earth in the air, set by the renderer that owns the particles.
  dust: (at: number[], big: number) => void = () => undefined;
  private readonly rise = new RiseFx((at, big) => this.dust(at, big));
  private readonly snow = snowfall();
  private readonly embers: Embers;
  private readonly lights: PointLight[] = [];
  // The layout and lamps of the map this view was made for, fixed so that a room switch cannot change them under it.
  private readonly def: LayoutDef;
  private readonly lamps: Lamp[];
  private readonly lampScale: number;
  private readonly night: NightFx;
  private readonly square: boolean;
  // The weapon torch of the night map: fourteen metres, a narrow cone, warm.
  private readonly torch = new SpotLight(0xffe2b8, 3.6, 14, 0.61, 1, 1);
  private flicker = 0;
  // The generator and the lamp: 0 nothing, 1 the generator runs, 2 the lamp is lit; and the way its beam points.
  private grid = 0;
  private beamAt = 0;
  private readonly beam: Mesh;
  private lit = 0;
  private readonly box: BoxShow;
  private drops: Drop[] = [];
  private special = 0;
  private traps: number[] = [];
  private exit = 0;
  private dark = 0;
  private storm = 0;

  constructor(private readonly world: World) {
    const rig = lampRigOf(world.id);
    this.def = rig.def;
    this.lamps = rig.lamps;
    this.lampScale = rig.scale;
    this.square = world.id === SQUARE_MAP;
    this.embers = new Embers(this.lamps);
    this.box = new BoxShow(this.def.stations);
    const { doors: DOORS, openings: OPENINGS } = this.def;
    const planks = [0x8a6a44, 0x73553a].map((c) => dress(new MeshLambertMaterial({ color: new Color(c) }), { grain: 0.5 }));
    const plank = planks[0];
    const timber = dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.4 });
    for (const b of world.boxes) {
      if (b.gate === undefined || b.hidden) continue;
      const gate = b.gate;
      const isDoor = gate < DOORS.length;
      const size = [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0] as const;
      const street = isDoor && DOORS[b.gate].span !== undefined;
      const mesh = street ? new Mesh(mapEdge(world.id, () => barricade(...size, gate + 1)), timber) : isDoor ? new Mesh(mapEdge(world.id, () => doorGeometry(...size)), timber) : new Mesh(new BoxGeometry(...size), planks[(b.slat ?? 0) % 2]);
      mesh.position.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
      this.gates.push({ mesh, gate: b.gate, slat: b.slat ?? 0, was: true });
    }
    for (const o of OPENINGS) {
      for (const p of planksOf(o)) {
        const mesh = new Mesh(mapEdge(world.id, () => plankGeometry(p.w, p.h, PLANK_T, o.id * 8 + p.slat)), timber);
        mesh.position.set(o.x + (o.dx === 0 ? p.u : p.out), p.v, o.z + (o.dx === 0 ? p.out : p.u));
        mesh.rotation.set(0, o.dx === 0 ? 0 : -Math.PI / 2, p.tilt, 'YXZ');
        mesh.castShadow = mesh.receiveShadow = true;
        this.group.add(mesh);
        this.gates.push({ mesh, gate: DOORS.length + o.id, slat: p.slat, was: true });
      }
    }
    const chipMesh = new BoxGeometry(1.4, 0.14, 0.16);
    for (let i = 0; i < DEBRIS; i++) {
      const mesh = new Mesh(chipMesh, plank);
      mesh.visible = false;
      this.group.add(mesh);
      this.chips.push({ mesh, life: 0, vx: 0, vy: 0, vz: 0, spin: 0 });
    }
    for (const l of this.lamps) {
      const light = new PointLight(l.color, l.power, l.reach, 1.6);
      light.position.set(l.x, l.y, l.z);
      this.group.add(light);
      this.lights.push(light);
    }
    this.group.add(wallGuns(this.def.stations), this.box.group);
    this.beam = beamWedge();
    this.group.add(this.beam);
    if (this.square) {
      this.torch.target.position.set(0, 0, -1);
      this.group.add(this.torch, this.torch.target);
    }
    this.night = new NightFx(world, this.def);
    this.snow.visible = this.def.snow;
    this.group.add(this.foes.group, this.rise.group, this.snow, stars(), this.night.group, this.embers.group);
    const night = this.square;
    import('./foerig.ts').then((m) => {
      this.rigs = new m.RiggedFoes(night);
      this.group.add(this.rigs.group);
    }, () => undefined);
  }

  private open(gate: number): boolean {
    const live = this.world.live;
    if (!live) return false;
    return gate < this.def.doors.length ? (live.doors & (1 << gate)) !== 0 : false;
  }

  private shown(g: Gate): boolean {
    const live = this.world.live;
    if (!live) return true;
    return g.gate < this.def.doors.length ? !this.open(g.gate) : g.slat < live.boards[g.gate - this.def.doors.length];
  }

  // The torch rides the eye and points where it looks.
  aimTorch(x: number, y: number, z: number, yaw: number, pitch: number): void {
    const cp = Math.cos(pitch);
    this.torch.position.set(x, y - 0.1, z);
    this.torch.target.position.set(x - Math.sin(yaw) * cp * 5, y - 0.1 + Math.sin(pitch) * 5, z - Math.cos(yaw) * cp * 5);
    this.torch.target.updateMatrixWorld();
  }

  setPixels(tall: number): void {
    (this.snow.material as ShaderMaterial).uniforms.tall.value = tall;
    this.embers.setPixels(tall);
  }

  // What the night is doing: the gifts lying about and which special wave it is.
  setNight(drops: Drop[], special: number, traps: number[] = [], exit = 0): void {
    this.drops = drops;
    this.special = special;
    this.traps = traps;
    this.exit = exit;
  }

  // What the mystery crate is holding out.
  setBox(box: number): void {
    this.box.set(box);
  }

  // What the generator and the lamp are doing and where the lamp's beam is pointing.
  setLamp(grid: number, beam: number): void {
    this.grid = grid;
    this.beamAt = beam;
  }

  // Returns how dark the night has gone, 0 to 1, so the scene can dim its own light to match.
  update(views: FoeView[], dt: number): number {
    this.dark += ((this.special === SPECIAL_BLACKOUT ? 1 : 0) - this.dark) * Math.min(1, dt * 1.5);
    this.storm += ((this.special === SPECIAL_WHITEOUT ? 1 : 0) - this.storm) * Math.min(1, dt * 1.5);
    (this.snow.material as ShaderMaterial).uniforms.storm.value = this.storm;
    this.night.update(views, this.drops, dt, this.traps, this.exit);
    for (const g of this.gates) {
      const now = this.shown(g);
      if (g.was && !now && g.gate >= this.def.doors.length) this.throwChip(g);
      g.was = now;
      g.mesh.visible = now;
    }
    for (const c of this.chips) {
      if (c.life <= 0) continue;
      c.life -= dt;
      c.vy = c.mesh.position.y > 0.08 ? c.vy - 9 * dt : 0;
      c.mesh.position.x += c.vx * dt;
      c.mesh.position.y = Math.max(0.07, c.mesh.position.y + c.vy * dt);
      c.mesh.position.z += c.vz * dt;
      c.mesh.rotation.z += c.spin * dt;
      if (c.life <= 0) c.mesh.visible = false;
    }
    this.flicker += dt;
    this.lit += ((this.grid === 2 ? 1 : 0) - this.lit) * Math.min(1, dt * 1.2);
    this.lights.forEach((l, i) => {
      const lamp = this.lamps[i];
      const base = lamp.power * this.lampScale;
      const warm = i < 4 || lamp.warm;
      const steady = lamp.fire ? 0.82 + 0.18 * Math.sin(this.flicker * 17 + i * 3.1) * Math.sin(this.flicker * 5.3 + i) : warm ? 0.93 + 0.07 * Math.sin(this.flicker * 9 + i * 2.1) * Math.sin(this.flicker * 3.7 + i) : 1;
      // The rooms are dim until the generator runs and the lighthouse lamp only burns once it is lit.
      const power = i === this.def.towerLamp ? this.lit : warm && this.grid === 0 && this.def.dimStart ? 0.4 : 1;
      l.intensity = base * steady * power * (1 - 0.92 * this.dark) * (1 - 0.35 * this.storm);
    });
    this.beam.visible = this.lit > 0.05 && !this.square;
    this.beam.rotation.y = -this.beamAt;
    (this.beam.material as MeshBasicMaterial).opacity = 0.28 * this.lit;
    this.embers.update(dt);
    this.rise.update(views, dt);
    this.box.update(dt);
    if (this.rigs?.ready) {
      this.foes.hide();
      this.rigs.update(views, dt);
    } else this.foes.update(views, dt);
    return this.dark;
  }

  private throwChip(g: Gate): void {
    const o = this.def.openings[g.gate - this.def.doors.length];
    const c = this.chips.find((k) => k.life <= 0) ?? this.chips[0];
    c.mesh.position.copy(g.mesh.position);
    c.mesh.rotation.set(0, o.dx === 0 ? 0 : Math.PI / 2, 0);
    c.life = 3;
    c.vx = -o.dx * (1.5 + Math.random() * 1.5) + (Math.random() - 0.5) * 0.8;
    c.vz = -o.dz * (1.5 + Math.random() * 1.5) + (Math.random() - 0.5) * 0.8;
    c.vy = 1.5 + Math.random();
    c.spin = (Math.random() - 0.5) * 8;
    c.mesh.visible = true;
  }
}

// The floor the lighthouse lamp is burning, a flat wedge from the foot of the tower: it turns with the beam.
function beamWedge(): Mesh {
  const g = new BufferGeometry();
  const steps = 8;
  const pos: number[] = [0, 0.3, 0];
  for (let i = 0; i <= steps; i++) {
    const a = -LAMP_ARC + (2 * LAMP_ARC * i) / steps;
    pos.push(Math.cos(a) * LAMP_REACH, 0.3, Math.sin(a) * LAMP_REACH);
  }
  const idx: number[] = [];
  for (let i = 1; i <= steps; i++) idx.push(0, i, i + 1);
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  const m = new Mesh(g, new MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide }));
  m.visible = false;
  m.frustumCulled = false;
  return m;
}
