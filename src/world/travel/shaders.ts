/**
 * the programs of the passage of cubes (plan.ts gives the same motion as numbers, and the checks hold the two together). every block is one instance of a cube; its place, size, colour, flags,
 * key, scatter, seeds and the layers of its texture are the numbers of the instance, and where it is at a moment is a formula of the time: the vertex shader computes the flight, the turn,
 * the whirl and the click when it lands. the blocks of the place left and of the place come to are in the one buffer, each set with the view of the camera it was seen with and the light
 * of its scene; the whirl is in the space of the camera, so it looks the same from both.
 *
 * a block at its place is the world itself (25.12.2026, real blocks): the texture of its face from the array of textures, lit as three.js lights a material of the world (the ambient, the
 * hemisphere, two suns, over pi), with the scene's fog, written out as the screen shows it. in the air it keeps its texture and light and gains a rim of the light of the place gone to.
 */

/** the numbers of a block: iA its middle in the world and its size, iB its colour (linear) and its flags (1 sRGB texture, 2 unlit, 4 the hero, 8 the place come to), iC its key, scatter and two seeds, iD the layers of its top, sides and bottom and its kind (1 leaf, 2 stone, 3 light) */
const BLOCK_COMMON = /* glsl */ `
attribute vec4 iA;
attribute vec4 iB;
attribute vec4 iC;
attribute vec4 iD;
attribute vec4 iE;
uniform mat4 uView0;
uniform mat4 uView1;
uniform mat4 uProj0;
uniform mat4 uProj1;
uniform vec3 uOrigin0;
uniform vec3 uOrigin1;
uniform float uLocal0;
uniform float uLocal1;
uniform float uVis0;
uniform float uVis1;
uniform float uLand1;
uniform float uG;
uniform float uW;
uniform float uJ;
uniform float uD;
uniform float uArc;
uniform float uVH;
uniform float uVR;
uniform float uVD;
uniform float uBreath;
uniform vec3 uGold;
uniform float uWS;

const float PI2 = 6.2831853;

int flagsOf() { return int(iB.w + 0.5); }
// what a block is: a leaf or a petal (it goes first and flutters), a stone (heavy, turns slowly), a light (it keeps its glow)
vec3 kindOf() {
  float k = iD.w;
  return vec3(step(0.5, k) * step(k, 1.5), step(1.5, k) * step(k, 2.5), step(2.5, k));
}

vec3 whirl(float a1, float a2, float g) {
  float r = 1.2 + a1 * uVR;
  float w = 2.6 - 1.4 * a1;
  // the whirl goes round faster than the sample's (uWS), so it lives and does not stand as a lump
  // three arms with clear sky between them (the turn is seen: a full ring would look the same at every moment)
  float arm = floor(a2 * 3.0) / 3.0 + fract(a2 * 3.0) * 0.16 + a1 * 0.35;
  float an = arm * PI2 + w * g * uWS;
  // it breathes: each ring swells and sinks in its own time, and the blocks drift up and down through it (not a still cone)
  float rr = r * (1.0 + 0.18 * sin(g * 2.3 + a2 * PI2 * 2.0 + a1 * 5.0) * (uWS - 1.0));
  float up = sin(g * 1.7 + a1 * 12.0) * 0.3 + sin(g * 3.1 + a2 * 17.0) * 0.35 * (uWS - 1.0);
  return vec3(cos(an) * rr, uVH + (a1 - 0.5) * uVR * 1.1 + (a2 - 0.5) * 1.2 + up, -uVD + sin(an) * rr);
}

struct Block { float set; float hero; float t0; float u; float s; vec3 p; mat4 V; mat4 P; float vis; float local; };

Block flight() {
  Block b;
  int f = flagsOf();
  b.set = (f & 8) != 0 ? 1.0 : 0.0;
  b.hero = (f & 4) != 0 ? 1.0 : 0.0;
  b.V = b.set > 0.5 ? uView1 : uView0;
  b.P = b.set > 0.5 ? uProj1 : uProj0;
  vec3 org = b.set > 0.5 ? uOrigin1 : uOrigin0;
  b.local = b.set > 0.5 ? uLocal1 : uLocal0;
  b.vis = b.set > 0.5 ? uVis1 : uVis0;
  // the leaves and petals leave first and land last (the trees open at the end), the rest by the wave from the edge to the hero; the hero keeps its own order
  vec3 k = kindOf();
  float order = mix(1.0, 0.55, k.x * (1.0 - b.hero));
  b.t0 = iC.x * order * uW + iC.y * uJ;
  b.u = clamp((b.local - b.t0) / uD, 0.0, 1.0);
  b.s = b.u * b.u * b.u;
  vec3 home = iA.xyz;
  vec3 outw = vec3(home.x - org.x, 0.0, home.z - org.z);
  outw /= max(length(outw), 0.001);
  vec3 over = home + vec3(0.0, uArc * (0.6 + iC.z * 0.8), 0.0) + outw * (0.8 + 2.0 * iC.w);
  vec3 h = (b.V * vec4(home, 1.0)).xyz;
  vec3 q = (b.V * vec4(over, 1.0)).xyz;
  // a block never comes at the eye: the top of its arc is no nearer the camera than where it stood
  q.z = min(q.z, h.z - 0.4);
  vec3 v = whirl(iC.z, iC.w, uG);
  // the hero's blocks go to the heart of the whirl: the light gathers round the hero
  vec3 heart = vec3(0.0, uVH, -uVD);
  v = mix(v, heart + (v - heart) * 0.3, b.hero);
  float s = b.s;
  b.p = (1.0 - s) * (1.0 - s) * h + 2.0 * (1.0 - s) * s * q + s * s * v;
  // the wind: everything that flies leans a little the same way; a leaf flutters on its way, side to side; a stone sags before it lifts (it is heavy)
  float mid = sin(3.14159 * b.u);
  b.p.x += mid * (0.6 + 1.2 * k.x) * (0.5 + iC.w);
  b.p += vec3(sin(b.u * 9.0 + iC.z * 30.0) * 0.45, cos(b.u * 7.0 + iC.w * 20.0) * 0.2, 0.0) * k.x * mid;
  b.p.y -= k.y * 0.35 * sin(3.14159 * min(b.u * 2.5, 1.0)) * (1.0 - b.u);
  return b;
}
`;

export const BLOCK_VERTEX = /* glsl */ `
${BLOCK_COMMON}
uniform float uSpin;
uniform float uCube;
uniform float uWave;
uniform float uPop;
uniform float uKeep;
varying vec3 vTint;
varying vec3 vNor;
varying vec3 vLoc;
varying vec3 vWorld;
varying vec2 vUv;
varying float vEm;
varying float vFly;
varying float vWarm;
varying float vDepth;
varying float vSet;
varying float vLight;
flat varying float vLayer;
flat varying float vFlags;

mat3 turn(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t*k.x*k.x + c, t*k.x*k.y + s*k.z, t*k.x*k.z - s*k.y, t*k.x*k.y - s*k.z, t*k.y*k.y + c, t*k.y*k.z + s*k.x, t*k.x*k.z + s*k.y, t*k.y*k.z - s*k.x, t*k.z*k.z + c);
}

void main() {
  Block b = flight();
  float uc = b.u;
  vec3 ax = normalize(vec3(sin(iC.z * 91.0), cos(iC.w * 57.0), sin((iC.z + iC.w) * 33.0)) + 0.001);
  // light things tumble faster, stone slower
  vec3 k = kindOf();
  float tumble = mix(1.0, 1.8, k.x) * mix(1.0, 0.55, k.y);
  float ang = (uSpin * PI2 * uc * uc * (3.0 - 2.0 * uc) + 2.0 * max(b.local - b.t0 - uD, 0.0)) * tumble;
  // in the whirl every block is one size, whatever it was at its place
  float size = mix(iA.w, uCube, b.s) * b.vis;
  // the whirl is not a dense heap: of many blocks only a share (uKeep) stays in it, the others go small into the light on the way and come back out of it as they land
  float kept = step(fract(iC.z * 7.13 + iC.w * 3.71), uKeep);
  size *= mix(1.0, kept, smoothstep(0.25, 0.8, b.s));
  // a block keeps its own shape at its place (a board is thin), and is a cube in the whirl
  vec3 dims = mix(iE.xyz, vec3(1.0), b.s);
  // the click of a block that lands: a little squeeze, then up to 1.08 and back to its size, its place not moved
  float tau = uG - (uLand1 - b.t0);
  float pop = 0.0;
  if (b.set > 0.5 && uPop > 0.5 && tau > 0.0 && tau < 0.24) {
    pop = tau < 0.05 ? -0.06 * sin(3.14159 * tau / 0.05) : 0.08 * sin(3.14159 * (tau - 0.05) / 0.19) * exp(-(tau - 0.05) * 6.0);
  }
  size *= 1.0 + pop;
  // within about 7 m of the camera a block in the air slips aside out of the middle of the view and shrinks away, so it never covers the screen (at its place it is the scene itself):
  // as soon as it lifts, and till the last of its landing (round 4)
  float air = smoothstep(0.0, 0.04, uc) * (1.0 - smoothstep(0.86, 1.0, uc));
  float near = (1.0 - smoothstep(2.0, 7.0, length(b.p))) * air;
  vec2 side = b.p.xy / max(length(b.p.xy), 0.05);
  b.p.xy += side * near * 2.6;
  b.p.z = min(b.p.z, mix(b.p.z, -1.2, near));
  size *= mix(1.0, 0.12, near);
  mat3 T = turn(ax, ang);
  mat3 R = T * mat3(b.V);
  vec3 p = b.p + R * (position * dims * size);
  // the light is counted in the world: the turn of the flight, taken back out of the camera's view
  vNor = transpose(mat3(b.V)) * (R * normal);
  vLoc = position;
  // where the face is in its place (the lamps light the block as it stood)
  vWorld = iA.xyz + position * iE.xyz * iA.w;
  vUv = uv;
  vTint = iB.rgb;
  vFly = uc;
  vSet = b.set;
  vFlags = iB.w;
  vLight = k.z;
  // the layer of the face: the top, the bottom or a side, by the face of the cube (before it turns)
  vLayer = normal.y > 0.5 ? iD.x : (normal.y < -0.5 ? iD.z : iD.y);
  // the glow: of a flight, of the hero (wrapped in light), of the crossing in the whirl, of the click (a short flash as it sits), of the wave of light over the place when it is whole
  float cross = 1.0 - abs(2.0 * b.vis - 1.0);
  float wave = 0.0;
  if (uWave > 0.0) {
    vec3 org = b.set > 0.5 ? uOrigin1 : uOrigin0;
    float d = length(iA.xz - org.xz);
    wave = smoothstep(2.0, 0.0, abs(d - uWave)) * 0.18;
  }
  float flash = (b.set > 0.5 && tau > 0.0 && tau < 0.3) ? (1.0 - tau / 0.3) * 0.5 : 0.0;
  // in the whirl each block twinkles in its own time, as it turns to the light
  float twinkle = b.s * (0.15 + 0.45 * pow(max(sin(uG * 6.0 + iC.z * 50.0 + iC.w * 20.0), 0.0), 4.0));
  vEm = sin(3.14159 * uc) * 0.3 + b.hero * 0.6 * sin(3.14159 * uc) + cross * 0.35 + flash + wave + twinkle + k.z * (0.5 * sin(3.14159 * min(uc * 1.6, 1.0)) + uBreath * 0.4);
  vWarm = uBreath * (1.0 - uc);
  vDepth = -p.z;
  gl_Position = b.P * vec4(p, 1.0);
}
`;

export const BLOCK_FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uLayers;
uniform vec3 uTint;
uniform float uNight;
uniform vec3 uGold;
uniform vec3 uAmb[2];
uniform vec3 uSkyL[2];
uniform vec3 uGroundL[2];
uniform vec3 uDirA[2];
uniform vec3 uColA[2];
uniform vec3 uDirB[2];
uniform vec3 uColB[2];
uniform vec3 uFogC[2];
uniform vec2 uFogR[2];
uniform float uRaw[2];
uniform vec3 uPtPos[8];
uniform vec3 uPtCol[8];
uniform vec3 uPtFar[8];
varying vec3 vWorld;
varying vec3 vTint;
varying vec3 vNor;
varying vec3 vLoc;
varying vec2 vUv;
varying float vEm;
varying float vFly;
varying float vWarm;
varying float vDepth;
varying float vSet;
varying float vLight;
flat varying float vLayer;
flat varying float vFlags;

vec3 fromSrgb(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toSrgb(vec3 c) { c = max(c, vec3(0.0)); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  int set = vSet > 0.5 ? 1 : 0;
  int f = int(vFlags + 0.5);
  vec4 texel = texture(uLayers, vec3(vUv, vLayer));
  // a cut-out picture (a flower, the letters of a sign) is cut out on its block as in the world
  if (texel.a < 0.5) discard;
  vec3 tex = texel.rgb;
  if ((f & 1) != 0) tex = fromSrgb(tex);
  vec3 albedo = tex * vTint;
  vec3 n = normalize(vNor);
  // as three.js lights a material of the world: the ambient, the hemisphere, the suns, over pi
  vec3 irr = uAmb[set] + mix(uGroundL[set], uSkyL[set], 0.5 * n.y + 0.5) + max(dot(n, uDirA[set]), 0.0) * uColA[set] + max(dot(n, uDirB[set]), 0.0) * uColB[set];
  // the lamps of the scene (a torch, a lantern), falling off with distance as three.js lets them
  for (int i = 0; i < 4; i++) {
    int j = set * 4 + i;
    vec3 L = uPtPos[j] - vWorld;
    float d = length(L);
    float fall = 1.0 / max(pow(d, uPtFar[j].y), 0.01);
    if (uPtFar[j].x > 0.0) fall *= pow(clamp(1.0 - pow(d / uPtFar[j].x, 4.0), 0.0, 1.0), 2.0);
    irr += uPtCol[j] * fall * max(dot(n, L / max(d, 0.001)), 0.0);
  }
  vec3 c = (f & 2) != 0 ? albedo : albedo * irr * 0.3183099;
  // in the air a block is lit softly from all round (it turns, and a face to the dark would be a black hole in the whirl): its own colour, in the light of the place
  float lift = smoothstep(0.05, 0.5, vFly) * (1.0 - smoothstep(0.75, 1.0, vFly));
  vec3 even = albedo * (uAmb[set] + 0.5 * (uSkyL[set] + uGroundL[set]) + 0.6 * (uColA[set] + uColB[set])) * 0.3183099;
  c = mix(c, max(c, even), lift);
  // a light of the world (a lantern, a window) glows by night as it did
  c += albedo * vLight * uNight * 0.55;
  // in the air: the edges of the cube a little darker, the faces that look up catch the warm light, a rim of the light of the place gone to, and by night a soft light from inside
  float air = sin(3.14159 * vFly);
  vec3 q = abs(vLoc) * 2.0;
  float e = smoothstep(0.86, 0.97, q.x) + smoothstep(0.86, 0.97, q.y) + smoothstep(0.86, 0.97, q.z);
  c *= mix(1.0, e > 1.5 ? 0.82 : 1.0, air);
  c += uGold * pow(max(n.y, 0.0), 4.0) * air * 0.08;
  float rim = pow(1.0 - abs(n.z), 3.0);
  c += uTint * rim * air * (0.05 + 0.18 * uNight);
  // by night a block in the air glows softly from inside in its own colour (the whirl is a lantern, not a heap of dark stones)
  c = mix(c, max(c, albedo * 0.7 + uTint * 0.1), lift * uNight * 0.85);
  c += uTint * vEm * 0.12 + uGold * vEm * 0.06;
  // the breath: the place in golden light, as at the end of a day
  c = mix(c, c * (0.85 + 0.3 * uGold) + uGold * 0.015, vWarm * 0.6);
  // out as the screen shows it, then the fog of the scene as three.js lays it (after the colour is written out)
  vec3 o = uRaw[set] > 0.5 ? c : toSrgb(c);
  vec2 fr = uFogR[set];
  float fog = fr.y > fr.x ? smoothstep(fr.x, fr.y, vDepth) : 0.0;
  o = mix(o, uFogC[set], fog);
  gl_FragColor = vec4(o, 1.0);
}
`;

/** a petal of the cherry or a light leaf in the wind of the passage: it is caught up round the hero, turns and sways on its own, and is carried off toward the place gone to */
export const PETAL_VERTEX = /* glsl */ `
attribute vec4 pS;
uniform mat4 uProjP;
uniform vec3 uHero;
uniform float uT;
uniform float uLife;
uniform float uSize;
uniform float uA;
varying vec2 vQ;
varying float vAlpha;
varying float vHue;
varying float vSide;
mat3 turnP(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t*k.x*k.x + c, t*k.x*k.y + s*k.z, t*k.x*k.z - s*k.y, t*k.x*k.y - s*k.z, t*k.y*k.y + c, t*k.y*k.z + s*k.x, t*k.x*k.z + s*k.y, t*k.y*k.z - s*k.x, t*k.z*k.z + c);
}
void main() {
  // each petal lives a while of its own within the passage: caught up from low round the hero, it climbs a widening spiral and is carried off on the wind
  float born = pS.x * uLife * 0.7;
  float life = 1.4 + pS.y * 1.6;
  float age = (uT - born) / life;
  float on = step(0.0, age) * step(age, 1.0);
  float a = fract(age);
  float an = pS.z * 6.2831853 + uT * (1.1 + pS.w * 1.3);
  float r = 1.2 + pS.y * 3.5 + a * 3.0;
  // with no hero seen (the walk through the eyes) the wind turns a little ahead of the eye
  vec3 heart = vec3(uHero.xy, min(uHero.z, -4.5));
  vec3 c = heart + vec3(cos(an) * r + a * a * 5.0 * (0.4 + pS.w), -0.6 + a * (2.5 + pS.x * 4.0) + sin(uT * 2.0 + pS.z * 30.0) * 0.25, sin(an) * r * 0.7);
  // it flutters: turned about an axis of its own, faster or slower, and sways side to side
  vec3 axis = normalize(vec3(sin(pS.z * 41.0), cos(pS.w * 23.0), sin(pS.x * 17.0)) + 0.01);
  mat3 T = turnP(axis, uT * (2.0 + pS.y * 4.0) + pS.x * 9.0);
  vec3 q = vec3(position.x, position.y * 0.62, 0.0) * uSize * (0.7 + pS.w * 0.6);
  vec3 p = c + T * q;
  vQ = position.xy;
  vSide = (T * vec3(0.0, 0.0, 1.0)).z;
  vHue = pS.w;
  // a petal that comes near the eye fades away before it is a blot on the screen
  vAlpha = on * smoothstep(0.0, 0.08, a) * (1.0 - smoothstep(0.82, 1.0, a)) * uA * smoothstep(1.6, 3.0, length(p));
  gl_Position = uProjP * vec4(p, 1.0);
}
`;

export const PETAL_FRAGMENT = /* glsl */ `
uniform vec3 uPetal;
uniform vec3 uPale;
uniform vec3 uLeaf;
uniform float uNight;
uniform float uRawP;
varying vec2 vQ;
varying float vAlpha;
varying float vHue;
varying float vSide;
void main() {
  // a petal: an oval with a little notch at its tip
  vec2 q = vQ * 2.0;
  float body = 1.0 - smoothstep(0.82, 1.0, length(vec2(q.x * 1.15, q.y)));
  float notch = smoothstep(0.0, 0.18, length(vec2(q.x, q.y - 1.0)) - 0.12);
  float m = body * notch;
  if (m * vAlpha < 0.02) discard;
  vec3 c = vHue < 0.62 ? uPetal : (vHue < 0.84 ? uPale : uLeaf);
  // the side to the light is lighter; by night a petal glows a little
  c *= 0.8 + 0.25 * abs(vSide);
  // by night it is in the dark like the rest, with a faint glow of its own
  c *= mix(1.0, 0.5, uNight);
  c += c * uNight * 0.3;
  gl_FragColor = vec4(c, m * vAlpha);
}
`;

/** a spark: some blocks strike one as they tear off and as they land, and a few of those that land leave a firefly that rises and twinkles for a while */
export const SPARK_VERTEX = /* glsl */ `
${BLOCK_COMMON}
uniform float uPx;
uniform float uFire;
uniform float uNightGlow;
varying float vA;
varying float vStar;
void main() {
  Block b = flight();
  vec3 home = iA.xyz;
  float a = 0.0;
  vec3 p = home;
  vStar = 0.0;
  if (b.set < 0.5) {
    float ph = (b.local - b.t0) / (uD * 0.6);
    if (ph > 0.0 && ph < 1.0 && iC.z > 0.93) a = 1.0 - ph;
    p = home + vec3((iC.w - 0.5) * 0.8, 0.3 + ph * 1.4, (iC.z - 0.5) * 0.8);
    // the breath: motes leave the ground and rise slowly, swaying, before anything falls apart
    if (uBreath > 0.0 && iC.w > 0.95 && ph <= 0.0) {
      float up = uBreath * (0.6 + iC.z * 0.9);
      p = home + vec3(sin(uBreath * 4.0 + iC.z * 40.0) * 0.35, 0.15 + up, cos(uBreath * 3.0 + iC.w * 30.0) * 0.35);
      a = max(a, smoothstep(0.0, 0.35, uBreath) * (0.55 + 0.45 * sin(uBreath * 9.0 + iC.z * 60.0)));
      vStar = 1.0;
    }
  } else {
    float age = uG - (uLand1 - b.t0);
    float ph = age / 0.28;
    if (ph > 0.0 && ph < 1.0 && iC.z > 0.9) a = 1.0 - ph;
    p = home + vec3((iC.w - 0.5) * 0.8, 0.3 + ph * 1.4, (iC.z - 0.5) * 0.8);
    // a firefly: it rises slowly from where its block landed and twinkles, fading at the end of its life
    if (iC.w > 0.965 && age > 0.0 && age < uFire) {
      float k = age / uFire;
      float tw = 0.6 + 0.4 * sin(age * (7.0 + iC.z * 9.0) + iC.z * 40.0);
      a = max(a, (1.0 - k) * tw * smoothstep(0.0, 0.15, k) * uNightGlow);
      p = home + vec3(sin(age * 1.3 + iC.z * 20.0) * 0.5, 0.4 + age * 0.55, cos(age * 1.1 + iC.w * 30.0) * 0.5);
      vStar = 1.0;
    }
  }
  a *= b.vis;
  vec4 view = b.V * vec4(p, 1.0);
  vA = a;
  gl_Position = b.P * view;
  // a spark near the eye is not a blot: its size is kept under a small part of the screen
  gl_PointSize = a > 0.0 ? min(uPx * (0.3 + a) / max(gl_Position.w, 0.5), uPx * 0.25) : 0.0;
}
`;

export const SPARK_FRAGMENT = /* glsl */ `
uniform vec3 uSpark;
uniform vec3 uWarm;
uniform vec3 uTint;
varying float vA;
varying float vStar;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d);
  float soft = smoothstep(0.5, 0.0, r) * vA;
  float star = max(smoothstep(0.06, 0.0, abs(d.x)), smoothstep(0.06, 0.0, abs(d.y))) * smoothstep(0.5, 0.1, r);
  vec3 base = mix(uWarm, uTint, vStar * 0.5);
  gl_FragColor = vec4(mix(base, uSpark, star) * (soft * 0.5 + star * vA * 0.7), 1.0);
}
`;

/**
 * the sky of the passage, over the far part of the world (its own sky, sun and clouds stay behind): a sky of soft big clouds lit by the sun by day and the moon by night, warm shafts of light
 * from the sun, the light of the place gone to as a soft hue at the horizon, stars by night. under the horizon the haze of the scene (what was beyond the blocks is in it). `uVeil` is how much
 * of the passage's sky lies over the world's own; the haze under the horizon is always there
 */
export const SKY_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const SKY_FRAGMENT = /* glsl */ `
uniform mat4 uInvProj;
uniform mat3 uInvView;
uniform vec3 uTop;
uniform vec3 uLow;
uniform vec3 uHaze;
uniform vec3 uCloud;
uniform vec3 uTint;
uniform vec3 uGold;
uniform vec3 uSun;
uniform float uNight;
uniform float uVeil;
uniform float uGround;
uniform float uG;
uniform float uAlpha;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.5 + noise(p * 2.03 + 1.7) * 0.27 + noise(p * 4.07 + 4.3) * 0.15 + noise(p * 8.1 + 9.1) * 0.08; }
void main() {
  // the way of the ray of this pixel, in the world
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize(uInvView * (v.xyz / v.w));
  float up = dir.y;
  vec3 sky = mix(uLow, uTop, smoothstep(-0.02, 0.55, up));
  // the light of the place gone to, low in the sky, soft
  sky = mix(sky, sky + uTint * 0.12, smoothstep(0.35, 0.0, abs(up - 0.06)));
  // the sun (or the moon) as a soft glow, and shafts of warm light from it that turn slowly
  float toSun = max(dot(dir, uSun), 0.0);
  sky += uGold * (pow(toSun, 24.0) * 0.5 + pow(toSun, 4.0) * 0.12) * (1.0 - uNight * 0.6);
  vec3 sideW = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)) + 0.0001);
  vec3 upW = cross(sideW, uSun);
  float an = atan(dot(dir, upW), dot(dir, sideW));
  float shafts = pow(0.5 + 0.5 * sin(an * 11.0 + sin(an * 3.0 + uG * 0.4) * 1.5 + uG * 0.25), 6.0) * smoothstep(0.2, 0.95, toSun);
  // clouds: big and soft, on a dome over the place, drifting with the wind; lit on the side to the sun, a little darker below
  vec2 cp = dir.xz / max(up + 0.18, 0.06) * 0.9 + vec2(uG * 0.06, uG * 0.02);
  float cl = fbm(cp * 0.7);
  float cloud = smoothstep(0.5, 0.78, cl) * smoothstep(-0.05, 0.12, up);
  float lit = clamp(0.55 + 0.6 * (fbm(cp * 0.7 + uSun.xz * 0.25) - cl) + 0.35 * toSun, 0.0, 1.0);
  vec3 cloudC = mix(uCloud * 0.72, uCloud, lit) + uGold * toSun * 0.12 * (1.0 - uNight);
  sky = mix(sky, cloudC, cloud * 0.85);
  sky += uGold * shafts * 0.14 * (1.0 - cloud * 0.6) * (1.0 - uNight * 0.5);
  // the stars of the night stand still behind the clouds
  float sh = hash(floor(gl_FragCoord.xy / 2.0));
  sky += vec3(0.9, 0.92, 1.0) * step(0.9975, sh) * (0.5 + 0.5 * sin(uG * 3.0 + sh * 80.0)) * uNight * (1.0 - cloud) * smoothstep(0.0, 0.2, up);
  // under the horizon, when the place is gone: a sea of soft clouds far below, lit from above, the light of the place gone to in its hollows
  float down = max(-up, 0.0);
  vec2 sp = dir.xz / max(down + 0.08, 0.08) * 0.55 + vec2(uG * 0.05, -uG * 0.03);
  float sea = fbm(sp * 0.8);
  vec3 seaC = mix(uLow, uCloud, smoothstep(0.35, 0.7, sea));
  seaC = mix(seaC, seaC * 0.82 + uTint * 0.1, smoothstep(0.55, 0.3, sea));
  seaC += uGold * toSun * 0.08 * (1.0 - uNight);
  sky = mix(sky, seaC, smoothstep(0.0, -0.12, up));
  // under the horizon while the place stands: the haze it stands in (where its blocks are, nothing of the world is behind them)
  float below = uGround * (1.0 - smoothstep(-0.03, 0.005, up));
  vec3 c = mix(sky, uHaze, below);
  float a = max(uVeil, below);
  gl_FragColor = vec4(c, a * uAlpha);
}
`;

/** the rune of the whirl: thin lines of light, a ring with a star of eight points and small signs round it, turning slowly, in the light of the place it goes to */
export const RUNE_VERTEX = /* glsl */ `
uniform mat4 uProjR;
uniform float uVH;
uniform float uVD;
uniform float uSize;
uniform float uRise;
uniform vec3 uFeet;
uniform mat4 uViewR;
varying vec2 vP;
void main() {
  vP = position.xy * 2.0;
  // standing in the heart of the whirl, or lying on the ground round the hero's feet in the breath (wider than the hero), and rising from there
  vec3 stand = vec3(0.0, uVH, -uVD - 0.5) + vec3(position.xy * uSize, 0.0);
  vec3 lie = (uViewR * vec4(uFeet + vec3(0.0, 0.04, 0.0) + vec3(position.x, 0.0, -position.y) * uSize * 0.4, 1.0)).xyz;
  vec3 c = mix(lie, stand, smoothstep(0.0, 1.0, uRise));
  gl_Position = uProjR * vec4(c, 1.0);
}
`;

export const RUNE_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform float uA;
uniform float uG;
uniform vec3 uGold;
uniform float uRise;
varying vec2 vP;
// a thin line with a soft halo: lying on the ground it is seen at a slant, so it is drawn a little wider there
float line(float d, float w) {
  float ww = w * (1.0 + 0.8 * (1.0 - uRise)) + fwidth(length(vP)) * 0.9;
  return smoothstep(ww, 0.0, abs(d)) + 0.25 * smoothstep(ww * 5.0, 0.0, abs(d));
}
void main() {
  float beat = 0.5 + 0.5 * sin(uG * 3.2);
  float r = length(vP);
  float a = atan(vP.y, vP.x) + uG * 0.4;
  float back = atan(vP.y, vP.x) - uG * 0.6;
  float rings = line(r - 0.94, 0.006) + line(r - 0.88, 0.004) * 0.8 + line(r - 0.46, 0.004) * 0.7 + line(r - 0.2, 0.004) * 0.6;
  // a star of eight points: two squares turned against each other, of fine lines
  vec2 q = vec2(cos(a), sin(a)) * r;
  vec2 q2 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * q;
  float stars = line(max(abs(q.x), abs(q.y)) - 0.62, 0.004) + line(max(abs(q2.x), abs(q2.y)) - 0.62, 0.004);
  // small ticks between the two outer rings, turning one way; six signs on the inner ring turning the other way, each lit in turn
  float ticks = step(0.885, r) * step(r, 0.935) * line(fract(a * 24.0 / 6.2831853) - 0.5, 0.03);
  float six = fract(back * 6.0 / 6.2831853);
  float which = floor(back * 6.0 / 6.2831853);
  float lit = 0.35 + 0.65 * smoothstep(0.6, 1.0, sin(uG * 2.6 - which * 1.047));
  float signs = step(0.5, r) * step(r, 0.58) * (line(six - 0.5, 0.025) + line(r - 0.54 + (six - 0.5) * 0.08, 0.004)) * lit;
  float glow = smoothstep(1.0, 0.0, r) * 0.04 * (0.6 + 0.4 * beat);
  float v = (rings + stars * 0.7 + ticks * 0.6 + signs) * step(r, 1.0) * (0.75 + 0.25 * beat) + glow;
  vec3 hue = mix(uGold, uTint, smoothstep(0.2, 0.9, r));
  gl_FragColor = vec4(hue * v * uA, 1.0);
}
`;
