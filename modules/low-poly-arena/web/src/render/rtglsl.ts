// Shader code for rays: a walk down the tree of triangles, a march over the terrain height grid, and what a ray finds when it lands.
// Everything here is shared by the tracing passes and by the materials that trace a mirror ray of their own.

export const RAY_GLSL = /* glsl */`
uniform highp sampler2D uBvh;
uniform highp sampler2D uTris;
uniform highp sampler2D uHeight;
// Half the terrain's width, the cell size, cells plus one, and 1 when there is a terrain.
uniform vec4 uTerr;
uniform float uTerrTop;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform vec3 uAmbUp;
uniform vec3 uAmbDown;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uTerrCol;
uniform vec4 uCaps[24];
uniform int uCapN;

vec4 rtFetch( highp sampler2D t, int i ) { return texelFetch( t, ivec2( i & 2047, i >> 11 ), 0 ); }

float terrH( vec2 p ) {
  float u = clamp( ( p.x + uTerr.x ) / uTerr.y, 0.0, uTerr.z - 1.0001 );
  float v = clamp( ( p.y + uTerr.x ) / uTerr.y, 0.0, uTerr.z - 1.0001 );
  ivec2 c = ivec2( int( u ), int( v ) );
  vec2 f = vec2( u - float( c.x ), v - float( c.y ) );
  float a = texelFetch( uHeight, c, 0 ).r;
  float b = texelFetch( uHeight, c + ivec2( 1, 0 ), 0 ).r;
  float s = texelFetch( uHeight, c + ivec2( 0, 1 ), 0 ).r;
  float d = texelFetch( uHeight, c + ivec2( 1, 1 ), 0 ).r;
  return f.x + f.y <= 1.0 ? a + ( b - a ) * f.x + ( s - a ) * f.y : d + ( s - d ) * ( 1.0 - f.x ) + ( b - d ) * ( 1.0 - f.y );
}

vec3 terrNormal( vec2 p ) {
  float e = 0.4;
  return normalize( vec3( terrH( p - vec2( e, 0.0 ) ) - terrH( p + vec2( e, 0.0 ) ), 2.0 * e, terrH( p - vec2( 0.0, e ) ) - terrH( p + vec2( 0.0, e ) ) ) );
}

// Distance to where the ray meets the ground, or -1. Steps grow with the height above ground, then the crossing is bisected.
float terrMarch( vec3 o, vec3 d, float tmax ) {
  if ( uTerr.w < 0.5 ) return -1.0;
  float t = 0.0;
  float pt = 0.0;
  for ( int i = 0; i < 44; i ++ ) {
    vec3 p = o + d * t;
    float h = p.y - terrH( p.xz );
    if ( h < 0.0 ) {
      float lo = pt;
      float hi = t;
      for ( int k = 0; k < 5; k ++ ) {
        float m = 0.5 * ( lo + hi );
        vec3 q = o + d * m;
        if ( q.y < terrH( q.xz ) ) hi = m; else lo = m;
      }
      return hi;
    }
    if ( t >= tmax || ( p.y > uTerrTop && d.y >= 0.0 ) ) return -1.0;
    pt = t;
    t += clamp( h * 0.55, 0.2, 3.0 );
    t = min( t, tmax + 0.001 );
  }
  return -1.0;
}

bool rtBox( vec3 lo, vec3 hi, vec3 o, vec3 inv, float tmax ) {
  vec3 a = ( lo - o ) * inv;
  vec3 b = ( hi - o ) * inv;
  vec3 mn = min( a, b );
  vec3 mx = max( a, b );
  return max( max( mn.x, mn.y ), max( mn.z, 0.0 ) ) <= min( min( mx.x, mx.y ), min( mx.z, tmax ) );
}

// The nearest triangle along the ray within tmax; the colour is the packed 0xRRGGBB, the normal faces the ray.
float bvhHit( vec3 o, vec3 d, float tmax, bool anyHit, out vec3 hn, out float hc ) {
  vec3 dd = mix( d, vec3( 1e-5 ), lessThan( abs( d ), vec3( 1e-5 ) ) );
  vec3 inv = 1.0 / dd;
  int stack[24];
  int sp = 0;
  stack[ sp ++ ] = 0;
  float best = tmax;
  hn = vec3( 0.0 );
  hc = 0.0;
  for ( int it = 0; it < 160; it ++ ) {
    if ( sp == 0 ) break;
    int n = stack[ -- sp ];
    vec4 a = rtFetch( uBvh, n * 2 );
    vec4 b = rtFetch( uBvh, n * 2 + 1 );
    if ( ! rtBox( a.xyz, b.xyz, o, inv, best ) ) continue;
    int first = int( a.w + 0.5 );
    int cnt = int( b.w + 0.5 );
    if ( cnt == 0 ) {
      stack[ sp ++ ] = first;
      stack[ sp ++ ] = first + 1;
      continue;
    }
    for ( int i = 0; i < cnt; i ++ ) {
      int at = ( first + i ) * 3;
      vec4 v0 = rtFetch( uTris, at );
      vec3 e1 = rtFetch( uTris, at + 1 ).xyz;
      vec3 e2 = rtFetch( uTris, at + 2 ).xyz;
      vec3 p = cross( d, e2 );
      float det = dot( e1, p );
      if ( abs( det ) < 1e-9 ) continue;
      vec3 s = o - v0.xyz;
      float u = dot( s, p ) / det;
      if ( u < 0.0 || u > 1.0 ) continue;
      vec3 q = cross( s, e1 );
      float v = dot( d, q ) / det;
      if ( v < 0.0 || u + v > 1.0 ) continue;
      float t = dot( e2, q ) / det;
      if ( t > 1e-4 && t < best ) {
        best = t;
        hc = v0.w;
        hn = normalize( cross( e1, e2 ) );
        if ( dot( hn, d ) > 0.0 ) hn = - hn;
        if ( anyHit ) return best;
      }
    }
  }
  return best;
}

vec3 unpackColor( float c ) {
  vec3 s = vec3( floor( c / 65536.0 ), floor( mod( c / 256.0, 256.0 ) ), mod( c, 256.0 ) ) / 255.0;
  return pow( s, vec3( 2.2 ) );
}

bool rtBlocked( vec3 o, vec3 d, float tmax ) {
  vec3 n;
  float c;
  if ( bvhHit( o, d, tmax, true, n, c ) < tmax ) return true;
  return terrMarch( o, d, tmax ) > 0.0;
}

// Light leaving a surface we found: the sun if it can see it, and the sky above, scaled by its colour.
vec3 rtLeaving( vec3 n, vec3 albedo, float sunSeen ) {
  vec3 sky = mix( uAmbDown, uAmbUp, n.y * 0.5 + 0.5 );
  return albedo * ( uSunCol * max( dot( n, uSunDir ), 0.0 ) * sunSeen * 0.3183 + sky );
}

// The sky as the sky shader paints it without clouds, for rays that leave the map.
vec3 rtSky( vec3 d ) {
  float y = max( d.y, 0.0 );
  float mu = max( dot( d, uSunDir ), 0.0 );
  vec3 c = mix( uHorizon, uZenith, 1.0 - pow( 1.0 - y, 3.2 ) );
  c = mix( c, uGlow, exp( - y * 5.0 ) * pow( 0.5 + 0.5 * mu, 5.0 ) * 0.8 );
  c += uGlow * ( pow( mu, 8.0 ) * 0.16 + pow( mu, 90.0 ) * 0.55 );
  if ( d.y < 0.0 ) c = mix( c, uAmbDown * 2.0, min( 1.0, - d.y * 4.0 ) );
  return c;
}

// Rays against the players, who are not in the tree: each is a capsule from foot to head, hit as an analytic shape.
float capHit( vec3 o, vec3 d, vec3 a, vec3 b, float r ) {
  vec3 ba = b - a;
  vec3 oa = o - a;
  float baba = dot( ba, ba );
  float bard = dot( ba, d );
  float baoa = dot( ba, oa );
  float rdoa = dot( d, oa );
  float oaoa = dot( oa, oa );
  float k2 = baba - bard * bard;
  float k1 = baba * rdoa - baoa * bard;
  float k0 = baba * oaoa - baoa * baoa - r * r * baba;
  float h = k1 * k1 - k2 * k0;
  if ( h < 0.0 ) return -1.0;
  h = sqrt( h );
  float t = ( - k1 - h ) / k2;
  float y = baoa + t * bard;
  if ( y > 0.0 && y < baba ) return t;
  vec3 oc = ( y <= 0.0 ) ? oa : o - b;
  float b2 = dot( d, oc );
  float c2 = dot( oc, oc ) - r * r;
  float h2 = b2 * b2 - c2;
  return h2 > 0.0 ? - b2 - sqrt( h2 ) : -1.0;
}

// What a mirror sees from p looking along r: a map surface lit as it would be, a player, or the sky. w is 1 when something solid was met.
vec3 rtMirror( vec3 p, vec3 r, float reach, out float seen ) {
  vec3 n;
  float c;
  float t = bvhHit( p, r, reach, false, n, c );
  vec3 alb = unpackColor( c );
  float tt = terrMarch( p, r, min( t, reach ) );
  bool ground = tt > 0.0 && tt < t;
  if ( ground ) {
    t = tt;
    vec3 q = p + r * t;
    n = terrNormal( q.xz );
    alb = uTerrCol;
  }
  float who = -1.0;
  vec3 whoCol = vec3( 0.0 );
  for ( int i = 0; i < 12; i ++ ) {
    if ( i >= uCapN ) break;
    float h = capHit( p, r, uCaps[ i * 2 ].xyz, uCaps[ i * 2 + 1 ].xyz, uCaps[ i * 2 ].w );
    if ( h > 0.0 && h < t && ( who < 0.0 || h < who ) ) {
      who = h;
      whoCol = unpackColor( uCaps[ i * 2 + 1 ].w );
    }
  }
  if ( who > 0.0 ) {
    seen = 1.0;
    return whoCol * ( uSunCol * 0.1 + mix( uAmbDown, uAmbUp, 0.6 ) );
  }
  if ( t >= reach ) {
    seen = 0.0;
    return rtSky( r );
  }
  seen = 1.0;
  vec3 q = p + r * t + n * 0.03;
  float lit = dot( n, uSunDir ) > 0.0 && ! rtBlocked( q, uSunDir, 80.0 ) ? 1.0 : 0.0;
  return rtLeaving( n, alb, lit );
}
`;
