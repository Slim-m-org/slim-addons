import {
  DataTexture, DepthTexture, FloatType, GLSL3, HalfFloatType, Matrix4, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RGBAFormat, RedFormat,
  RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderTarget, type BufferGeometry, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import { TEX_WIDTH, buildBvh, geometryTris, heightGrid, padRows, type Bvh } from './bvh.ts';
import { skyAt, type Look } from './looks.ts';
import { RAY_GLSL } from './rtglsl.ts';
import { MAX_CAPS } from './rtshared.ts';
import { rtu } from './rtshared.ts';
import { air } from './surface.ts';
import type { World } from '../world.ts';

// Layer of everything solid, which is what the depth and normal pass draws.
export const SOLID_LAYER = 2;
const BLUE = 32;

const QUAD = 'varying vec2 at; void main() { at = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const NORMALS_V = /* glsl */`
varying vec3 vN;
void main() {
  vec3 n = normal;
  vec4 p = vec4( position, 1.0 );
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3( instanceMatrix ) * n;
  #endif
  vN = normalize( mat3( modelMatrix ) * n );
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * p;
}`;

const NORMALS_F = 'varying vec3 vN; void main() { gl_FragColor = vec4( normalize( vN ) * 0.5 + 0.5, 1.0 ); }';

const SHARED = /* glsl */`
uniform sampler2D uDepth;
uniform sampler2D uNormal;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec2 uSize;
varying vec2 at;
layout( location = 0 ) out highp vec4 oA;
layout( location = 1 ) out highp vec4 oB;
// The depth sky pixels get, so nothing ever matches them.
const float SKY_FAR = 1e4;
`;

const TRACE = /* glsl */`
${SHARED}
uniform sampler2D uBlue;
uniform sampler2D uHistA;
uniform sampler2D uHistB;
uniform mat4 uPrevVP;
uniform float uFrame;
uniform float uHist;
${RAY_GLSL}

vec2 blue2( int k ) {
  ivec2 p = ivec2( gl_FragCoord.xy ) + ivec2( k * 13, k * 7 );
  vec2 b = texelFetch( uBlue, p & ( ${BLUE - 1} ), 0 ).rg;
  return fract( b + vec2( 0.7548777, 0.5698403 ) * uFrame );
}

mat3 around( vec3 n ) {
  vec3 u = normalize( cross( n, abs( n.y ) < 0.99 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) );
  return mat3( u, cross( n, u ), n );
}

vec3 sunCone( vec2 r ) {
  mat3 b = around( uSunDir );
  float a = 6.2831853 * r.y;
  float k = 0.09 * sqrt( r.x );
  return normalize( uSunDir + ( b[ 0 ] * cos( a ) + b[ 1 ] * sin( a ) ) * k );
}

void main() {
  float raw = texture2D( uDepth, at ).r;
  if ( raw >= 0.99999 ) {
    oA = vec4( 0.0, 0.0, 0.0, 1.0 );
    oB = vec4( 1.0, 60.0, SKY_FAR, 0.0 );
    return;
  }
  vec4 vp = uInvProj * vec4( vec3( at, raw ) * 2.0 - 1.0, 1.0 );
  vp /= vp.w;
  vec3 P = ( uCamWorld * vec4( vp.xyz, 1.0 ) ).xyz;
  float lin = - vp.z;
  vec3 N = normalize( texture2D( uNormal, at ).xyz * 2.0 - 1.0 );
  vec3 O = P + N * ( 0.025 + 0.004 * lin );

  float vis = 0.0;
  if ( dot( N, uSunDir ) > 0.0 ) vis = rtBlocked( O, sunCone( blue2( 0 ) ), 120.0 ) ? 0.0 : 1.0;

  vec2 r = blue2( 1 );
  float k = sqrt( r.x );
  float a = 6.2831853 * r.y;
  vec3 d = around( N ) * vec3( k * cos( a ), k * sin( a ), sqrt( 1.0 - r.x ) );
  vec3 hn;
  float hc;
  float t = bvhHit( O, d, 8.0, false, hn, hc );
  vec3 alb = unpackColor( hc );
  float tg = terrMarch( O, d, min( t, 8.0 ) );
  if ( tg > 0.0 && tg < t ) {
    t = tg;
    hn = terrNormal( ( O + d * t ).xz );
    alb = uTerrCol;
  }
  vec3 bounce = vec3( 0.0 );
  float open = 1.0;
  if ( t < 8.0 ) {
    float reach = 1.0 - smoothstep( 2.5, 8.0, t );
    open = 1.0 - reach;
    vec3 Q = O + d * t + hn * 0.03;
    float seen = dot( hn, uSunDir ) > 0.0 && ! rtBlocked( Q, sunCone( blue2( 2 ) ), 60.0 ) ? 1.0 : 0.0;
    bounce = rtLeaving( hn, alb, seen ) * reach * 0.22;
  }
  vec4 sA = vec4( bounce, open );
  vec4 sB = vec4( vis, 0.0, 0.0, 0.0 );

  float len = 0.0;
  if ( uHist > 0.5 ) {
    vec4 pc = uPrevVP * vec4( P, 1.0 );
    vec2 puv = pc.xy / pc.w * 0.5 + 0.5;
    if ( pc.w > 0.0 && all( greaterThan( puv, vec2( 0.0 ) ) ) && all( lessThan( puv, vec2( 1.0 ) ) ) ) {
      vec2 pp = puv * uSize - 0.5;
      ivec2 b = ivec2( floor( pp ) );
      vec2 f = pp - floor( pp );
      vec4 hA = vec4( 0.0 );
      vec4 hB = vec4( 0.0 );
      float w = 0.0;
      for ( int i = 0; i < 4; i ++ ) {
        ivec2 o = ivec2( i & 1, i >> 1 );
        ivec2 c = clamp( b + o, ivec2( 0 ), ivec2( uSize ) - 1 );
        vec4 B = texelFetch( uHistB, c, 0 );
        float wt = ( o.x == 1 ? f.x : 1.0 - f.x ) * ( o.y == 1 ? f.y : 1.0 - f.y );
        wt *= abs( B.z - pc.w ) < 0.012 * pc.w + 0.03 ? 1.0 : 0.0;
        hA += texelFetch( uHistA, c, 0 ) * wt;
        hB += B * wt;
        w += wt;
      }
      if ( w > 0.3 ) {
        hA /= w;
        hB /= w;
        len = hB.y;
        float alpha = max( 1.0 / ( len + 1.0 ), 0.03 );
        sA = mix( hA, sA, alpha );
        sB.x = mix( hB.x, sB.x, alpha );
      }
    }
  }
  oA = sA;
  oB = vec4( sB.x, min( len + 1.0, 60.0 ), lin, 0.0 );
}`;

// Smooths what the frames gathered, trusting neighbours only on the same surface; where little has gathered it reaches further.
const DENOISE = /* glsl */`
${SHARED}
uniform sampler2D uA;
uniform sampler2D uB;
void main() {
  ivec2 c = ivec2( gl_FragCoord.xy );
  vec4 cB = texelFetch( uB, c, 0 );
  if ( cB.z >= SKY_FAR ) { oA = texelFetch( uA, c, 0 ); oB = cB; return; }
  vec3 N = normalize( texelFetch( uNormal, c, 0 ).xyz * 2.0 - 1.0 );
  int step = cB.y < 4.0 ? 3 : cB.y < 12.0 ? 2 : 1;
  vec4 sumA = vec4( 0.0 );
  float sumV = 0.0;
  float total = 0.0;
  const float kern[ 5 ] = float[ 5 ]( 1.0, 4.0, 6.0, 4.0, 1.0 );
  for ( int j = -2; j <= 2; j ++ ) for ( int i = -2; i <= 2; i ++ ) {
    ivec2 q = clamp( c + ivec2( i, j ) * step, ivec2( 0 ), ivec2( uSize ) - 1 );
    vec4 qB = texelFetch( uB, q, 0 );
    vec3 qN = normalize( texelFetch( uNormal, q, 0 ).xyz * 2.0 - 1.0 );
    float w = kern[ i + 2 ] * kern[ j + 2 ];
    w *= pow( max( dot( N, qN ), 0.0 ), 32.0 );
    w *= max( 0.0, 1.0 - abs( qB.z - cB.z ) / ( 0.02 * cB.z + 0.04 ) );
    sumA += texelFetch( uA, q, 0 ) * w;
    sumV += qB.x * w;
    total += w;
  }
  if ( total < 1e-4 ) { oA = texelFetch( uA, c, 0 ); oB = cB; return; }
  oA = sumA / total;
  oB = vec4( sumV / total, cB.y, cB.z, 0.0 );
}`;

// Void and cluster style noise on a small square, made by always putting the next point as far from the others as the grid allows.
function blueNoise(): DataTexture {
  const n = BLUE;
  const out = new Uint8Array(n * n * 4);
  let seed = 12345;
  const rnd = (): number => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let channel = 0; channel < 2; channel++) {
    const placed: Array<[number, number]> = [];
    const taken = new Uint8Array(n * n);
    for (let rank = 0; rank < n * n; rank++) {
      let best = -1;
      let bestD = -1;
      const tries = rank === 0 ? 1 : 10;
      for (let k = 0; k < tries; k++) {
        let x = Math.floor(rnd() * n);
        let y = Math.floor(rnd() * n);
        while (taken[y * n + x]) {
          x = (x + 1) % n;
          if (x === 0) y = (y + 1) % n;
        }
        let near = Infinity;
        for (const [px, py] of placed) {
          const dx = Math.min(Math.abs(px - x), n - Math.abs(px - x));
          const dy = Math.min(Math.abs(py - y), n - Math.abs(py - y));
          near = Math.min(near, dx * dx + dy * dy);
        }
        if (near > bestD) {
          bestD = near;
          best = y * n + x;
        }
      }
      taken[best] = 1;
      placed.push([best % n, Math.floor(best / n)]);
      out[best * 4 + channel] = Math.round((rank / (n * n - 1)) * 255);
    }
  }
  const t = new DataTexture(out, n, n, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}

// The tree depends only on the geometry, so ray traced light switched off and on again does not rebuild it.
const trees = new WeakMap<BufferGeometry, Bvh>();

const pair = (w: number, h: number): WebGLRenderTarget => {
  const t = new WebGLRenderTarget(w, h, { count: 2, type: HalfFloatType, format: RGBAFormat, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
  return t;
};

// Light worked out by following rays through the map's triangles and terrain: soft sun shadows, occlusion with one bounce of colour.
// It runs at half the screen's size and builds up over frames, so it is smoothed and re-projected rather than drawn raw.
export class RayLight {
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly normals: ShaderMaterial;
  private readonly trace: ShaderMaterial;
  private readonly denoise: ShaderMaterial;
  private readonly blue = blueNoise();
  private pre: WebGLRenderTarget | null = null;
  private hist: WebGLRenderTarget[] = [];
  private out: WebGLRenderTarget | null = null;
  private cur = 0;
  private frame = 0;
  private have = false;
  private readonly prevVP = new Matrix4();
  private readonly nowVP = new Matrix4();
  private owned: DataTexture[] = [];
  private w = 1;
  private h = 1;
  // Rays are traced at 1 over this of the screen's size along each side; the materials blend the samples back up by depth.
  div = 2;

  constructor() {
    const base = { vertexShader: QUAD, depthTest: false, depthWrite: false, blending: NoBlending, glslVersion: GLSL3 } as const;
    this.normals = new ShaderMaterial({ vertexShader: NORMALS_V, fragmentShader: NORMALS_F });
    const shared = (): Record<string, { value: unknown }> => ({
      uDepth: { value: null }, uNormal: { value: null }, uInvProj: { value: new Matrix4() }, uCamWorld: { value: new Matrix4() }, uSize: { value: new Vector2() },
    });
    this.trace = new ShaderMaterial({
      ...base, fragmentShader: TRACE,
      uniforms: { ...shared(), ...air, ...rtu, uBlue: { value: this.blue }, uHistA: { value: null }, uHistB: { value: null }, uPrevVP: { value: this.prevVP }, uFrame: { value: 0 }, uHist: { value: 0 } },
    });
    this.denoise = new ShaderMaterial({ ...base, fragmentShader: DENOISE, uniforms: { ...shared(), uA: { value: null }, uB: { value: null } } });
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  // Uploads the map's triangles and terrain heights, and the light the rays see when they land.
  setWorld(world: World, look: Look, geos: BufferGeometry[]): void {
    for (const t of this.owned) t.dispose();
    let bvh = trees.get(geos[0]);
    if (!bvh) trees.set(geos[0], (bvh = buildBvh(geos.flatMap(geometryTris))));
    const make = (data: Float32Array, texels: number): DataTexture => {
      const rows = padRows(data, texels);
      const t = new DataTexture(rows.data, TEX_WIDTH, rows.height, RGBAFormat, FloatType);
      t.minFilter = t.magFilter = NearestFilter;
      t.needsUpdate = true;
      return t;
    };
    rtu.uBvh.value = make(bvh.nodes, bvh.nodeCount * 2);
    rtu.uTris.value = make(bvh.tris, bvh.triCount * 3);
    const terrain = world.terrain;
    const grid = terrain ? heightGrid(terrain) : new Float32Array(1);
    const n = terrain ? terrain.n : 1;
    const height = new DataTexture(grid, n, n, RedFormat, FloatType);
    height.minFilter = height.magFilter = NearestFilter;
    height.needsUpdate = true;
    rtu.uHeight.value = height;
    this.owned = [rtu.uBvh.value as DataTexture, rtu.uTris.value as DataTexture, height];
    rtu.uTerr.value.set(terrain ? terrain.extent : 0, terrain ? terrain.cell : 1, n, terrain ? 1 : 0);
    rtu.uTerrTop.value = terrain ? Math.max(...grid) + 0.5 : 0;
    rtu.uSunCol.value.set(...look.sun);
    rtu.uZenith.value.set(...look.zenith);
    const [up, down] = [[0, 1, 0], [0, -1, 0]].map((nrm) => ambient(look, nrm as [number, number, number]));
    rtu.uAmbUp.value.set(...up);
    rtu.uAmbDown.value.set(...down);
    this.have = false;
  }

  // Players are not in the tree, so a mirror sees them as capsules: each is feet, head and radius, plus a packed colour.
  setPlayers(caps: Array<{ x: number; y: number; z: number; tall: number; color: number }>): void {
    const n = Math.min(MAX_CAPS, caps.length);
    rtu.uCapN.value = n;
    for (let i = 0; i < n; i++) {
      const c = caps[i];
      rtu.uCaps.value[i * 2].set(c.x, c.y + 0.3, c.z, 0.3);
      rtu.uCaps.value[i * 2 + 1].set(c.x, c.y + c.tall - 0.3, c.z, c.color);
    }
  }

  resize(sw: number, sh: number, drawnW: number, drawnH: number): void {
    const w = Math.max(1, Math.ceil(sw / this.div));
    const h = Math.max(1, Math.ceil(sh / this.div));
    rtu.uDrawn.value.set(drawnW, drawnH);
    if (w === this.w && h === this.h && this.pre) return;
    this.free();
    this.w = w;
    this.h = h;
    this.pre = new WebGLRenderTarget(w, h, { type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter });
    const d = new DepthTexture(w, h, UnsignedIntType);
    d.minFilter = d.magFilter = NearestFilter;
    this.pre.depthTexture = d;
    this.hist = [pair(w, h), pair(w, h)];
    this.out = pair(w, h);
    rtu.uRtSize.value.set(w, h);
    this.have = false;
  }

  private free(): void {
    this.pre?.depthTexture?.dispose();
    for (const t of [this.pre, ...this.hist, this.out]) t?.dispose();
    this.pre = this.out = null;
    this.hist = [];
  }

  private run(renderer: WebGLRenderer, material: ShaderMaterial, into: WebGLRenderTarget): void {
    this.quad.material = material;
    renderer.setRenderTarget(into);
    renderer.render(this.scene, this.camera);
  }

  // Draws depth and normals of everything solid, traces, and leaves the result in the shared uniforms for the next scene pass.
  update(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera): void {
    const pre = this.pre!;
    const mask = camera.layers.mask;
    camera.layers.set(SOLID_LAYER);
    scene.overrideMaterial = this.normals;
    const shadows = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(pre);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.shadowMap.enabled = shadows;
    scene.overrideMaterial = null;
    camera.layers.mask = mask;

    const prev = this.hist[this.cur];
    const next = this.hist[1 - this.cur];
    const size = new Vector2(this.w, this.h);
    for (const m of [this.trace, this.denoise]) {
      const u = m.uniforms;
      u.uDepth.value = pre.depthTexture;
      u.uNormal.value = pre.texture;
      u.uInvProj.value.copy(camera.projectionMatrixInverse);
      u.uCamWorld.value.copy(camera.matrixWorld);
      u.uSize.value.copy(size);
    }
    const t = this.trace.uniforms;
    t.uHistA.value = prev.textures[0];
    t.uHistB.value = prev.textures[1];
    t.uFrame.value = this.frame++ % 64;
    t.uHist.value = this.have ? 1 : 0;
    this.run(renderer, this.trace, next);
    const d = this.denoise.uniforms;
    d.uA.value = next.textures[0];
    d.uB.value = next.textures[1];
    this.run(renderer, this.denoise, this.out!);
    rtu.uRtA.value = this.out!.textures[0];
    rtu.uRtB.value = this.out!.textures[1];
    this.nowVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.prevVP.copy(this.nowVP);
    this.cur = 1 - this.cur;
    this.have = true;
  }

  // Forget what was gathered, for a jump of the camera or a new map.
  restart(): void {
    this.have = false;
  }

  dispose(): void {
    this.free();
    this.quad.geometry.dispose();
    for (const m of [this.normals, this.trace, this.denoise]) m.dispose();
    for (const t of this.owned) t.dispose();
    this.blue.dispose();
    for (const m of [this.normals, this.trace, this.denoise, this.quad.geometry]) m.dispose();
    for (const u of [rtu.uBvh, rtu.uTris, rtu.uHeight, rtu.uRtA, rtu.uRtB]) u.value = null;
  }
}

// Cosine-weighted average of the sky over a hemisphere around `n`, as the radiance a surface that way would collect, tinted like the harmonics.
function ambient(look: Look, n: [number, number, number]): [number, number, number] {
  const sum: [number, number, number] = [0, 0, 0];
  const total = 300;
  const side: [number, number, number] = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = [n[1] * side[2] - n[2] * side[1], n[2] * side[0] - n[0] * side[2], n[0] * side[1] - n[1] * side[0]];
  const ul = Math.hypot(u[0], u[1], u[2]);
  const ux = u.map((v) => v / ul);
  const vx = [n[1] * ux[2] - n[2] * ux[1], n[2] * ux[0] - n[0] * ux[2], n[0] * ux[1] - n[1] * ux[0]];
  for (let i = 0; i < total; i++) {
    const r = Math.sqrt((i + 0.5) / total);
    const a = i * 2.399963;
    const k = Math.sqrt(1 - r * r);
    const d: [number, number, number] = [0, 1, 2].map((c) => ux[c] * r * Math.cos(a) + vx[c] * r * Math.sin(a) + n[c] * k) as [number, number, number];
    const raw = skyAt(look, d);
    const grey = raw[0] * 0.3 + raw[1] * 0.5 + raw[2] * 0.2;
    for (let c = 0; c < 3; c++) sum[c] += ((raw[c] * 0.55 + grey * 0.45) * 1.25) / total;
  }
  return sum;
}
