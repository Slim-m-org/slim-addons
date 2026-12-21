import { AdditiveBlending, BufferAttribute, BufferGeometry, Group, Points, ShaderMaterial } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import type { Lamp } from '../survival/layoutdef.ts';

const SPARKS = 14;
const SMOKE = 5;

// Sparks and a thin column of smoke over every fire; the rise is done in the vertex shader so a fire costs no per-frame work.
export class Embers {
  readonly group = new Group();
  private readonly uniforms = { uTime: { value: 0 }, tall: { value: 720 } };

  constructor(lamps: readonly Lamp[]) {
    const rnd = mulberry32(12);
    const fires = lamps.filter((l) => l.fire);
    const build = (n: number, smoke: boolean): Points => {
      const pos = new Float32Array(fires.length * n * 4);
      fires.forEach((f, i) => {
        for (let k = 0; k < n; k++) pos.set([f.x + (rnd() - 0.5) * 0.4, f.y + 0.3, f.z + (rnd() - 0.5) * 0.4, rnd()], (i * n + k) * 4);
      });
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(new Float32Array(pos.length / 4 * 3).map((_, j) => pos[Math.floor(j / 3) * 4 + (j % 3)]), 3));
      g.setAttribute('seed', new BufferAttribute(new Float32Array(pos.length / 4).map((_, j) => pos[j * 4 + 3]), 1));
      const mat = new ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: `uniform float uTime; uniform float tall; attribute float seed; varying float vA; void main() { float t = fract(uTime * ${smoke ? '0.12' : '0.35'} + seed); vec3 p = position + vec3(sin(seed * 40.0 + t * 5.0) * ${smoke ? '0.5' : '0.3'} * t, t * ${smoke ? '4.0' : '2.6'}, cos(seed * 31.0 + t * 4.0) * ${smoke ? '0.5' : '0.3'} * t); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; vA = (1.0 - t) * ${smoke ? '0.16' : '1.0'}; gl_PointSize = max(${smoke ? '4.0' : '2.0'}, ${smoke ? '0.7' : '0.05'} * (1.0 + t * ${smoke ? '2.0' : '0.0'}) * tall * projectionMatrix[1][1] / -v.z); }`,
        fragmentShader: `varying float vA; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = max(0.0, 1.0 - d) * vA; gl_FragColor = vec4(${smoke ? 'vec3(0.25, 0.26, 0.3)' : 'vec3(2.4, 1.0, 0.3)'}, a); }`,
        transparent: true, depthWrite: false, blending: smoke ? undefined : AdditiveBlending,
      });
      const pts = new Points(g, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 21;
      return pts;
    };
    this.group.add(build(SPARKS, false), build(SMOKE, true));
  }

  update(dt: number): void {
    this.uniforms.uTime.value += dt;
  }

  setPixels(tall: number): void {
    this.uniforms.tall.value = tall;
  }
}
