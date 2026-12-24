/**
 * the programs of the passage of cubes (plan.ts gives the same motion as numbers, and the checks hold the two together). every block is one instance of a cube; its place, size, colour, flags,
 * key, scatter and seeds are the numbers of the instance, and where it is at a moment is a formula of the time: the vertex shader computes the flight, the turn, the whirl and the click
 * when it lands. the blocks of the place left and of the place come to are in the one buffer, each set with the view of the camera it was seen with; the whirl is in the space of the camera,
 * so it looks the same from both. the colours are the screen's own, written as they are: a block at its place is the pixel it was made from.
 */

/** the numbers of a block: iA its middle in the world and its size, iB its colour and its flags (16 for the place come to, 8 for the hero, and its face), iC its key, scatter and two seeds */
const BLOCK_COMMON = /* glsl */ `
attribute vec4 iA;
attribute vec4 iB;
attribute vec4 iC;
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

const float PI2 = 6.2831853;

// what a block is by its colour: leaves (green over red and blue: they go first and flutter), stone (grey, unsaturated: heavy, turns slowly), a light (bright and warm: it keeps its glow)
vec3 kindOf(vec3 c) {
  float hi = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  float sat = hi - lo;
  float leaf = smoothstep(0.04, 0.16, c.g - max(c.r, c.b)) * step(0.15, c.g);
  float stone = (1.0 - smoothstep(0.06, 0.16, sat)) * (1.0 - leaf);
  float light = smoothstep(0.85, 0.95, hi) * smoothstep(0.2, 0.4, c.r - c.b) * (1.0 - leaf);
  return vec3(leaf, stone, light);
}

vec3 whirl(float a1, float a2, float g) {
  float r = 1.2 + a1 * uVR;
  float w = 2.6 - 1.4 * a1;
  float an = a2 * PI2 + w * g;
  return vec3(cos(an) * r, uVH + (a1 - 0.5) * uVR * 1.1 + (a2 - 0.5) * 1.2 + sin(g * 1.7 + a1 * 12.0) * 0.3, -uVD + sin(an) * r);
}

struct Block { float set; float hero; float t0; float u; float s; vec3 p; mat4 V; mat4 P; float vis; float local; };

Block flight() {
  Block b;
  b.set = step(15.5, iB.w);
  b.hero = step(7.5, iB.w - b.set * 16.0);
  b.V = b.set > 0.5 ? uView1 : uView0;
  b.P = b.set > 0.5 ? uProj1 : uProj0;
  vec3 org = b.set > 0.5 ? uOrigin1 : uOrigin0;
  b.local = b.set > 0.5 ? uLocal1 : uLocal0;
  b.vis = b.set > 0.5 ? uVis1 : uVis0;
  // the leaves leave first and land last (the trees open at the end), the rest by the wave from the hero; the hero keeps its own order
  vec3 k = kindOf(iB.rgb);
  float order = mix(1.0, 0.55, k.x * (1.0 - step(7.5, iB.w - step(15.5, iB.w) * 16.0)));
  b.t0 = iC.x * order * uW + iC.y * uJ;
  b.u = clamp((b.local - b.t0) / uD, 0.0, 1.0);
  b.s = b.u * b.u * b.u;
  vec3 home = iA.xyz;
  vec3 outw = vec3(home.x - org.x, 0.0, home.z - org.z);
  outw /= max(length(outw), 0.001);
  vec3 over = home + vec3(0.0, uArc * (0.6 + iC.z * 0.8), 0.0) + outw * (0.8 + 2.0 * iC.w);
  vec3 h = (b.V * vec4(home, 1.0)).xyz;
  vec3 q = (b.V * vec4(over, 1.0)).xyz;
  // a block never comes at the eye: the top of its arc is no nearer the camera than where it stood (a lamp or a bush in front of the camera flies off into the picture, not into the lens)
  q.z = min(q.z, h.z - 0.4);
  vec3 v = whirl(iC.z, iC.w, uG);
  // the hero's blocks go to the heart of the whirl: the light gathers round the hero
  vec3 heart = vec3(0.0, uVH, -uVD);
  v = mix(v, heart + (v - heart) * 0.3, b.hero);
  float s = b.s;
  b.p = (1.0 - s) * (1.0 - s) * h + 2.0 * (1.0 - s) * s * q + s * s * v;
  // a leaf flutters on its way, side to side; a stone sags a little before it lifts (it is heavy)
  float mid = sin(3.14159 * b.u);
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
varying vec3 vCol;
varying vec3 vNor;
varying vec3 vLoc;
varying float vEm;
varying float vFly;
varying float vWarm;

mat3 turn(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t*k.x*k.x + c, t*k.x*k.y + s*k.z, t*k.x*k.z - s*k.y, t*k.x*k.y - s*k.z, t*k.y*k.y + c, t*k.y*k.z + s*k.x, t*k.x*k.z + s*k.y, t*k.y*k.z - s*k.x, t*k.z*k.z + c);
}

void main() {
  Block b = flight();
  float uc = b.u;
  vec3 ax = normalize(vec3(sin(iC.z * 91.0), cos(iC.w * 57.0), sin((iC.z + iC.w) * 33.0)) + 0.001);
  // light things tumble faster, stone slower
  vec3 k = kindOf(iB.rgb);
  float tumble = mix(1.0, 1.8, k.x) * mix(1.0, 0.55, k.y);
  float ang = (uSpin * PI2 * uc * uc * (3.0 - 2.0 * uc) + 2.0 * max(b.local - b.t0 - uD, 0.0)) * tumble;
  // in the whirl every block is one size, whatever it was at its place
  float size = mix(iA.w, uCube, b.s) * b.vis;
  // the click of a block that lands: a little squeeze, then up to 1.08 and back to its size, its place not moved
  float tau = uG - (uLand1 - b.t0);
  float pop = 0.0;
  if (b.set > 0.5 && uPop > 0.5 && tau > 0.0 && tau < 0.2) {
    pop = tau < 0.05 ? -0.06 * sin(3.14159 * tau / 0.05) : 0.08 * sin(3.14159 * (tau - 0.05) / 0.15);
  }
  size *= 1.0 + pop;
  // within about 3 m of the camera a block in the air slips aside out of the middle of the view and shrinks away, so it never covers the screen (at its place it is the scene itself)
  float air = smoothstep(0.0, 0.12, uc) * (1.0 - smoothstep(0.88, 1.0, uc));
  float near = (1.0 - smoothstep(1.0, 3.2, length(b.p))) * air;
  vec2 side = b.p.xy / max(length(b.p.xy), 0.05);
  b.p.xy += side * near * 1.6;
  b.p.z = min(b.p.z, mix(b.p.z, -1.2, near));
  size *= mix(1.0, 0.12, near);
  mat3 R = turn(ax, ang) * mat3(b.V);
  vec3 p = b.p + R * (position * size);
  vNor = R * normal;
  vLoc = position;
  vCol = iB.rgb;
  vFly = uc;
  // the glow: of a flight, of the hero (wrapped in light), of the crossing in the whirl, of the click, and of the wave of light over the place when it is whole
  float cross = 1.0 - abs(2.0 * b.vis - 1.0);
  float wave = 0.0;
  if (uWave > 0.0) {
    vec3 org = b.set > 0.5 ? uOrigin1 : uOrigin0;
    float d = length(iA.xz - org.xz);
    wave = smoothstep(2.5, 0.0, abs(d - uWave)) * 0.25;
  }
  // a light keeps its glow on its way (a lantern's flame hangs in the air a moment), and glows the more in the breath
  vEm = sin(3.14159 * uc) * 0.45 + b.hero * 0.75 * sin(3.14159 * uc) + cross * 0.6 + max(pop, 0.0) * 4.0 + wave + k.z * (0.5 * sin(3.14159 * min(uc * 1.6, 1.0)) + uBreath * 0.6);
  vWarm = uBreath * (1.0 - uc);
  gl_Position = b.P * vec4(p, 1.0);
}
`;

export const BLOCK_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform float uAlpha;
uniform float uNight;
varying vec3 vCol;
varying vec3 vNor;
varying vec3 vLoc;
varying float vEm;
varying float vFly;
varying float vWarm;
uniform vec3 uGold;
void main() {
  vec3 n = normalize(vNor);
  float l = max(dot(n, normalize(vec3(0.35, 0.85, 0.4))), 0.0);
  vec3 q = abs(vLoc) * 2.0;
  float e = smoothstep(0.84, 0.95, q.x) + smoothstep(0.84, 0.95, q.y) + smoothstep(0.84, 0.95, q.z);
  // at its place a block is the colour it was seen with; in the air it is shaded as a cube, with its edges
  float shade = mix(1.0, (0.7 + 0.45 * l) * (e > 1.5 ? 0.8 : 1.0), vFly);
  vec3 c = vCol * shade + uTint * vEm * 0.55;
  // the breath: the place in golden light, as at the end of a day; the cubes in the air catch the light on their upper faces
  c = mix(c, c * (0.72 + 0.42 * uGold) + uGold * 0.06, vWarm * 0.75);
  c += uGold * pow(l, 6.0) * vFly * (1.0 - vFly) * 0.6;
  // a rim of the destination's light round every cube in the air, and by night the cube lit from inside a little: never dark and dull in the whirl
  float air = sin(3.14159 * vFly);
  float rim = pow(1.0 - abs(n.z), 2.0);
  c += uTint * rim * air * (0.1 + 0.5 * uNight);
  c = mix(c, max(c, vCol * 0.75 + uTint * 0.25), air * uNight * 0.7);
  gl_FragColor = vec4(c, uAlpha);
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
    if (ph > 0.0 && ph < 1.0 && iC.z > 0.9) a = 1.0 - ph;
    p = home + vec3((iC.w - 0.5) * 0.8, 0.3 + ph * 1.4, (iC.z - 0.5) * 0.8);
    // the breath: motes and petals leave the ground and rise slowly, swaying, before anything falls apart
    if (uBreath > 0.0 && iC.w > 0.93 && ph <= 0.0) {
      float up = uBreath * (0.6 + iC.z * 0.9);
      p = home + vec3(sin(uBreath * 4.0 + iC.z * 40.0) * 0.35, 0.15 + up, cos(uBreath * 3.0 + iC.w * 30.0) * 0.35);
      a = max(a, smoothstep(0.0, 0.35, uBreath) * (0.55 + 0.45 * sin(uBreath * 9.0 + iC.z * 60.0)));
      vStar = 1.0;
    }
  } else {
    float age = uG - (uLand1 - b.t0);
    float ph = age / 0.28;
    if (ph > 0.0 && ph < 1.0 && iC.z > 0.86) a = 1.0 - ph;
    p = home + vec3((iC.w - 0.5) * 0.8, 0.3 + ph * 1.4, (iC.z - 0.5) * 0.8);
    // a firefly: it rises slowly from where its block landed and twinkles, fading at the end of its life
    if (iC.w > 0.955 && age > 0.0 && age < uFire) {
      float k = age / uFire;
      float tw = 0.6 + 0.4 * sin(age * (7.0 + iC.z * 9.0) + iC.z * 40.0);
      a = max(a, (1.0 - k) * tw * smoothstep(0.0, 0.15, k) * uNightGlow);
      p = home + vec3(sin(age * 1.3 + iC.z * 20.0) * 0.5, 0.4 + age * 0.55, cos(age * 1.1 + iC.w * 30.0) * 0.5);
      vStar = 1.0;
    }
  }
  a *= b.vis;
  vec4 view = b.V * vec4(p, 1.0);
  // the little spirits of light: some of the hero's blocks circle the heart of the whirl as round glowing sparks, and fly apart as the hero is put together
  if (((b.hero > 0.5 && iC.w > 0.45) || iC.w > 0.992) && b.s > 0.5) {
    float s = smoothstep(0.5, 1.0, b.s);
    float an = iC.w * PI2 * 3.0 + uG * (1.2 + iC.z * 1.4);
    float r = 0.7 + iC.z * 0.9 + (1.0 - s) * 2.5;
    view = vec4(vec3(0.0, uVH, -uVD) + vec3(cos(an) * r, sin(uG * 2.3 + iC.z * 20.0) * 0.35 + (iC.w - 0.7) * 1.2, sin(an) * r * 0.6), 1.0);
    a = s * b.vis * (0.75 + 0.25 * sin(uG * 8.0 + iC.z * 50.0));
    vStar = 0.5;
  }
  vA = a;
  gl_Position = b.P * view;
  // a spark near the eye is not a blot: its size is kept under a small part of the screen
  gl_PointSize = a > 0.0 ? min(uPx * (0.3 + a) / max(gl_Position.w, 0.5), uPx * 0.3) : 0.0;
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
  float star = max(smoothstep(0.08, 0.0, abs(d.x)), smoothstep(0.08, 0.0, abs(d.y))) * smoothstep(0.5, 0.1, r);
  vec3 base = mix(uWarm, uTint, vStar);
  gl_FragColor = vec4(mix(base, uSpark, star) * (soft * 0.55 + star * vA * 0.85), 1.0);
}
`;

/** the ground behind the whirl: the sky of the place left, the deep of the whirl lit by the place it goes to, the sky of the place come to; stars by night, and the glow of the whirl's heart */
export const BACK_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const BACK_FRAGMENT = /* glsl */ `
uniform vec3 uTopA;
uniform vec3 uLowA;
uniform vec3 uTopB;
uniform vec3 uLowB;
uniform vec3 uTop;
uniform vec3 uLow;
uniform vec3 uTint;
uniform vec2 uHeart;
uniform float uAspect;
uniform float uInto;
uniform float uOut;
uniform float uNight;
uniform float uAlpha;
uniform float uG;
uniform float uHasA;
uniform float uHasB;
uniform float uLinA;
uniform float uLinB;
uniform sampler2D uFrameA;
uniform sampler2D uMaskA;
uniform sampler2D uFrameB;
uniform sampler2D uMaskB;
uniform vec3 uGold;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.03 + 1.7) * 0.3 + noise(p * 4.1 + 4.3) * 0.15; }
// the sky of a place as it was seen (its pixels where nothing stood), over the mean of its colours elsewhere (there the blocks stand in front)
vec3 placeSky(sampler2D frame, sampler2D mask, vec3 top, vec3 low, float has, float lin) {
  vec3 g = mix(low, top, smoothstep(0.0, 1.0, vUv.y));
  if (has < 0.5) return g;
  vec3 seen = texture2D(frame, vUv).rgb;
  // the mask is read with no blending: 1 sky, a half a pixel kept as it was seen (no block was made for it), 0 a block that flies away
  float mr = texture2D(mask, vUv).r;
  float m = step(0.4, mr);
  // where a block stood, the sky seen right above it goes on down (the first open pixel up the column), so no pale cut-out of the houses is left when they fly away
  vec3 above = g;
  float found = 0.0;
  for (int i = 2; i <= 9; i++) {
    vec2 q = vec2(vUv.x, min(1.0, vUv.y + float(i * i) * 0.005));
    // the farther up the sky was found, the less it is trusted: no hard cut-out where it was found and where not
    float mq = step(0.99, texture2D(mask, q).r) * (1.0 - step(0.001, found));
    above = mix(above, texture2D(frame, q).rgb, mq);
    found = max(found, mq * (1.0 - float(i * i) / 100.0));
  }
  seen = mix(above, seen, m);
  seen = mix(seen, pow(max(seen, vec3(0.0)), vec3(1.0 / 2.2)), lin);
  return mix(g, seen, max(m, found));
}
void main() {
  vec3 a = placeSky(uFrameA, uMaskA, uTopA, uLowA, uHasA, uLinA);
  vec3 b = placeSky(uFrameB, uMaskB, uTopB, uLowB, uHasB, uLinB);
  // the deep of the whirl, lit by the place it goes to round its heart
  vec2 p = (vUv - uHeart) * vec2(uAspect, 1.0);
  float r = length(p);
  float an = atan(p.y, p.x);
  vec3 deep = mix(uLow, uTop, smoothstep(0.0, 1.0, vUv.y)) + uTint * smoothstep(0.9, 0.0, r) * 0.45;
  // light streaks that wind into the heart: a spiral of a few arms, turning
  float arms = sin(an * 3.0 + log(r + 0.02) * 7.0 + uG * 5.0);
  float streak = smoothstep(0.82, 1.0, arms) * smoothstep(1.1, 0.15, r) * smoothstep(0.03, 0.14, r);
  deep += uTint * streak * 0.22;
  // star dust drawn inward along the spiral: small points in cells of the turning, sinking towards the heart
  float lr = log(r + 0.03) + uG * 0.9;
  vec2 cell = vec2(floor((an + lr * 1.4) * 7.0), floor(lr * 9.0));
  float h = hash(cell);
  vec2 inCell = vec2(fract((an + lr * 1.4) * 7.0), fract(lr * 9.0)) - 0.5;
  float dust = step(0.86, h) * smoothstep(0.16, 0.0, length(inCell)) * smoothstep(1.2, 0.2, r) * smoothstep(0.02, 0.1, r);
  deep += mix(uTint, vec3(1.0), 0.6) * dust * (0.35 + 0.45 * uNight) * (0.6 + 0.4 * sin(uG * 6.0 + h * 50.0));
  // soft clouds drawn round in the whirl: a few layers of smooth noise in the turning, light on their upper sides
  float turnA = an + lr * 1.2;
  vec2 sw = vec2(cos(turnA), sin(turnA)) * 1.8 + vec2(lr * 1.7, -lr * 1.3);
  float cl = fbm(sw * 1.3) * 0.65 + fbm(sw * 2.7 + 3.1) * 0.35;
  float cloud = smoothstep(0.48, 0.78, cl) * smoothstep(1.5, 0.35, r) * smoothstep(0.08, 0.3, r);
  deep = mix(deep, mix(uTop, vec3(1.0), 0.55) + uGold * 0.12, cloud * 0.42);
  // shafts of light from the heart, slowly turning, falling through the clouds
  float shaft = pow(0.5 + 0.5 * sin(an * 9.0 + sin(an * 2.0 + uG * 0.6) * 1.8 - uG * 0.35), 7.0) * smoothstep(1.6, 0.05, r);
  deep += uGold * shaft * (0.16 + 0.1 * cloud);
  // the column of light that stands up through the heart: gold in its middle, the colour of the place gone to at its edges
  float col = abs((vUv.x - uHeart.x) * uAspect);
  deep += mix(uGold, uTint, smoothstep(0.0, 0.12, col)) * exp(-col * 14.0) * 0.35 * smoothstep(0.0, 0.6, uInto) * (1.0 - uOut);
  // the stars of the night stand still behind
  float sh = hash(floor(gl_FragCoord.xy / 3.0));
  deep += vec3(0.9, 0.92, 1.0) * step(0.9965, sh) * (0.55 + 0.45 * sin(uG * 3.0 + sh * 80.0)) * uNight;
  vec3 c = mix(a, deep, uInto);
  c = mix(c, b, uOut);
  // the stars stay faintly over the sky come to, by night
  c += vec3(0.9, 0.92, 1.0) * step(0.9965, sh) * uNight * uOut * (1.0 - uOut) * 0.8;
  gl_FragColor = vec4(c, uAlpha);
}
`;

/** the rune of the whirl: a ring of light with a star of eight points and small marks round it, turning slowly, in the light of the place it goes to */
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
// lying on the ground it is seen at a slant, its lines thinner: they are drawn wider there, and it glows more, so it reads round the hero's feet
float wide() { return 1.0 + 1.6 * (1.0 - uRise); }
float line(float d, float w) { return smoothstep(w * wide(), 0.0, abs(d)); }
void main() {
  // the rune breathes: a little larger and brighter on a slow beat
  float beat = 0.5 + 0.5 * sin(uG * 4.2);
  float r = length(vP) / (0.96 + 0.04 * beat);
  float a = atan(vP.y, vP.x) + uG * 0.5;
  float back = atan(vP.y, vP.x) - uG * 0.8;
  float rings = line(r - 0.92, 0.018) + line(r - 0.84, 0.01) * 0.7 + line(r - 0.42, 0.012) * 0.6 + line(r - 0.25, 0.01) * 0.5;
  // a star of eight points: two squares turned against each other
  vec2 q = vec2(cos(a), sin(a)) * r;
  vec2 q2 = mat2(0.7071, -0.7071, 0.7071, 0.7071) * q;
  float sq1 = line(max(abs(q.x), abs(q.y)) - 0.6, 0.012);
  float sq2 = line(max(abs(q2.x), abs(q2.y)) - 0.6, 0.012);
  // small marks between the two outer rings, sixteen of them, turning one way; six signs on the inner ring turning the other way, each lit in turn
  float marks = step(0.85, r) * step(r, 0.91) * line(fract(a * 16.0 / 6.2831853) - 0.5, 0.06);
  float six = fract(back * 6.0 / 6.2831853);
  float which = floor(back * 6.0 / 6.2831853);
  float lit = 0.4 + 0.6 * smoothstep(0.6, 1.0, sin(uG * 3.0 - which * 1.047));
  float signs = step(0.47, r) * step(r, 0.58) * (line(six - 0.5, 0.05) + line(r - 0.525 + (six - 0.5) * 0.1, 0.008)) * lit;
  float glow = smoothstep(1.0, 0.0, r) * (0.1 + 0.08 * beat) * (1.0 + 1.5 * (1.0 - uRise));
  float v = (rings + (sq1 + sq2) * 0.75 + marks * 0.8 + signs) * step(r, 1.0) * (0.8 + 0.3 * beat) + glow;
  // gold at its heart, the colour of the place gone to at its rings
  vec3 hue = mix(uGold, uTint, smoothstep(0.3, 0.9, r));
  gl_FragColor = vec4(hue * v * uA, 1.0);
}
`;
