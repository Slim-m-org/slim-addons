import {
  AdditiveBlending, DepthTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RedFormat,
  Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType, Vector2, Vector3, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import type { Look } from './looks.ts';
import { air } from './surface.ts';

export interface PostLevel {
  // Dark corners and contact shadows: 0 off, otherwise samples per pixel.
  occlusion: number;
  bloom: boolean;
  shafts: boolean;
  samples: number;
}

// The gun in hand is drawn into the nearest sliver of depth, so the passes below can tell it from the world.
export const HAND_DEPTH = 0.02;
const MIPS = 5;

const QUAD = 'varying vec2 at; void main() { at = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const OCCLUSION = /* glsl */`
varying vec2 at;
uniform highp sampler2D depth;
uniform mat4 unproject;
uniform mat4 project;
uniform vec2 texel;
vec3 spot( vec2 uv ) {
  vec4 p = unproject * vec4( vec3( uv, texture2D( depth, uv ).r ) * 2.0 - 1.0, 1.0 );
  return p.xyz / p.w;
}
void main() {
  float raw = texture2D( depth, at ).r;
  vec3 p = spot( at );
  float far = - p.z;
  if ( raw >= 0.99999 || raw < ${HAND_DEPTH.toFixed(3)} || far > 70.0 ) { gl_FragColor = vec4( 1.0 ); return; }
  vec3 l = p - spot( at - vec2( texel.x, 0.0 ) );
  vec3 r = spot( at + vec2( texel.x, 0.0 ) ) - p;
  vec3 d = p - spot( at - vec2( 0.0, texel.y ) );
  vec3 u = spot( at + vec2( 0.0, texel.y ) ) - p;
  vec3 n = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( d.z ) < abs( u.z ) ? d : u ) );
  float reach = 0.85;
  float turn = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831;
  float wide = reach * project[ 1 ][ 1 ] * 0.5 / far;
  wide = min( wide, 0.22 );
  float shut = 0.0;
  for ( int i = 0; i < TAPS; i ++ ) {
    float t = ( float( i ) + 0.5 ) / float( TAPS );
    float a = turn + float( i ) * 2.3999632;
    vec2 uv = at + vec2( cos( a ) * texel.x / texel.y, sin( a ) ) * wide * sqrt( t );
    vec3 v = spot( uv ) - p;
    float q = dot( v, v );
    float facing = max( dot( v, n ) - 0.012 - far * 0.0016, 0.0 ) / sqrt( q + 0.0001 );
    shut += facing * max( 0.0, 1.0 - q / ( reach * reach ) );
  }
  float open = 1.0 - min( 1.0, 2.5 * shut / float( TAPS ) );
  gl_FragColor = vec4( mix( open, 1.0, smoothstep( 45.0, 70.0, far ) ) );
}`;

const SMOOTH = /* glsl */`
varying vec2 at;
uniform sampler2D picture;
uniform highp sampler2D depth;
uniform vec2 texel;
uniform vec2 planes;
float far( vec2 uv ) { return planes.x * planes.y / ( planes.y - texture2D( depth, uv ).r * ( planes.y - planes.x ) ); }
void main() {
  float here = far( at );
  float sum = 0.0;
  float total = 0.0;
  for ( int i = -2; i < 2; i ++ ) for ( int j = -2; j < 2; j ++ ) {
    vec2 uv = at + ( vec2( float( i ), float( j ) ) + 0.5 ) * texel;
    float w = max( 0.001, 1.0 - abs( far( uv ) - here ) * 4.0 / ( 0.4 + here * 0.06 ) );
    sum += texture2D( picture, uv ).r * w;
    total += w;
  }
  gl_FragColor = vec4( sum / total );
}`;

const SHRINK = /* glsl */`
varying vec2 at;
uniform sampler2D picture;
uniform vec2 texel;
uniform float first;
vec3 take( vec2 o ) {
  vec3 c = min( texture2D( picture, at + o * texel ).rgb, vec3( 40.0 ) );
  if ( first > 0.5 ) {
    float m = max( c.r, max( c.g, c.b ) );
    c *= max( m - 1.9, 0.0 ) / max( m, 0.001 );
    c /= 1.0 + 0.25 * max( c.r, max( c.g, c.b ) );
  }
  return c;
}
void main() {
  vec3 c = take( vec2( 0.0 ) ) * 4.0 + take( vec2( -1.0, -1.0 ) ) + take( vec2( 1.0, -1.0 ) ) + take( vec2( -1.0, 1.0 ) ) + take( vec2( 1.0, 1.0 ) );
  gl_FragColor = vec4( c / 8.0, 1.0 );
}`;

const GROW = /* glsl */`
varying vec2 at;
uniform sampler2D picture;
uniform vec2 texel;
void main() {
  vec3 c = vec3( 0.0 );
  for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) {
    float w = ( i == 0 ? 2.0 : 1.0 ) * ( j == 0 ? 2.0 : 1.0 );
    c += texture2D( picture, at + vec2( float( i ), float( j ) ) * texel ).rgb * w;
  }
  gl_FragColor = vec4( c / 16.0 * 0.85, 1.0 );
}`;

const SHAFTS = /* glsl */`
varying vec2 at;
uniform highp sampler2D depth;
uniform vec2 sun;
uniform float aspect;
void main() {
  vec2 step2 = ( sun - at ) / 28.0 * 0.92;
  float jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  vec2 p = at + step2 * jitter;
  float sum = 0.0;
  float w = 1.0;
  for ( int i = 0; i < 28; i ++ ) {
    vec2 off = ( p - sun ) * vec2( aspect, 1.0 );
    sum += step( 0.99999, texture2D( depth, clamp( p, 0.001, 0.999 ) ).r ) * exp( - dot( off, off ) * 5.0 ) * w;
    w *= 0.965;
    p += step2;
  }
  gl_FragColor = vec4( sum / 18.0 );
}`;

const FINISH = /* glsl */`
varying vec2 at;
uniform sampler2D picture;
uniform sampler2D dark;
uniform sampler2D bright;
uniform sampler2D beams;
uniform vec3 glow;
uniform float beamPower;
uniform vec2 beamStep;
uniform float exposure;
uniform float hurt;
uniform float aoPower;
uniform float aspect;
uniform float clock;
// Stephen Hill's fit of the ACES film curve.
vec3 film( vec3 c ) {
  c = mat3( 0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777 ) * c;
  c = ( c * ( c + 0.0245786 ) - 0.000090537 ) / ( c * ( 0.983729 * c + 0.4329510 ) + 0.238081 );
  return clamp( mat3( 1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602 ) * c, 0.0, 1.0 );
}
void main() {
  vec3 c = texture2D( picture, at ).rgb;
  #ifdef USE_DARK
    float ao = texture2D( dark, at ).r;
    c *= mix( vec3( 1.0 ), mix( vec3( 0.2, 0.22, 0.28 ), vec3( 1.0 ), ao ), aoPower );
  #endif
  #ifdef USE_BEAMS
    vec2 b = beamStep * 1.5;
    float beam = texture2D( beams, at ).r * 0.2 + ( texture2D( beams, at + b ).r + texture2D( beams, at - b ).r + texture2D( beams, at + vec2( b.x, - b.y ) ).r + texture2D( beams, at + vec2( - b.x, b.y ) ).r ) * 0.2;
    c += glow * beam * beamPower;
  #endif
  #ifdef USE_BRIGHT
    c += texture2D( bright, at ).rgb * 0.17;
  #endif
  c = film( c * exposure * 1.7 );
  float grey = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = mix( vec3( grey ), c, 1.1 - 0.75 * hurt );
  vec2 off = ( at - 0.5 ) * vec2( mix( 1.0, aspect, 0.5 ), 1.0 );
  c *= 1.0 - ( 0.2 + 0.5 * hurt ) * smoothstep( 0.25, 1.0, length( off ) * 1.15 );
  gl_FragColor = vec4( c, 1.0 );
  #include <colorspace_fragment>
  gl_FragColor.rgb += ( fract( 52.9829189 * fract( dot( gl_FragCoord.xy + clock, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5 ) / 255.0;
}`;

// The frame is drawn in real light levels into a picture that may be larger than the screen. The steps here add what a camera and
// an eye would, then bring it down to the colours and size of the screen in one go.
export class Post {
  private picture: WebGLRenderTarget | null = null;
  private dark: WebGLRenderTarget | null = null;
  private darkSmooth: WebGLRenderTarget | null = null;
  private beams: WebGLRenderTarget | null = null;
  private mips: WebGLRenderTarget[] = [];
  private level: PostLevel = { occlusion: 0, bloom: false, shafts: false, samples: 0 };
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly occlusion: ShaderMaterial;
  private readonly smoother: ShaderMaterial;
  private readonly shrink: ShaderMaterial;
  private readonly grow: ShaderMaterial;
  private readonly shafts: ShaderMaterial;
  private readonly finishing: ShaderMaterial;
  private readonly sunAt = new Vector3();
  private shaftPower = 1;
  private key = '';
  hurt = 0;
  // With ray traced light the screen space occlusion only fills in what the rays cannot see, so it is eased off.
  traced = false;

  constructor() {
    const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, defines: Record<string, unknown> = {}): ShaderMaterial =>
      new ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, defines, depthTest: false, depthWrite: false, blending: NoBlending });
    const texel = (): { value: Vector2 } => ({ value: new Vector2() });
    this.occlusion = pass(OCCLUSION, { depth: { value: null }, unproject: { value: new Matrix4() }, project: { value: new Matrix4() }, texel: texel() }, { TAPS: 10 });
    this.smoother = pass(SMOOTH, { picture: { value: null }, depth: { value: null }, texel: texel(), planes: { value: new Vector2() } });
    this.shrink = pass(SHRINK, { picture: { value: null }, texel: texel(), first: { value: 0 } });
    this.grow = pass(GROW, { picture: { value: null }, texel: texel() });
    this.grow.blending = AdditiveBlending;
    this.grow.transparent = true;
    this.shafts = pass(SHAFTS, { depth: { value: null }, sun: texel(), aspect: { value: 1 } });
    this.finishing = pass(FINISH, {
      picture: { value: null }, dark: { value: null }, bright: { value: null }, beams: { value: null }, glow: air.uGlow, beamPower: { value: 0 }, beamStep: texel(),
      exposure: { value: 1 }, hurt: { value: 0 }, aoPower: { value: 1 }, aspect: { value: 1 }, clock: { value: 0 },
    });
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  setLook(look: Look): void {
    this.finishing.uniforms.exposure.value = look.exposure;
    this.shaftPower = look.shafts;
  }

  get sceneColor(): Texture | null {
    return this.picture?.texture ?? null;
  }

  get sceneDepth(): Texture | null {
    return this.picture?.depthTexture ?? null;
  }

  get size(): string {
    return this.picture ? `${this.picture.width}x${this.picture.height}` : '-';
  }

  // `w` by `h` is what gets drawn; `sw` by `sh` is the screen, which the side pictures follow.
  resize(w: number, h: number, sw: number, sh: number, level: PostLevel, hdr: boolean): void {
    const key = [w, h, sw, sh, level.occlusion, level.bloom, level.shafts, level.samples, hdr].join();
    if (key === this.key) return;
    this.key = key;
    this.level = level;
    this.free();
    const type = hdr ? HalfFloatType : UnsignedByteType;
    const needsDepth = level.occlusion > 0 || level.shafts;
    this.picture = new WebGLRenderTarget(w, h, { type, samples: level.samples, minFilter: LinearFilter, magFilter: LinearFilter });
    if (needsDepth) {
      const d = new DepthTexture(w, h, UnsignedIntType);
      d.minFilter = d.magFilter = NearestFilter;
      this.picture.depthTexture = d;
    }
    const side = (div: number, opts = {}): WebGLRenderTarget =>
      new WebGLRenderTarget(Math.max(1, Math.round(sw / div)), Math.max(1, Math.round(sh / div)), { type, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter, ...opts });
    const single = { type: UnsignedByteType, format: RedFormat };
    if (level.occlusion > 0) {
      const div = level.occlusion > 12 ? 1 : 2;
      this.dark = side(div, single);
      this.darkSmooth = side(div, single);
      this.occlusion.defines.TAPS = level.occlusion;
      this.occlusion.needsUpdate = true;
    }
    if (level.shafts) {
      this.beams = side(4, single);
      this.finishing.uniforms.beamStep.value.set(1 / this.beams.width, 1 / this.beams.height);
    }
    if (level.bloom) this.mips = Array.from({ length: MIPS }, (_, i) => side(2 << i));
    const f = this.finishing;
    f.defines = { ...(this.dark && { USE_DARK: 1 }), ...(this.beams && { USE_BEAMS: 1 }), ...(this.mips.length && { USE_BRIGHT: 1 }) };
    f.needsUpdate = true;
    f.uniforms.picture.value = this.picture.texture;
    f.uniforms.dark.value = this.darkSmooth?.texture ?? null;
    f.uniforms.beams.value = this.beams?.texture ?? null;
    f.uniforms.bright.value = this.mips[0]?.texture ?? null;
    f.uniforms.aspect.value = this.shafts.uniforms.aspect.value = sw / sh;
  }

  private free(): void {
    this.picture?.depthTexture?.dispose();
    for (const t of [this.picture, this.dark, this.darkSmooth, this.beams, ...this.mips]) t?.dispose();
    this.picture = this.dark = this.darkSmooth = this.beams = null;
    this.mips = [];
  }

  begin(renderer: WebGLRenderer): void {
    renderer.setRenderTarget(this.picture);
  }

  private run(renderer: WebGLRenderer, material: ShaderMaterial, into: WebGLRenderTarget | null): void {
    this.quad.material = material;
    renderer.setRenderTarget(into);
    renderer.render(this.scene, this.camera);
  }

  finish(renderer: WebGLRenderer, camera: PerspectiveCamera): void {
    const from = this.picture!;
    const depth: Texture | null = from.depthTexture;
    if (this.dark && this.darkSmooth) {
      const o = this.occlusion.uniforms;
      o.depth.value = depth;
      o.unproject.value.copy(camera.projectionMatrixInverse);
      o.project.value.copy(camera.projectionMatrix);
      o.texel.value.set(1 / this.dark.width, 1 / this.dark.height);
      this.run(renderer, this.occlusion, this.dark);
      const s = this.smoother.uniforms;
      s.picture.value = this.dark.texture;
      s.depth.value = depth;
      s.texel.value.copy(o.texel.value);
      s.planes.value.set(camera.near, camera.far);
      this.run(renderer, this.smoother, this.darkSmooth);
    }
    if (this.beams) this.drawShafts(renderer, camera, depth);
    if (this.mips.length) this.drawBloom(renderer, from);
    const f = this.finishing.uniforms;
    f.hurt.value = this.hurt;
    f.aoPower.value = this.traced ? 0.5 : 1;
    f.clock.value = (f.clock.value + 5.588238) % 64;
    this.run(renderer, this.finishing, null);
  }

  private drawShafts(renderer: WebGLRenderer, camera: PerspectiveCamera, depth: Texture | null): void {
    const p = this.sunAt.copy(air.uSunDir.value).multiplyScalar(500).add(camera.position);
    const ahead = p.clone().sub(camera.position).normalize().dot(camera.getWorldDirection(new Vector3()));
    p.project(camera);
    // Beams fade out as the sun leaves the view, or they would swing across the screen.
    const power = this.shaftPower * Math.min(1, Math.max(0, (ahead - 0.15) * 2.2)) * Math.min(1, Math.max(0, 1.9 - Math.max(Math.abs(p.x), Math.abs(p.y))));
    this.finishing.uniforms.beamPower.value = power;
    if (power <= 0) return;
    this.shafts.uniforms.depth.value = depth;
    this.shafts.uniforms.sun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5);
    this.run(renderer, this.shafts, this.beams);
  }

  private drawBloom(renderer: WebGLRenderer, from: WebGLRenderTarget): void {
    let src: WebGLRenderTarget = from;
    this.mips.forEach((into, i) => {
      this.shrink.uniforms.picture.value = src.texture;
      this.shrink.uniforms.texel.value.set(1 / (into.width * 2), 1 / (into.height * 2));
      this.shrink.uniforms.first.value = i === 0 ? 1 : 0;
      this.run(renderer, this.shrink, into);
      src = into;
    });
    for (let i = MIPS - 1; i > 0; i--) {
      this.grow.uniforms.picture.value = this.mips[i].texture;
      this.grow.uniforms.texel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height);
      this.run(renderer, this.grow, this.mips[i - 1]);
    }
  }
}
