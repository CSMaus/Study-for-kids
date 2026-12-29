/**
 * the programs of the passage of cubes (plan.ts gives the same motion as numbers, and the checks hold the two together). every block is one instance of a cube; its place, size, colour, flags,
 * key, scatter, seeds and the layers of its texture are the numbers of the instance, and where it is at a moment is a formula of the time: the vertex shader computes the flight, the turn,
 * the whirl and the click when it lands. the blocks of the place left and of the place come to are in the one buffer, each set with the view of the camera it was seen with and the light
 * of its scene; the whirl is in the space of the camera, so it looks the same from both.
 *
 * a block at its place is the world itself (25.12.2026, real blocks): the texture of its face from the array of textures, lit as three.js lights a material of the world (the ambient, the
 * hemisphere, two suns, over pi), with the scene's fog, written out as the screen shows it. in the air it keeps its texture and light and gains a rim of the light of the place gone to.
 */

/** the funnel of the tornado, shared by the blocks of the places and the swarm of small cubes in its walls */
const FUNNEL = /* glsl */ `
const float PI2 = 6.2831853;

// the funnel: its radius at a height (narrow at the hero, about 9 m at the top), its turn with gusts, a point of one of its six spiral arms with clear sky between them
// (the funnel flares hard upward, so from under it its wall fills the view round the round of sky, as in the sketch)
float prof(float hh) { return 1.3 + 0.3 * hh + 0.055 * hh * hh; }
float omOf(float t) { return t + 0.22 * sin(t * 2.3) + 0.13 * sin(t * 3.9 + 1.0); }
// how far the whirl has turned (seconds at full speed: it spins up from still and slows as it sets the place come to down); a mote is carried faster than the cubes
uniform float uSpinW;
float spinMul = 1.0;
vec3 funnel(vec3 A, float s1, float s2, float s3, float g, float lift, float wide) {
  float band = floor(s3 * 5.0);
  // (the wall begins a little over the camera: blocks at its height went past it huge and few)
  float hh = 1.6 + pow(s2, 0.75) * 12.0;
  // a thick wall: each arm wide round and deep, so the funnel is dense with small cubes as in the sketch (a thin line of cubes was sparse and flat)
  float r = prof(hh) * (0.84 + s1 * 0.22);
  // (the movement has to be seen: the turn is followed by the eye, about 0,7 of a round a second at the foot and faster up the funnel, with gusts)
  // five clear spiral arms with sky between them (each arm narrow, so its turn is followed by the eye; a whole cloud of cubes looked only stirred)
  float th = band / 5.0 * PI2 + hh * 0.22 + (fract(s1 * 7.31 + s2 * 3.7) - 0.5) * 0.2 + (7.0 + 0.08 * hh) * spinMul * uSpinW + 0.08 * sin(g * 2.3 + s1 * 5.0);
  hh += 0.5 * sin(g * 1.7 + s1 * 6.0) + lift;
  r *= (1.0 + 0.08 * sin(g * 2.1 + s1 * 9.0)) * wide;
  vec3 sw = vec3(sin(g * 1.1 + hh * 0.22) * 0.09 * hh, 0.0, cos(g * 0.9 + hh * 0.19) * 0.07 * hh);
  return A + vec3(cos(th) * r, hh, sin(th) * r) + sw;
}
`;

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
// the portal (26.12.2026): 1 when the middle is the window, its middle in the space of the camera, its half width and height, how open it is
uniform float uPortal;
uniform vec3 uWin;
uniform vec2 uWinR;
uniform float uOpen;
// the tornado (26.12.2026, the sketch «Торнадо»): 1 when the middle is the funnel; the foot of its axis (the hero's feet) in the space of each set's camera; how far the place left has
// gone up out of it, how far the place come to has come down it, how high the hero has risen in its column of light; the camera of the passage for each set (it goes under the hero
// and looks up into the funnel, then down onto the place come to)
uniform float uTornado;
uniform vec3 uAxis0;
uniform vec3 uAxis1;
uniform float uGone;
uniform float uCome;
uniform float uRise;
uniform mat4 uCamT0;
uniform mat4 uCamT1;

${FUNNEL}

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
  if (uPortal > 0.5) {
    if (b.set > 0.5) {
      // its ground already lies flat (no tilted tiles in the window nor at the camera as it goes through): only the things on it wait and settle
      if (iA.y < org.y + 0.05) {
        b.p = h;
        b.u = 0.0;
        b.s = 0.0;
        return b;
      }
      // the place come to waits a little over its places (seen whole through the window) and settles in the wave from the hero, as it lands
      vec3 hover = home + vec3(0.0, 0.15 + iC.x * 0.9 + iC.w * 0.3, 0.0);
      b.p = mix(h, (b.V * vec4(hover, 1.0)).xyz, s);
      return b;
    }
    // the place left: the small blocks near the window are drawn into its ring on spirals, the rest sink into the dusk and melt into light
    vec2 d0 = h.xy - uWin.xy;
    float a = atan(d0.y, d0.x) + s * (2.2 + iC.z * 1.5);
    vec3 ring = uWin + vec3(cos(a) * uWinR.x * (1.12 + iC.w * 0.15), sin(a) * uWinR.y * (1.12 + iC.w * 0.15), 0.3);
    vec3 sink = h + vec3(h.x * 0.12, -7.0 - iC.z * 5.0, 0.0);
    float pulled = step(iC.w, 0.5) * step(-h.z, 30.0);
    vec3 to = mix(sink, ring, max(pulled, b.hero));
    vec3 lift = mix(h, q, 0.35);
    b.p = (1.0 - s) * (1.0 - s) * h + 2.0 * (1.0 - s) * s * lift + s * s * to;
    return b;
  }
  if (uTornado > 0.5) {
    // the place left stands a little longer and then goes (the sketch: the houses and the tree still stand as it begins to fall apart)
    if (b.set < 0.5) s = s * s;
    // the place come to is put together on the funnel's own clock, from the hero out, the crowns of the trees with their trunks (not last): by the time the funnel is down
    // it stands nearly whole, its houses and trees there (the sketch at 2,6 s)
    else {
      // from the ground up: the ground and the foot of the trees and walls stand first, the crowns and roofs fall onto them as the funnel comes down
      float far = clamp(length(iA.xz - org.xz) / 32.0, 0.0, 1.0);
      float up = clamp((iA.y - org.y) / 7.0, 0.0, 1.0);
      float d = 0.02 + 0.22 * up + 0.12 * far + 0.05 * iC.y;
      b.u = 1.0 - smoothstep(d, d + 0.3, uCome);
      s = b.u * b.u;
      b.s = s;
    }
    float s3 = fract(iC.z * 7.13 + iC.w * 3.71);
    bool ground = iA.y < org.y + 0.05;
    if (b.hero > 0.5) {
      // the hero rises whole in the column of light (the place left), or comes down it whole (the place come to)
      b.p = h + vec3(0.0, b.set > 0.5 ? 2.4 * s : 2.4 * uRise, 0.0);
      return b;
    }
    vec3 A = b.set > 0.5 ? uAxis1 : uAxis0;
    vec3 to;
    if (ground && b.set > 0.5) {
      // the ground of the place come to lies where it lies: the funnel comes down over real ground
      b.p = h;
      return b;
    } else if (ground && iC.w < 0.35) {
      // most of the ground is torn up into the funnel over the camera (the funnel is dense, as in the sketch); the rest stays as the square under it
      to = funnel(A, iC.z, iC.w / 0.35, s3, uG, uGone * uGone * 16.0, 1.0 + uGone * 0.8);
    } else if (ground) {
      // the rest of the square stays under the funnel, the real place, and falls away into the light only as the place left goes
      // (it sinks away below as the camera goes down under the hero, so the camera never looks up at the square's underside)
      to = h + vec3(0.0, -uRise * uRise * (8.0 + iC.z * 4.0) - uGone * uGone * 14.0, 0.0);
    } else if (b.set > 0.5) {
      // the place come to comes down the funnel from above it
      // and as it comes down each block gathers over its own place, a little up, so the place stands whole and dense while its blocks sit (not a ring hanging over bare ground)
      float c = 1.0 - uCome;
      vec3 over = h + vec3(0.0, 0.4 + iC.w * 1.6, 0.0);
      to = mix(funnel(A, iC.z, iC.w, s3, uG, c * c * 9.0, 1.0 + 0.3 * c), over, smoothstep(0.1, 0.5, uCome));
    } else {
      // the place left goes round the funnel, then up and out of it
      to = funnel(A, iC.z, iC.w, s3, uG, uGone * uGone * 16.0, 1.0 + uGone * 0.8);
    }
    vec3 mid = mix(h, to, 0.5) + vec3(0.0, ground ? 0.0 : 1.5, 0.0);
    b.p = (1.0 - s) * (1.0 - s) * h + 2.0 * (1.0 - s) * s * mid + s * s * to;
    return b;
  }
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
uniform float uDolly;
uniform float uPull;
varying float vClip;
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
  if (uPortal > 0.5) {
    // the portal: a block keeps its shape (a tile flies as a tile); a block drawn into the ring goes small and melts into it, one that sinks melts into the dusk; the place come to keeps its size
    dims = iE.xyz;
    ang = b.set > 0.5 ? 0.12 * uc : ang * 0.8;
    size = iA.w * b.vis;
    if (b.set < 0.5) {
      float pull = max(step(iC.w, 0.5), b.hero);
      size *= mix(1.0 - smoothstep(0.35, 0.95, b.s), mix(1.0, 0.3, smoothstep(0.0, 0.5, b.s)) * (1.0 - smoothstep(0.82, 1.0, b.s)), pull);
    }
  }
  bool groundT = iA.y < (b.set > 0.5 ? uOrigin1.y : uOrigin0.y) + 0.05;
  if (uTornado > 0.5) {
    // the tornado: a block keeps its shape, and in the funnel every block is small (a big plate goes to a small piece); the hero is whole and does not turn; the place left goes as it
    // leaves the funnel, the ground as it falls into the clouds
    dims = iE.xyz;
    float most = max(iE.x, max(iE.y, iE.z)) * iA.w;
    float inF = smoothstep(0.0, 0.3, uc);
    size = iA.w * b.vis * mix(1.0, min(0.35, (0.1 + 0.15 * fract(iC.z * 13.7)) / max(most, 0.001)), inF);
    // in the funnel a flat plate or leaf becomes a small cube (flat plates turning read as paper, not blocks)
    dims = mix(iE.xyz, vec3(max(iE.x, max(iE.y, iE.z))), inF);
    if (b.hero > 0.5) {
      ang = 0.0;
      size = iA.w * b.vis * (b.set > 0.5 ? 1.0 : 1.0 - smoothstep(0.6, 1.0, uGone));
    } else if (groundT && b.set > 0.5) {
      // the ground of the place come to: whole and still, as it lies
      size = iA.w * b.vis;
      ang = 0.0;
    } else if (groundT && iC.w >= 0.35) {
      // the ground that stays: whole and still till it falls away
      size = iA.w * b.vis * (1.0 - smoothstep(0.5, 1.0, uGone));
      ang *= uGone;
    } else if (b.set < 0.5) size *= 1.0 - smoothstep(0.55, 0.98, uGone);
  }
  // the camera of the passage for this set (only the tornado moves it; else it is the camera the set was seen with)
  mat4 camT = b.set > 0.5 ? uCamT1 : uCamT0;
  b.p = (camT * vec4(b.p, 1.0)).xyz;
  // the click of a block that lands: a little squeeze, then up to 1.08 and back to its size, its place not moved
  float tau = uG - (uLand1 - b.t0);
  float pop = 0.0;
  if (b.set > 0.5 && uPop > 0.5 && tau > 0.0 && tau < 0.24) {
    pop = tau < 0.05 ? -0.06 * sin(3.14159 * tau / 0.05) : 0.08 * sin(3.14159 * (tau - 0.05) / 0.19) * exp(-(tau - 0.05) * 6.0);
  }
  size *= 1.0 + pop;
  // within about 7 m of the camera a block in the air slips aside out of the middle of the view and shrinks away, so it never covers the screen (at its place it is the scene itself):
  // as soon as it lifts, and till the last of its landing (round 4)
  // (in the tornado the camera stands inside the funnel: a block that has reached it is in the air too)
  float air = smoothstep(0.0, 0.04, uc) * (uTornado > 0.5 ? 1.0 : 1.0 - smoothstep(0.86, 1.0, uc));
  // (in the tornado the blocks near the camera shrink a good way out: big coarse cubes at the eye hid the frame)
  float near = (uTornado > 0.5 ? 1.0 - smoothstep(1.2, 5.5, length(b.p)) : 1.0 - smoothstep(2.0, 7.0, length(b.p))) * air;
  vec2 side = b.p.xy / max(length(b.p.xy), 0.05);
  float aside = near * (1.0 - uTornado);
  b.p.xy += side * aside * 2.6;
  b.p.z = min(b.p.z, mix(b.p.z, -1.2, aside));
  size *= mix(1.0, 0.12, near);
  mat3 T = turn(ax, ang);
  mat3 RT = T * mat3(b.V);
  mat3 R = mat3(camT) * RT;
  vec3 p = b.p + R * (position * dims * size);
  // the camera of the portal goes on to the window (the place left comes nearer); the place come to is seen through the window from as far behind the place it ends at, and what stands
  // behind that place is not seen (the window shows only what lies beyond it)
  vClip = p.z;
  if (uPortal > 0.5) p.z += b.set > 0.5 ? -uPull : uDolly;
  // the light is counted in the world: the turn of the flight, taken back out of the camera's view
  vNor = transpose(mat3(b.V)) * (RT * normal);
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
  float twinkle = (uPortal + uTornado > 0.5 ? 0.0 : 1.0) * b.s * (0.15 + 0.45 * pow(max(sin(uG * 6.0 + iC.z * 50.0 + iC.w * 20.0), 0.0), 4.0));
  float ringGlow = uPortal > 0.5 && b.set < 0.5 ? smoothstep(0.45, 0.95, b.s) * max(step(iC.w, 0.5), b.hero) * 2.5 + smoothstep(0.5, 0.9, b.s) * (1.0 - step(iC.w, 0.5)) * 0.8 : 0.0;
  vEm = ringGlow + sin(3.14159 * uc) * 0.3 +b.hero * 0.6 * sin(3.14159 * uc) + cross * 0.35 + flash + wave + twinkle + k.z * (0.5 * sin(3.14159 * min(uc * 1.6, 1.0)) + uBreath * 0.4);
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
uniform float uDusk;
uniform float uHazeT;
uniform vec3 uHazeC;
uniform float uPullF;
uniform vec3 uHot;
varying float vClip;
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
  // through the window only what lies beyond the place the camera ends at
  if (set == 1 && uPullF > 0.01 && vClip > 0.3) discard;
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
  if (set == 0 && uDusk > 0.0) {
    // the dusk round the window: the place left darkens, the window behind it is its sun (a warm rim on the faces that turn from the eye, the side to the eye in shade); what is drawn into the ring glows hot
    float edge = pow(1.0 - abs(n.z), 2.0);
    c = mix(c, c * 0.62 + uHot * edge * 0.3, uDusk * (0.4 + 0.6 * lift));
    // what is drawn into the ring takes its hot light as it nears it
    c = mix(c, uHot * (0.9 + 0.2 * vEm), clamp((vEm - 0.6) * 0.45, 0.0, 0.85) * uDusk);
  }
  if (uHazeT > 0.0) {
    // the tornado: the funnel in a warm lilac and rose haze, thicker with distance; the faces that turn up to the light catch it gold
    float hz = smoothstep(2.0, 16.0, vDepth) * 0.55 + 0.12;
    c = mix(c, uHazeC, hz * uHazeT);
    c += uHot * pow(max(n.y, 0.0), 2.0) * 0.14 * uHazeT;
  }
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
  vec4 view = (b.set > 0.5 ? uCamT1 : uCamT0) * (b.V * vec4(p, 1.0));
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
// how much of the sun's glare and shafts is drawn (the tornado: little, so its round of sky is blue with a cloud, not a white star)
uniform float uSunK;
uniform float uNight;
uniform float uVeil;
uniform float uGround;
uniform float uG;
uniform float uAlpha;
uniform float uDusk;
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
  // (in the dusk of the passage the sun is soft: its own glow gives way to the dusk's warm one below)
  sky += uGold * (pow(toSun, 24.0) * 0.5 + pow(toSun, 4.0) * 0.12) * (1.0 - uNight * 0.6) * (1.0 - min(uDusk * 2.5, 0.8)) * uSunK;
  vec3 sideW = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)) + 0.0001);
  vec3 upW = cross(sideW, uSun);
  float an = atan(dot(dir, upW), dot(dir, sideW));
  float shafts = pow(0.5 + 0.5 * sin(an * 11.0 + sin(an * 3.0 + uG * 0.4) * 1.5 + uG * 0.25), 6.0) * smoothstep(0.2, 0.95, toSun) * uSunK;
  // clouds: big and soft, on a dome over the place, drifting with the wind; lit on the side to the sun, a little darker below
  vec2 cp = dir.xz / max(up + 0.18, 0.06) * 0.9 + vec2(uG * 0.06, uG * 0.02);
  float cl = fbm(cp * 0.7);
  // (straight up the dome squeezes its clouds into one white spot: they thin out there, so the round of sky over the tornado is blue)
  float cloud = smoothstep(0.5, 0.78, cl) * smoothstep(-0.05, 0.12, up) * (1.0 - 0.55 * smoothstep(0.6, 0.9, up));
  float lit = clamp(0.55 + 0.6 * (fbm(cp * 0.7 + uSun.xz * 0.25) - cl) + 0.35 * toSun, 0.0, 1.0);
  vec3 cloudC = mix(uCloud * 0.72, uCloud, lit) + uGold * toSun * 0.12 * (1.0 - uNight);
  sky = mix(sky, cloudC, cloud * 0.85 * (1.0 - uDusk * 0.85));
  sky += uGold * shafts * 0.14 * (1.0 - cloud * 0.6) * (1.0 - uNight * 0.5);
  if (uDusk > 0.0) {
    // the dusk round the portal (its sun is the window, uSun): long soft banks of cloud, the far ones cold and dim, the near ones by the window warm and lit through, soft rays out of the window
    float toW = max(dot(dir, uSun), 0.0);
    vec2 bp = vec2(atan(dir.x, -dir.z) * 2.2 + uG * 0.04, up * 10.0 + 0.3 * sin(dir.x * 3.0 + uG * 0.2));
    float bank = fbm(vec2(bp.x * 0.8, bp.y)) * 0.65 + fbm(vec2(bp.x * 2.1 + 3.0, bp.y * 1.7)) * 0.35;
    float banks = smoothstep(0.42, 0.72, bank);
    float lift = smoothstep(0.3, 0.75, fbm(vec2(bp.x * 0.8, bp.y) + uSun.xy * 0.6) - bank + 0.5);
    vec3 farC = mix(uTop * 1.1, uCloud * vec3(0.72, 0.74, 0.86), 0.45);
    vec3 nearC = uCloud * (0.82 + 0.25 * lift + 0.6 * pow(toW, 3.0));
    vec3 cc = mix(farC, nearC, smoothstep(0.15, 0.85, toW));
    sky = mix(sky, cc, banks * uDusk * 0.85);
    float ar = atan(dot(dir, upW), dot(dir, sideW));
    float rays = pow(0.5 + 0.5 * sin(ar * 13.0 + sin(ar * 5.0 + uG * 0.3) * 1.2), 6.0) * smoothstep(0.55, 0.95, toW);
    sky += uCloud * rays * 0.22 * uDusk * (1.0 - uNight * 0.4);
    sky += uCloud * (pow(toW, 10.0) * 0.45 + pow(toW, 2.0) * 0.12) * uDusk;
  }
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
  seaC = mix(seaC, uLow * (0.85 + 0.25 * sea) + uCloud * pow(toSun, 4.0) * 0.2, uDusk * 0.8);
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

/** the window of the portal and its ring are placed in the space of the camera of the passage: its middle, half width and height, how open, how far the camera has gone on */
const WINDOW_COMMON = /* glsl */ `
uniform mat4 uProjW;
uniform vec3 uWin;
uniform vec2 uWinR;
uniform float uOpen;
uniform float uDolly;
uniform float uT;
// a soft organic edge: an oval with a gentle unevenness, no teeth (the sketch's)
// (the edge lives: its unevenness flows round and wavers)
float jag(float a) { return 1.0 + 0.05 * sin(a * 3.0 + 1.3 + uT * 1.7) + 0.03 * sin(a * 5.0 + 0.4 - uT * 2.6) + 0.015 * sin(a * 11.0 + 2.0 + uT * 4.0); }
// the window is turned a little about the upright: not a sticker facing the eye
vec3 tiltW(vec3 v) { float c = cos(0.2), s = sin(0.2); return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); }
`;

/** a cube of the ring: rS its distance out from the inner edge (0 the hot gold edge, 1 the trailing rose and lilac outside), its angle, its height in the ring, its seed */
export const RING_VERTEX = /* glsl */ `
${WINDOW_COMMON}
attribute vec4 rS;
varying vec3 vN;
varying float vQ;
varying float vGlow;
varying vec3 vLocR;
mat3 turnR(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t*k.x*k.x + c, t*k.x*k.y + s*k.z, t*k.x*k.z - s*k.y, t*k.x*k.y - s*k.z, t*k.y*k.y + c, t*k.y*k.z + s*k.x, t*k.x*k.z + s*k.y, t*k.y*k.z - s*k.x, t*k.z*k.z + c);
}
void main() {
  float q = rS.x;
  // layers turning in turns: three layers, each its own way and speed
  float layer = floor(rS.w * 3.0);
  // (owner: the portal too must move: the whole ring turns one way, fast enough to see, its layers each at their own speed; the one going the other way hid the turn)
  float dir = 1.0;
  float a = rS.y * 6.2831853 + uT * dir * (0.95 - q * 0.5) * (0.8 + layer * 0.2) * 3.5;
  // (dense at the edge: most of the ring hugs the window)
  float rr = 1.0 + q * q * 0.22 + (rS.z - 0.5) * 0.03;
  // the outer cubes are drawn into the window over and over, in a spiral, shrinking as they reach its edge; the whole ring breathes
  // (three narrow streams in a spiral, not a scatter: a stream is seen to flow and turn, single scattered cubes only flicker)
  float drawn = step(0.72, q);
  float suck = fract(uT * 0.9 + rS.w * 3.1);
  float stream = floor(fract(rS.y * 3.0 + 0.001) * 3.0);
  a = mix(a, stream * 2.0944 + (fract(rS.y * 17.0) - 0.5) * 0.12 + uT * 2.2 + suck * 2.6, drawn);
  rr = mix(rr, mix(1.9, 1.0, suck), drawn);
  rr *= 1.0 + 0.05 * sin(uT * 5.0);
  float wave = 0.5 + 0.5 * sin(a * 3.0 - uT * 2.2 + 1.0);
  float keep = max(step(fract(rS.w * 7.3), 0.3 + 0.7 * wave + (1.0 - q) * 0.4), drawn);
  float born = smoothstep(0.0, 0.25, uOpen * 1.6 - fract(rS.y + 0.25) * 0.6);
  // always a little before the window's plane (the window hides what is behind it), deeper outside
  vec3 off = vec3(cos(a) * uWinR.x * jag(a) * rr, sin(a) * uWinR.y * jag(a) * rr, 0.08 + rS.z * (0.06 + q * 0.9));
  float pulse = 0.0;
  for (int i = 0; i < 3; i++) { float d = mod(a - uT * 3.6 - float(i) * 2.0944 + 3.14159, 6.2831853) - 3.14159; pulse += exp(-d * d * 20.0); }
  vGlow = pow(1.0 - q, 4.0) * 2.4 * (0.55 + 0.45 * wave) + 0.2 + 0.1 * wave + pulse * 1.8 * (0.5 + pow(1.0 - q, 2.0) * 1.4);
  vQ = q;
  float size = (0.05 + q * 0.2 + rS.z * 0.03) * born * keep * (1.0 - drawn * smoothstep(0.75, 1.0, suck)) * (1.0 + 0.15 * pulse);
  vec3 ax = normalize(vec3(sin(rS.w * 91.0), cos(rS.y * 57.0), sin(rS.z * 33.0)) + 0.001);
  mat3 T = turnR(ax, uT * (3.0 + rS.z * 4.0) + rS.w * 20.0);
  vN = T * normal;
  vLocR = position;
  vec3 p = uWin + tiltW(off) * max(uOpen, 0.001) + T * position * size;
  p.z += uDolly;
  gl_Position = uProjW * vec4(p, 1.0);
}
`;

export const RING_FRAGMENT = /* glsl */ `
uniform vec3 uRingGold;
uniform vec3 uRingRose;
uniform vec3 uRingLilac;
uniform float uNight;
varying vec3 vN;
varying float vQ;
varying float vGlow;
varying vec3 vLocR;
void main() {
  // the gradient out from the edge: gold, rose, lilac; each cube lit from inside, lighter in its middle, a soft bevel at its edges
  vec3 c = vQ < 0.28 ? mix(uRingGold, uRingRose, smoothstep(0.18, 0.28, vQ)) : mix(uRingRose, uRingLilac, smoothstep(0.5, 0.85, vQ));
  vec3 a = abs(vLocR) * 2.0;
  float edge = max(max(min(a.x, a.y), min(a.y, a.z)), min(a.x, a.z));
  float bevel = 1.0 - smoothstep(0.75, 1.0, edge) * 0.35;
  float face = 0.75 + 0.25 * abs(normalize(vN).z);
  // lit from inside: a light middle on each face, deeper to its edge (not cardboard)
  vec2 fuv = abs(vLocR.xy) + abs(vLocR.yz) + abs(vLocR.xz);
  float mid = 1.0 - smoothstep(0.2, 0.95, max(fuv.x, fuv.y));
  vec3 o = c * (0.72 + vGlow * 0.3 + mid * 0.4) * bevel * face * (1.0 + uNight * 0.25);
  o += c * max(vGlow - 1.8, 0.0) * 0.15;
  gl_FragColor = vec4(o, 1.0);
}
`;

/** the window: a soft-edged oval; inside, the place come to as its own drawing shows it (by the screen), richer than the dusk round it; a haze of its colour while it is not ready */
export const WINDOW_VERTEX = /* glsl */ `
${WINDOW_COMMON}
attribute float aE;
varying float vE;
void main() {
  vE = aE;
  vec3 p = uWin + tiltW(position * vec3(uWinR, 1.0)) * uOpen;
  p.z += uDolly;
  // the camera never goes through the window's plane in this program: the crossing changes the pictures
  p.z = min(p.z, -0.12);
  gl_Position = uProjW * vec4(p, 1.0);
}
`;

export const WINDOW_FRAGMENT = /* glsl */ `
uniform sampler2D uSide;
uniform vec2 uRes;
uniform float uReady;
uniform vec3 uHazeW;
uniform vec3 uHot;
uniform float uNight;
uniform float uT;
varying float vE;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 off = vec2(sin(uv.y * 30.0 + uT * 5.0), cos(uv.x * 26.0 + uT * 4.0)) * 0.007 * smoothstep(0.6, 1.0, vE);
  vec3 c = texture2D(uSide, uv + off).rgb;
  // no milky film: a little more contrast and colour, the place the brightest in the frame
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 1.2), 0.0) * (1.08 + uNight * 0.25);
  // while the place is made: a living haze of its colour, turning slowly round the middle, with sparks
  vec2 pc = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0) * 6.0;
  float ang = atan(pc.y, pc.x) + uT * 0.6 + vE * 2.0;
  float swirl = 0.5 + 0.25 * sin(ang * 3.0 + vE * 9.0 - uT * 2.0) + 0.25 * sin(ang * 5.0 - vE * 13.0 + uT * 1.3);
  float spark = step(0.985, fract(sin(dot(floor(gl_FragCoord.xy / 3.0) + floor(uT * 8.0), vec2(12.9898, 78.233))) * 43758.5453));
  vec3 haze = uHazeW * (0.8 + 0.35 * swirl) + uHot * (0.25 * (1.0 - vE) + spark * 0.8);
  c = mix(haze, c, uReady);
  // the haze flows on round the edge of the window over the place, in arms turning inward (the window lives, not a still picture)
  float flow = 0.5 + 0.5 * sin(ang * 4.0 + vE * 10.0 - uT * 4.0);
  c = mix(c, uHazeW * 1.05 + uHot * 0.2, smoothstep(0.55, 1.0, vE) * (0.2 + 0.4 * flow) * uReady);
  c += uHot * 0.35 * pow(smoothstep(0.82, 1.0, vE), 2.0) * (1.0 + uNight);
  gl_FragColor = vec4(c, 1.0);
}
`;

/** the hot glow just outside the edge of the window */
export const HALO_FRAGMENT = /* glsl */ `
uniform vec3 uHot;
uniform float uNight;
uniform float uA;
varying float vE;
void main() {
  float soft = pow(clamp(1.0 - vE, 0.0, 1.0), 3.0);
  gl_FragColor = vec4(uHot * soft * uA * (0.6 + uNight * 0.5), 1.0);
}
`;

/**
 * the swarm of the tornado (the sketch: the walls of the funnel dense and deep with small cubes, petals and flakes, lit from behind by the round of sky): small cubes of their own on the
 * funnel's arms in several layers in and out, in the space of the camera of the set the funnel stands over. wS: how far out in the wall, its height, its arm, its kind (colour, petal, size)
 */
export const SWARM_VERTEX = /* glsl */ `
${FUNNEL}
attribute vec4 wS;
uniform mat4 uProjS;
uniform mat4 uCamS;
uniform vec3 uAxisS;
uniform float uGS;
uniform float uLiftS;
uniform float uWideS;
uniform float uAS;
varying vec3 vNS;
varying vec3 vLS;
varying float vKS;
varying float vDS;
varying vec2 vUvS;
varying float vMote;
varying float vMark;
varying float vStreak;
uniform float uMoteA;
uniform float uMark;
mat3 turnS(vec3 k, float a) {
  float c = cos(a), s = sin(a), t = 1.0 - c;
  return mat3(t*k.x*k.x + c, t*k.x*k.y + s*k.z, t*k.x*k.z - s*k.y, t*k.x*k.y - s*k.z, t*k.y*k.y + c, t*k.y*k.z + s*k.x, t*k.x*k.z + s*k.y, t*k.y*k.z - s*k.x, t*k.z*k.z + c);
}
void main() {
  float kind = wS.w;
  float petal = step(0.84, fract(kind * 7.13));
  // one in five a mote or a petal flake: tiny and bright, in the air all through the passage; the wind carries them a little faster than the cubes
  float mote = step(fract(kind * 53.1), 0.2);
  vMote = mote;
  spinMul = mix(1.0, 1.55, mote);
  // layers: from well inside the arm to well outside it (the sketch's walls are deep, not one line of cubes)
  // a near layer of bigger cubes on the inside of the wall (one in six), so the wall has depth: big and sharp near, small and hazy far
  float nearL = step(fract(kind * 31.7), 0.1);
  // (none well inside the arm: the round of sky in the middle stays wide open)
  // (a narrow spread out and in, so the arms keep their shape seen from under the funnel: a wide spread smeared them into one cloud)
  // three ribbons at three depths, each narrow, the near one turning faster and the far one slower (the funnel has volume, not one sheet)
  float depthL = floor(fract(kind * 23.9) * 3.0);
  float k = mix(0.94 + 0.12 * fract(kind * 11.3 + wS.x * 2.1), 0.8 + 0.06 * fract(kind * 13.1), nearL);
  k *= nearL > 0.5 ? 1.0 : depthL < 0.5 ? 0.86 : depthL < 1.5 ? 1.0 : 1.22;
  spinMul *= nearL > 0.5 || depthL < 0.5 ? 1.3 : depthL < 1.5 ? 1.0 : 0.78;
  // (each its own gusts, a little, so the wall lives and does not turn as one piece)
  vec3 c = funnel(uAxisS, wS.x, wS.y, wS.z, uGS * (0.92 + 0.2 * fract(kind * 3.7)), uLiftS, uWideS);
  c.xz = uAxisS.xz + (c.xz - uAxisS.xz) * k;
  // a third of them low, round the camera at the foot of the funnel: the whirl goes all round the view, not only over it
  c.y -= 3.6 * step(fract(kind * 41.3), 0.45) * (1.0 - wS.y);
  float up = max(c.y - uAxisS.y, 0.0);
  float size = (0.07 + 0.1 * fract(kind * 5.1)) * (0.8 + 0.05 * up) * (1.0 + nearL * 0.7) * mix(uAS, max(uAS, uMoteA) * 0.35, mote);
  // a petal is a long thin flake (not a white square of snow)
  vec3 dims = mote > 0.5 ? vec3(1.7, 0.22, 0.75) : petal > 0.5 ? vec3(1.5, 0.2, 1.1) : vec3(1.0);
  vec3 ax = normalize(vec3(sin(kind * 91.0), cos(wS.y * 57.0), sin(wS.x * 33.0)) + 0.001);
  // each tumbles about its own axis at its own speed, the petals fastest
  mat3 T = turnS(ax, uGS * (4.0 + 6.0 * fract(kind * 17.0)) * (1.0 + mote) + kind * 20.0);
  // a few streaks of wind laid along the turn of the spiral (the wind is seen, not only the cubes it carries): short, thin and few, bent round the funnel, the colour of the
  // warm haze so they are soft air, not scratches; only while the funnel stands
  // (none near the eye: a near one crossed the whole frame like a scratch)
  float streak = (1.0 - mote) * step(fract(kind * 71.9), 0.012) * step(0.05, uAS) * step(7.0, length((uCamS * vec4(c, 1.0)).xyz));
  vStreak = streak;
  if (streak > 0.5) {
    vec3 rad = c - uAxisS;
    float rr = max(length(rad.xz), 0.5);
    float th0 = atan(rad.z, rad.x);
    float len = 0.9 + 0.7 * fract(kind * 9.1);
    // along the arc: the cube's length laid round the axis, rising a little, drawn in toward the middle at its leading end
    float th1 = th0 + position.x * len / rr;
    float r1 = rr * (1.0 - 0.12 * (position.x + 0.5));
    vec3 q = vec3(cos(th1) * r1, rad.y + position.x * len * 0.25, sin(th1) * r1);
    q += (vec3(0.0, position.y, 0.0) + vec3(cos(th1), 0.0, sin(th1)) * position.z) * 0.018 * uAS;
    c = uAxisS + q;
    T = mat3(1.0);
  }
  vec4 mid = uCamS * vec4(c, 1.0);
  // none at the eye: one there would be a blot over the view
  size *= smoothstep(0.5, 1.6, length(mid.xyz));
  // the check of the turn (?mark=1): a few cubes big and red, to follow along their arc from frame to frame
  vMark = uMark > 0.5 && gl_InstanceID < 6 ? 1.0 : 0.0;
  size = mix(size, 0.45 * uAS, vMark);
  vec3 p = mid.xyz + mat3(uCamS) * (T * (position * dims * size * (1.0 - streak)));
  vNS = mat3(uCamS) * (T * normal);
  vLS = position;
  vUvS = uv;
  vKS = kind;
  vDS = -p.z;
  gl_Position = uProjS * vec4(p, 1.0);
}
`;

export const SWARM_FRAGMENT = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uLayers;
uniform float uLayerN;
varying vec2 vUvS;
varying float vMote;
varying float vMark;
varying float vStreak;
uniform vec3 uGoldS;
uniform vec3 uRoseS;
uniform vec3 uLilacS;
uniform vec3 uCreamS;
uniform vec3 uLeafS;
uniform vec3 uHazeS;
uniform vec3 uHotS;
uniform float uHazeAS;
uniform float uNight;
varying vec3 vNS;
varying vec3 vLS;
varying float vKS;
varying float vDS;
void main() {
  float pick = fract(vKS * 23.7);
  // the colours of a village in bloom, as in the sketch: cherry rose most, leaf green, warm gold of wood, a little cream and lilac
  vec3 c = pick < 0.34 ? uRoseS : pick < 0.56 ? uLeafS : pick < 0.76 ? uGoldS : pick < 0.9 ? uCreamS : uLilacS;
  // full colour: a little more saturated than the palette (the sketch's cubes are rich, not pastel)
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, 0.95), 0.0);
  // the grain of a real block of the place: the light and dark of one of its textures (boards, leaves, bricks), in the swarm's colour
  vec4 tx = texture(uLayers, vec3(vUvS, floor(fract(vKS * 61.7) * uLayerN)));
  float tl = dot(tx.rgb, vec3(0.2126, 0.7152, 0.0722));
  c *= 0.62 + 0.7 * tl;
  vec3 n = normalize(vNS);
  // lit by the sun behind and above (the round of sky the camera looks up into): each face its own light, so every cube shows its faces; a warm rim where a face turns from the eye
  // (the light comes from the round of sky over the eye's shoulder, so the faces the eye sees are lit; a face turned away keeps the warm rim)
  float sun = max(dot(n, normalize(vec3(0.35, 0.6, 0.7))), 0.0);
  float rim = pow(1.0 - abs(n.z), 3.0);
  vec3 a = abs(vLS) * 2.0;
  float edge = max(max(min(a.x, a.y), min(a.y, a.z)), min(a.x, a.z));
  float bevel = 1.0 - smoothstep(0.72, 1.0, edge) * 0.45;
  // (the gold edges of the sketch: the light behind the wall catches the rims)
  vec3 o = c * (0.55 + 0.55 * sun) * bevel + uHotS * rim * 0.65;
  // the far wall goes into the warm haze, so the funnel has depth
  o = mix(o, uHazeS, smoothstep(5.0, 20.0, vDS) * 0.4 * uHazeAS);
  // a mote is a speck of light: cream and petal pink, glowing (its bloom gives the sketch's sparkle)
  o = mix(o, mix(uCreamS, uRoseS, step(0.25, fract(vKS * 7.7))) * (0.9 + 0.35 * sun) + uHotS * rim * 0.4, vMote);
  o *= 1.0 + uNight * 0.2;
  // a streak of wind: warm light air, brightest in its middle and thinning to its ends
  o = mix(o, mix(uCreamS, uHazeS, 0.6) + uHotS * 0.1, vStreak);
  o = mix(o, vec3(1.0, 0.0, 0.0), vMark);
  gl_FragColor = vec4(o, 1.0);
}
`;

/** the column of warm light on the axis of the tornado, the light behind the hero and the bright round of sky at its top: soft glows facing the eye, cS their height, size, strength and seed */
export const COLUMN_VERTEX = /* glsl */ `
attribute vec4 cS;
uniform mat4 uProjC;
uniform mat4 uCamC;
uniform vec3 uAxisC;
uniform float uT;
uniform float uHeroY;
varying vec2 vQ;
varying float vK;
void main() {
  vQ = position.xy;
  float h = cS.x < 0.0 ? uHeroY + 1.1 : cS.x;
  float th = cS.w * 6.2832 + uT * 3.0;
  vec3 c = uAxisC + vec3(cos(th) * 0.2 * step(0.0, cS.x) * step(cS.x, 15.0), h, sin(th) * 0.2 * step(0.0, cS.x) * step(cS.x, 15.0));
  vec4 v = uCamC * vec4(c, 1.0);
  v.xy += position.xy * cS.y;
  // a glow at the eye is not a blot
  vK = cS.z * smoothstep(0.6, 2.5, -v.z);
  gl_Position = uProjC * v;
}
`;

export const COLUMN_FRAGMENT = /* glsl */ `
uniform vec3 uWarmC;
uniform float uA;
varying vec2 vQ;
varying float vK;
void main() {
  float r = length(vQ) * 2.0;
  float a = exp(-r * r * 3.5) * (1.0 - smoothstep(0.8, 1.0, r));
  gl_FragColor = vec4(uWarmC * a * vK * uA, 1.0);
}
`;

/**
 * the hero of the passage (hero.ts): its boxes from the point under its feet, placed by uHeroM into the space of the eye. lit softly from the front, with a warm rim; as a silhouette
 * (uSil, in the column of light of the tornado) its colours go dark and the rim of the light behind it is bright. the colours are the screen's, and so is what is written
 */
export const HERO_VERTEX = /* glsl */ `
attribute vec3 hA;
attribute vec3 hS;
attribute vec3 hC;
uniform mat4 uHeroM;
uniform mat4 uProjH;
varying vec3 vN;
varying vec3 vV;
varying vec3 vC;
void main() {
  vec4 v = uHeroM * vec4(hA + position * hS, 1.0);
  vN = normalize(mat3(uHeroM) * normal);
  vV = v.xyz;
  vC = hC;
  gl_Position = uProjH * v;
}
`;

export const HERO_FRAGMENT = /* glsl */ `
uniform vec3 uWarmH;
uniform float uSil;
uniform float uNight;
varying vec3 vN;
varying vec3 vV;
varying vec3 vC;
void main() {
  vec3 n = normalize(vN);
  vec3 e = normalize(-vV);
  float lit = 0.62 + 0.38 * max(dot(n, normalize(vec3(0.3, 0.7, 0.6))), 0.0);
  vec3 c = vC * lit * (1.0 - uNight * 0.35);
  float rim = pow(1.0 - max(dot(n, e), 0.0), 2.0);
  c = mix(c, vC * 0.22, uSil) + uWarmH * rim * (0.25 + 0.9 * uSil);
  gl_FragColor = vec4(c, 1.0);
}
`;

/** the bloom of what glows (the ring, its edge, the column): drawn small, blurred both ways, laid over the screen */
export const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D uSrc;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uSrc, vUv).rgb * 0.227;
  c += (texture2D(uSrc, vUv + uStep * 1.385).rgb + texture2D(uSrc, vUv - uStep * 1.385).rgb) * 0.316;
  c += (texture2D(uSrc, vUv + uStep * 3.231).rgb + texture2D(uSrc, vUv - uStep * 3.231).rgb) * 0.07;
  gl_FragColor = vec4(c, 1.0);
}
`;

export const BLOOM_FRAGMENT = /* glsl */ `
uniform sampler2D uSrc;
uniform float uA;
uniform float uKnee;
varying vec2 vUv;
void main() {
  // only what is brighter than the knee glows (0: all of the mask)
  vec3 c = texture2D(uSrc, vUv).rgb;
  gl_FragColor = vec4(max(c - uKnee, 0.0) / max(1.0 - uKnee, 0.001) * uA, 1.0);
}
`;
