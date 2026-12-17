import { BackSide, Color, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type Texture, type WebGLRenderer } from 'three';
import type { Look } from './looks.ts';
import { air } from './surface.ts';

const VERTEX = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
  gl_Position = p.xyww;
}`;

const FRAGMENT = /* glsl */`
varying vec3 vDir;
uniform vec3 uSunDir;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uZenith;
uniform vec3 uSunColor;
uniform float uCover;
uniform float uTime;
uniform float uDisc;
uniform sampler2D uNoise;

float puff( vec2 p ) {
  float big = texture2D( uNoise, p ).r;
  float small = texture2D( uNoise, p * 3.7 + 0.31 ).r;
  float fine = texture2D( uNoise, p * 11.0 + 0.77 ).r;
  return big * 0.66 + small * 0.24 + fine * 0.1;
}

void main() {
  vec3 d = normalize( vDir );
  float y = max( d.y, 0.0 );
  float mu = max( dot( d, uSunDir ), 0.0 );
  vec3 c = mix( uHorizon, uZenith, 1.0 - pow( 1.0 - y, 3.2 ) );
  c = mix( c, uGlow, exp( - y * 5.0 ) * pow( 0.5 + 0.5 * mu, 5.0 ) * 0.8 );
  c += uGlow * ( pow( mu, 8.0 ) * 0.16 + pow( mu, 90.0 ) * 0.55 );
  float disc = smoothstep( 0.99972, 0.99986, mu ) * uDisc;

  // High thin streaks, then the heaped clouds below them.
  vec2 flat2 = d.xz / ( y + 0.16 );
  float streak = texture2D( uNoise, flat2 * vec2( 0.05, 0.15 ) + uTime * 0.0006 ).r * texture2D( uNoise, flat2 * vec2( 0.11, 0.4 ) + 0.4 ).g;
  float high = smoothstep( 0.24, 0.5, streak ) * 0.4 * smoothstep( 0.03, 0.3, y );
  c = mix( c, uHorizon * 0.9 + uGlow * ( 0.16 + 0.6 * pow( mu, 6.0 ) ), high );
  disc *= 1.0 - high;

  vec2 at = flat2 * 0.085 + vec2( uTime * 0.0016, uTime * 0.0007 );
  float dens = puff( at );
  float edge = 0.98 - uCover;
  float body = smoothstep( edge, edge + 0.17, dens );
  if ( body > 0.002 ) {
    vec2 towards = normalize( uSunDir.xz + 0.0001 ) * 0.016;
    float ahead = puff( at + towards ) * 0.6 + puff( at + towards * 2.4 ) * 0.4;
    float shade = exp( - max( ahead - edge, 0.0 ) * 8.5 );
    float lit = mix( 0.22, 1.0, shade );
    vec3 under = mix( uHorizon, uZenith, 0.42 ) * 0.78;
    vec3 cloud = under + uSunColor * ( 0.02 + 0.14 * lit ) + uGlow * pow( mu, 10.0 ) * ( 1.0 - body ) * 1.6;
    cloud = mix( mix( uHorizon, uGlow, 0.25 * pow( mu, 3.0 ) ), cloud, smoothstep( 0.0, 0.24, y ) );
    float keep = body * smoothstep( 0.015, 0.11, y ) * 0.96;
    c = mix( c, cloud, keep );
    disc *= 1.0 - keep;
  }
  c += uSunColor * disc * 5.0;
  gl_FragColor = vec4( c, 1.0 );
}`;

export class Sky {
  readonly mesh: Mesh;
  private readonly material: ShaderMaterial;
  private environment: { texture: Texture; dispose(): void } | null = null;

  constructor() {
    this.material = new ShaderMaterial({
      uniforms: { ...air, uZenith: { value: new Color() }, uSunColor: { value: new Color() }, uDisc: { value: 1 } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT, side: BackSide, depthWrite: false,
    });
    this.mesh = new Mesh(new SphereGeometry(1, 24, 16), this.material);
    this.mesh.frustumCulled = false;
    // Last of the solid things, so that only the pixels left open pay for clouds.
    this.mesh.renderOrder = 10;
  }

  setLook(look: Look): void {
    this.material.uniforms.uZenith.value.setRGB(...look.zenith);
    this.material.uniforms.uSunColor.value.setRGB(...look.sun);
  }

  // A blurred copy of this sky for shiny surfaces to mirror.
  reflections(renderer: WebGLRenderer): Texture {
    this.environment?.dispose();
    const scene = new Scene();
    const copy = this.material.clone();
    copy.uniforms = { ...this.material.uniforms, uDisc: { value: 0 } };
    copy.vertexShader = 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
    const ball = new Mesh(this.mesh.geometry, copy);
    ball.scale.setScalar(50);
    scene.add(ball);
    const pmrem = new PMREMGenerator(renderer);
    this.environment = pmrem.fromScene(scene, 0, 0.1, 100);
    pmrem.dispose();
    copy.dispose();
    return this.environment.texture;
  }
}
