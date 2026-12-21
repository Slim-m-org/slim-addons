import { RAY_GLSL } from './rtglsl.ts';

export const WATER_VERTEX = /* glsl */`
attribute float aDepth;
attribute vec4 aFlow;
varying vec3 vWorldP;
varying float vDepth;
varying vec4 vFlow;
void main() {
  vWorldP = position;
  vDepth = aDepth;
  vFlow = aFlow;
  gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 );
}`;

// LEVEL: 0 one set of waves with the sky in it, 1 adds the second set, glints and shore foam, 2 draws what is under the water and
// what is beside it, with the depth read from the scene. TRACED lets a reflection that leaves the screen be followed through the map.
export const WATER_FRAGMENT = /* glsl */`
varying vec3 vWorldP;
varying float vDepth;
varying vec4 vFlow;
uniform vec3 uHaze;
uniform float uTime;
uniform sampler2D uNoise;
uniform vec3 uSunColor;
uniform vec4 uRip[ 16 ];
uniform float uRipN;
uniform sampler2D uScene;
uniform highp sampler2D uSceneDepth;
uniform vec2 uDrawn;
uniform vec2 uPlanes;
uniform mat4 uViewProj;
#ifdef TRACED
${RAY_GLSL}
#else
uniform vec3 uSunDir;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uZenith;
vec3 rtSky( vec3 d ) {
  float y = max( d.y, 0.0 );
  float mu = max( dot( d, uSunDir ), 0.0 );
  vec3 c = mix( uHorizon, uZenith, 1.0 - pow( 1.0 - y, 3.2 ) );
  c = mix( c, uGlow, exp( - y * 5.0 ) * pow( 0.5 + 0.5 * mu, 5.0 ) * 0.8 );
  return c + uGlow * ( pow( mu, 8.0 ) * 0.16 + pow( mu, 90.0 ) * 0.55 );
}
#endif

vec3 throughAir( vec3 color, vec3 p ) {
  vec3 ray = p - cameraPosition;
  float far = length( ray );
  float k = uHaze.y;
  float rise = ray.y * k;
  float thin = exp( - max( cameraPosition.y - uHaze.z, 0.0 ) * k ) * ( abs( rise ) > 0.001 ? ( 1.0 - exp( - rise ) ) / rise : 1.0 );
  float amount = 1.0 - exp( - far * uHaze.x * thin );
  float mu = max( dot( ray / max( far, 0.001 ), uSunDir ), 0.0 );
  vec3 haze = mix( uHorizon, uGlow, 0.1 + 0.55 * pow( mu, 8.0 ) );
  return mix( color, haze * 0.82, clamp( amount, 0.0, 0.96 ) );
}

float linearZ( float raw ) { return uPlanes.x * uPlanes.y / ( uPlanes.y - raw * ( uPlanes.y - uPlanes.x ) ); }

// Two copies of the pattern slide downstream half a cycle apart and fade into each other, so the current never stretches or jumps.
float swellAt( vec2 p, vec2 slide ) {
  float t = uTime;
  float big = texture2D( uNoise, ( p - slide ) * 0.11 + vec2( - t * 0.03, t * 0.006 ) ).r;
  #if LEVEL >= 1
    big += 0.55 * texture2D( uNoise, ( p - slide * 1.3 ) * 0.43 + vec2( - t * 0.09, - t * 0.04 ) ).r + 0.25 * texture2D( uNoise, ( p - slide * 1.7 ) * 1.3 + vec2( t * 0.07, - t * 0.11 ) ).g;
  #endif
  return big;
}

float swell( vec2 p ) {
  #if LEVEL < 1
    return swellAt( p, vec2( 0.0 ) );
  #endif
  float ta = fract( uTime * 0.4 );
  float tb = fract( uTime * 0.4 + 0.5 );
  float wa = 1.0 - abs( 2.0 * ta - 1.0 );
  vec2 f = vFlow.xy * 2.5;
  return swellAt( p, f * ta ) * wa + swellAt( p, f * tb ) * ( 1.0 - wa );
}

// Rings that spread from where a shot or a foot landed, as height slope and a little foam.
vec3 rings( vec2 p, int count ) {
  vec2 slope = vec2( 0.0 );
  float foam = 0.0;
  for ( int i = 0; i < 16; i ++ ) {
    if ( i >= count ) break;
    vec4 r = uRip[ i ];
    float age = uTime - r.z;
    if ( age < 0.0 || age > 2.6 ) continue;
    vec2 d = p - r.xy;
    float dist = length( d ) + 1e-4;
    float radius = age * 1.5;
    float band = dist - radius;
    float env = exp( - band * band * 28.0 ) * exp( - age * 1.5 ) * r.w;
    slope += d / dist * cos( band * 22.0 ) * env * 0.5;
    foam += exp( - band * band * 1100.0 ) * exp( - age * 2.4 ) * r.w * smoothstep( 0.08, 0.3, radius ) * step( dist, 1.4 );
  }
  return vec3( slope, foam );
}

vec3 waveNormal( vec3 p, float far ) {
  float e = 0.09;
  float h = swell( p.xz );
  float k = 0.9 / ( 1.0 + far * 0.05 );
  vec2 g = vec2( swell( p.xz + vec2( e, 0.0 ) ) - h, swell( p.xz + vec2( 0.0, e ) ) - h ) / e * k;
  vec3 r = rings( p.xz, int( uRipN ) );
  g += r.xy * 0.6;
  return normalize( vec3( - g.x * 0.28, 1.0, - g.y * 0.28 ) );
}

void main() {
  vec3 V = normalize( cameraPosition - vWorldP );
  float far = length( cameraPosition - vWorldP );
  vec3 n = waveNormal( vWorldP, far );
  float cosv = clamp( dot( n, V ), 0.0, 1.0 );
  float fres = 0.02 + 0.98 * pow( 1.0 - clamp( dot( vec3( 0.0, 1.0, 0.0 ), V ) * 0.7 + cosv * 0.3, 0.0, 1.0 ), 5.0 );
  vec3 R = reflect( - V, n );
  R.y = abs( R.y );
  float glintLobe = pow( max( dot( R, uSunDir ), 0.0 ), 900.0 );
  float spread = pow( max( dot( R, uSunDir ), 0.0 ), 60.0 );

  if ( vDepth < 0.0 ) discard;
  float thick = vDepth;
  vec3 under = vec3( 0.0 );
  float foam = 0.0;
  float edge = 1.0;
  #if LEVEL >= 2
    vec2 uv = gl_FragCoord.xy / uDrawn;
    float zWater = linearZ( gl_FragCoord.z );
    float zBack = linearZ( texture2D( uSceneDepth, uv ).r );
    float along = max( zBack - zWater, 0.0 ) * far / max( zWater, 0.01 );
    thick = along * 0.55 + 0.0;
    vec2 off = n.xz * 0.05 * clamp( thick * 4.0, 0.0, 1.0 ) / ( 1.0 + zWater * 0.04 );
    vec2 uv2 = uv + off;
    float zBack2 = linearZ( texture2D( uSceneDepth, uv2 ).r );
    if ( zBack2 < zWater - 0.01 ) uv2 = uv;
    under = texture2D( uScene, uv2 ).rgb;
    float thick2 = max( linearZ( texture2D( uSceneDepth, uv2 ).r ) - zWater, 0.0 ) * far / max( zWater, 0.01 ) * 0.55;
    thick = mix( thick, thick2, 0.7 );
  #endif

  vec3 absorb = exp( - thick * vec3( 3.2, 1.9, 2.1 ) );
  vec3 deep = vec3( 0.02, 0.034, 0.03 ) * ( 0.55 + 0.7 * max( uSunDir.y, 0.0 ) );
  float clear = 1.0 - clamp( dot( absorb, vec3( 0.333 ) ), 0.0, 1.0 );

  #if LEVEL >= 1
    vec3 r = rings( vWorldP.xz, int( uRipN ) );
    // A thin line where the water meets the bed or a rock, broken up by slow noise, with a fainter line just inside it.
    float drift = texture2D( uNoise, vWorldP.xz * 0.35 + vec2( - uTime * 0.04, uTime * 0.015 ) ).g;
    float breakup = smoothstep( 0.35, 0.7, drift );
    float line = ( 1.0 - smoothstep( 0.0, 0.02, thick ) ) * smoothstep( 0.0015, 0.01, fwidth( thick ) );
    float second = exp( - pow( ( thick - 0.085 ) / 0.02, 2.0 ) ) * 0.3;
    // Rocks out in the stream sit just under the surface, so away from the bank they get a hint of foam and no more.
    float bank = 1.0 - smoothstep( 0.06, 0.16, vDepth );
    foam = ( line * ( 0.45 + 0.55 * breakup ) * mix( 0.12, 1.0, bank ) + second * breakup * bank ) * 0.45 + r.z * 0.6;
    // Small falls and fast reaches throw white water; it streaks along the current.
    float pa = fract( uTime * 0.4 );
    float pb = fract( uTime * 0.4 + 0.5 );
    float wa = 1.0 - abs( 2.0 * pa - 1.0 );
    float streak = texture2D( uNoise, ( vWorldP.xz - vFlow.xy * 2.5 * pa ) * vec2( 1.7, 0.8 ) ).g * wa + texture2D( uNoise, ( vWorldP.xz - vFlow.xy * 2.5 * pb ) * vec2( 1.7, 0.8 ) ).g * ( 1.0 - wa );
    float chop = smoothstep( 0.55, 0.85, streak );
    foam += smoothstep( 0.35, 0.8, vFlow.w ) * ( 0.08 + 0.7 * chop );
  #endif

  vec3 sky = rtSky( R );
  #if LEVEL >= 2
    {
      // Screen space reflection: step the mirror ray until it passes behind something the scene drew.
      vec3 p = vWorldP + n * 0.02;
      float len = 0.35;
      float found = 0.0;
      vec3 mirrored = vec3( 0.0 );
      for ( int i = 0; i < STEPS; i ++ ) {
        p += R * len;
        len *= 1.2;
        vec4 c = uViewProj * vec4( p, 1.0 );
        if ( c.w <= 0.0 ) break;
        vec2 suv = c.xy / c.w * 0.5 + 0.5;
        if ( any( lessThan( suv, vec2( 0.0 ) ) ) || any( greaterThan( suv, vec2( 1.0 ) ) ) ) break;
        float sz = linearZ( texture2D( uSceneDepth, suv ).r );
        if ( c.w > sz && c.w - sz < 1.2 + c.w * 0.06 && texture2D( uSceneDepth, suv ).r < 0.99999 ) {
          vec2 fadeAt = min( suv, 1.0 - suv );
          found = smoothstep( 0.0, 0.08, min( fadeAt.x, fadeAt.y ) );
          mirrored = texture2D( uScene, suv ).rgb;
          break;
        }
      }
      #ifdef TRACED
        float seen = 0.0;
        vec3 traced = rtMirror( vWorldP + n * 0.04, R, 90.0, seen );
        sky = mix( sky, traced, seen );
      #endif
      sky = mix( sky, mirrored, found );
    }
  #endif

  vec3 body;
  #if LEVEL >= 2
    body = under * absorb + deep * ( 1.0 - absorb ) * 1.2;
  #else
    body = mix( vec3( 0.17, 0.24, 0.22 ), vec3( 0.03, 0.13, 0.15 ), smoothstep( 0.0, 0.8, thick ) );
    // Without the scene underneath, a shallow reach seen from above would read as wet gravel; a little sky keeps it water.
    fres = max( fres, 0.2 );
  #endif
  vec3 c = mix( body, sky, fres );
  c += uSunColor * ( glintLobe * 3.5 + spread * 0.012 ) * ( 0.4 + 0.6 * clear );
  c = mix( c, vec3( 0.86, 0.92, 0.94 ) * ( 0.6 + 0.4 * max( uSunDir.y, 0.0 ) ) * 1.6, clamp( foam, 0.0, 1.0 ) * 0.7 );
  c = throughAir( c, vWorldP );

  #if LEVEL >= 2
    gl_FragColor = vec4( c, 1.0 );
  #else
    float alpha = mix( 0.5, 0.93, smoothstep( 0.0, 0.6, thick ) );
    alpha = max( alpha, fres ) * smoothstep( 0.0, 0.07, thick ) * vFlow.z;
    alpha = max( alpha, clamp( foam, 0.0, 1.0 ) * 0.8 * smoothstep( 0.0, 0.05, thick ) * vFlow.z );
    gl_FragColor = vec4( c, alpha );
  #endif
}`;
