import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, Points, ShaderMaterial } from 'three';
import { mulberry32 } from '../../../../../web-shared/src/util.ts';
import { GeoBuilder } from './geo.ts';
import { air, dress } from './surface.ts';

const TOP = 9.7;
const EDGE = 44;

const BANDS = [0xb7704a, 0xd09a63, 0xa85c3e, 0xc88d5c, 0x9a5238, 0xd8b078, 0xb06a46];

// A flat-topped mesa: stacked ledges, each a little narrower, banded in rust and sand.
function mesa(g: GeoBuilder, x: number, z: number, w: number, d: number, h: number, rnd: () => number): void {
  const tiers = 3 + Math.floor(rnd() * 3);
  let y = 0;
  for (let i = 0; i < tiers; i++) {
    const t = (h / tiers) * (0.7 + rnd() * 0.6);
    const k = 1 - i * 0.13;
    const a = (w * k) / 2;
    const c = (d * k) / 2;
    const jitter = (): number => (rnd() - 0.5) * 0.12;
    g.block(x - a, y, z - c, x + a, y + t, z + c, BANDS[Math.floor(rnd() * BANDS.length)], Math.min(a, c) * 0.25 + jitter() * 4, jitter());
    y += t;
  }
}

// The country past the pit: a plain of dunes, mesas on the horizon and a few spires, all out of reach.
export function buildDesert(): Group {
  const group = new Group();
  const rnd = mulberry32(88);
  const g = new GeoBuilder();
  g.inside = [0, -1e5, 0];
  const RINGS = 14;
  const SPOKES = 72;
  const dune = (x: number, z: number): number => {
    const t = Math.max(0, Math.min(1, (Math.max(Math.abs(x), Math.abs(z)) - EDGE) / 90));
    return TOP + t * (2.2 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) + 1.2 * Math.sin(x * 0.07 + z * 0.05) + Math.max(0, Math.hypot(x, z) - 330) * 0.012);
  };
  const at = (r: number, s: number): number[] => {
    const a = ((s % SPOKES) / SPOKES) * Math.PI * 2 + (r & 1 ? Math.PI / SPOKES : 0);
    const d = 25 + 1200 * (r / RINGS) ** 2.1;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    return [x, dune(x, z), z];
  };
  const sand = new Color(0xd8b985);
  const paint = (a: number[], b: number[], c: number[]): Color => {
    const k = 0.9 + ((a[0] * 0.013 + a[2] * 0.017 + b[1] * 0.4) % 1) * 0.16;
    return sand.clone().lerp(new Color(0xc79862), Math.max(0, Math.min(1, (a[1] - TOP) * 0.25 + 0.2))).multiplyScalar(k + (c[1] > b[1] ? 0.03 : 0));
  };
  for (let r = 0; r < RINGS; r++) {
    for (let s = 0; s < SPOKES; s++) {
      const a = at(r, s);
      const b = at(r, s + 1);
      const c = at(r + 1, s);
      const d = at(r + 1, s + 1);
      if ([a, b, c, d].every((v) => Math.max(Math.abs(v[0]), Math.abs(v[2])) < EDGE + 1)) continue;
      if (r & 1) {
        g.tri(a, b, d, paint(a, b, d));
        g.tri(a, d, c, paint(a, d, c));
      } else {
        g.tri(a, b, c, paint(a, b, c));
        g.tri(b, d, c, paint(b, d, c));
      }
    }
  }
  // The flat shelf of sand between the pit's lip and the dunes.
  const inner = 26;
  for (const [x0, z0, x1, z1] of [[-EDGE, -EDGE, EDGE, -inner], [-EDGE, inner, EDGE, EDGE], [-EDGE, -inner, -inner, inner], [inner, -inner, EDGE, inner]]) {
    g.quad([x0, TOP, z0], [x0, TOP, z1], [x1, TOP, z1], [x1, TOP, z0], new Color(0xd9bd8c));
  }
  const land = new Mesh(g.build(), dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.25 }));
  group.add(land);

  const m = new GeoBuilder();
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.2;
    const d = 230 + rnd() * 380;
    const h = 22 + rnd() * 60;
    const x = Math.cos(a) * d;
    const z = Math.sin(a) * d;
    mesa(m, x, z, 50 + rnd() * 110, 40 + rnd() * 80, h, rnd);
    if (i % 3 === 0) mesa(m, x + 70, z - 40, 20 + rnd() * 20, 20 + rnd() * 20, h * 0.6, rnd);
  }
  for (let i = 0; i < 12; i++) {
    const a = rnd() * Math.PI * 2;
    const d = 120 + rnd() * 160;
    m.bar([Math.cos(a) * d, dune(Math.cos(a) * d, Math.sin(a) * d) - 1, Math.sin(a) * d], [Math.cos(a) * d + 1, 12 + rnd() * 16, Math.sin(a) * d], 6 + rnd() * 5, 2.4, 7, BANDS[i % BANDS.length]);
  }
  group.add(new Mesh(m.build(), dress(new MeshLambertMaterial({ vertexColors: true }), { grain: 0.3 })));
  return group;
}

const DUST_V = /* glsl */`
uniform float uTime;
varying float vFade;
void main() {
  vec3 p = position;
  float t = uTime * 0.6;
  p.x = mod( p.x + t * ( 2.2 + position.y * 0.1 ) + 30.0, 60.0 ) - 30.0;
  p.z = mod( p.z + t * 0.7 + sin( t * 0.5 + position.x ) * 2.0 + 30.0, 60.0 ) - 30.0;
  p.y += sin( t * 1.3 + position.x * 0.7 + position.z * 0.5 ) * 0.4;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mv;
  float near = clamp( ( -mv.z - 0.5 ) / 2.0, 0.0, 1.0 );
  vFade = near * ( 1.0 - clamp( ( -mv.z ) / 34.0, 0.0, 1.0 ) );
  gl_PointSize = ( 70.0 + 120.0 * fract( position.x * 3.7 ) ) / max( -mv.z, 1.0 );
}`;

const DUST_F = /* glsl */`
uniform vec3 uColor;
varying float vFade;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float a = smoothstep( 0.5, 0.0, length( q ) ) * vFade * 0.2;
  gl_FragColor = vec4( uColor, a );
}`;

// Grains and puffs drifting through the yard on the wind; positions wrap in the shader, so nothing is updated per frame.
export function buildDust(): Points {
  const rnd = mulberry32(5);
  const n = 700;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 60;
    pos[i * 3 + 1] = 1 + rnd() * 11;
    pos[i * 3 + 2] = (rnd() - 0.5) * 60;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  const mat = new ShaderMaterial({
    uniforms: { uTime: air.uTime, uColor: { value: new Color(1.5, 1.1, 0.7) } },
    vertexShader: DUST_V, fragmentShader: DUST_F, transparent: true, depthWrite: false, blending: AdditiveBlending,
  });
  const pts = new Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}
