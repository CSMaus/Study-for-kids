import * as THREE from "three";
import { LAVA_GLSL, NOISE_GLSL } from "@/look/lava";
import { raw } from "../../kit/library";
import type { Live } from "../../types";
import { CAVE, ENDS, FRAMES, POST, middleAt, wallAt } from "./data";
import { createGate, layFrame, layLeaves } from "./gate";
import * as P from "./palette";

/**
 * the cave as it is drawn: the rock of the tunnel in large cut faces, its floor, the flat stones of the path, the timbers and the fallen rock are one shape of one stuff. the lava is in the
 * stuff: thin veins through the rock, counted by the shader from the place of a point, densest on the floor on both sides of the path; they breathe slowly and light the rock round them.
 * over them sparks rise. the way out is an opening in the rock with the sky and the mountains behind it.
 */

const hash = (a: number, b = 0, c = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

type V3 = readonly [number, number, number];
/** `vein`: how much of the lava a face may have (0: none, 1: the rock, 2 and more: the hot ground beside the path) */
type Paint = { lit: number; dark: number; vein: number };
const ROCK: Paint = { ...P.ROCK, vein: 1 };
const PATH: Paint = { ...P.PATH, vein: 0 };
const WOOD: Paint = { ...P.WOOD, vein: 0 };
const END: Paint = { ...P.ROCK, vein: 2.2 };

class Shape {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly colour: number[] = [];
  readonly vein: number[] = [];
  /** one flat face; `veins` gives each corner a share of its own */
  tri(a: V3, b: V3, c: V3, paint: Paint, tone: number, veins?: readonly [number, number, number]): void {
    const [ab, ac] = [new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])];
    const n = ab.cross(ac).normalize();
    const own = raw(paint.dark).lerp(raw(paint.lit), tone);
    [a, b, c].forEach((p, k) => {
      this.position.push(...p);
      this.normal.push(n.x, n.y, n.z);
      this.colour.push(own.r, own.g, own.b);
      this.vein.push(veins ? veins[k] : paint.vein);
    });
  }
  /** a box with cut edges: its middle, its size, its turns */
  block(at: V3, size: V3, turn: V3, paint: Paint, tone: number, cut = 0.06): void {
    const place = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
    const half = size.map((s) => s / 2);
    const points: THREE.Vector3[] = [];
    // each corner is three points, each drawn in along two of the sides
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) for (const own of [0, 1, 2]) points.push(new THREE.Vector3(...([x, y, z].map((s, k) => s * (half[k] - (k === own ? 0 : cut))) as [number, number, number])));
    const on = (corner: number, own: number): THREE.Vector3 => points[corner * 3 + own];
    const middle = new THREE.Vector3();
    const lay = (ps: readonly THREE.Vector3[], bright: number): void => {
      // (the order of the corners is turned so that the face looks out)
      const n = ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0]));
      middle.set(0, 0, 0);
      for (const p of ps) middle.add(p);
      const list = n.dot(middle) < 0 ? [...ps].reverse() : ps;
      const world = list.map((p) => p.clone().applyMatrix4(place).toArray() as [number, number, number]);
      for (let k = 1; k + 1 < world.length; k++) this.tri(world[0], world[k], world[k + 1], paint, Math.min(1, tone + bright));
    };
    const corner = (s: readonly number[]): number => (s[0] > 0 ? 4 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 1 : 0);
    for (const own of [0, 1, 2]) {
      const [a, b] = [0, 1, 2].filter((k) => k !== own);
      for (const s of [-1, 1]) {
        const at4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
          const c = [0, 0, 0];
          [c[own], c[a], c[b]] = [s, i, j];
          return on(corner(c), own);
        });
        lay(at4, 0);
      }
      // the four cut edges that run along this side
      for (const i of [-1, 1])
        for (const j of [-1, 1]) {
          const ends = [-1, 1].map((s) => {
            const c = [0, 0, 0];
            [c[own], c[a], c[b]] = [s, i, j];
            return corner(c);
          });
          lay([on(ends[0], a), on(ends[1], a), on(ends[1], b), on(ends[0], b)], 0.25);
        }
    }
    for (let c = 0; c < 8; c++) lay([on(c, 0), on(c, 1), on(c, 2)], 0.25);
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colour, 3));
    g.setAttribute("vein", new THREE.Float32BufferAttribute(this.vein, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** the ring of the tunnel: its faces round, how long one is along the way, how far the rock goes back from where the hero is stopped */
const RING = { faces: 13, long: 0.75, back: 0.5, high: 3.55 } as const;
/** the floor: its strips across, from the middle out (shares of the way to the wall), and how hot each line of it is */
const FLOOR = [
  { at: -1.35, vein: 1.4 },
  { at: -0.86, vein: 2.6 },
  { at: -0.52, vein: 2 },
  { at: 0, vein: 0.6 },
  { at: 0.52, vein: 2 },
  { at: 0.86, vein: 2.6 },
  { at: 1.35, vein: 1.4 },
] as const;
const STONE = { long: 0.86, gap: 0.08, wide: 1.25, over: 0.05, thick: 0.2 } as const;

function caveShape(): THREE.BufferGeometry {
  const shape = new Shape();
  const rows = Math.round((ENDS.south - ENDS.north) / RING.long);
  const alongAt = (i: number): number => ENDS.north + ((ENDS.south - ENDS.north) * i) / rows;
  const wall = (i: number, k: number): V3 => {
    const z = alongAt(i);
    const a = (Math.PI * k) / RING.faces;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // (the rock only goes back from the line the hero is stopped at, so nobody walks into it)
    const back = k === 0 || k === RING.faces ? 0.12 : hash(i, k, 1) * RING.back;
    const x = Math.sign(c) * Math.abs(c) ** 0.55 * (wallAt(z) + back);
    return [middleAt(z).x + x, k === 0 || k === RING.faces ? -0.1 : (RING.high + back) * s ** 0.62, z + (i === 0 || i === rows ? 0 : (hash(i, k, 2) - 0.5) * 0.3)];
  };
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < RING.faces; k++) {
      const [a, b, c, d] = [wall(i, k), wall(i + 1, k), wall(i + 1, k + 1), wall(i, k + 1)];
      const tone = hash(i, k, 3);
      if (hash(i, k, 4) < 0.5) {
        shape.tri(a, b, c, ROCK, tone);
        shape.tri(a, c, d, ROCK, hash(i, k, 5));
      } else {
        shape.tri(a, b, d, ROCK, tone);
        shape.tri(b, c, d, ROCK, hash(i, k, 5));
      }
    }
    const [z0, z1] = [alongAt(i), alongAt(i + 1)];
    const ground = (z: number, k: number, row: number): V3 => {
      const inner = Math.abs(FLOOR[k].at) < 1;
      return [middleAt(z).x + FLOOR[k].at * wallAt(z), inner ? -0.03 * hash(row, k, 6) : 0.05 + 0.1 * hash(row, k, 6), z];
    };
    for (let k = 0; k + 1 < FLOOR.length; k++) {
      const [a, b, c, d] = [ground(z0, k, i), ground(z0, k + 1, i), ground(z1, k + 1, i + 1), ground(z1, k, i + 1)];
      const [v0, v1] = [FLOOR[k].vein, FLOOR[k + 1].vein];
      shape.tri(a, c, b, ROCK, hash(i, k, 7) * 0.6, [v0, v1, v1]);
      shape.tri(a, d, c, ROCK, hash(i, k, 8) * 0.6, [v0, v0, v1]);
    }
  }
  // the path: flat stones, one or two across
  for (let z = ENDS.south - 0.6, n = 0; z > ENDS.north + 2; z -= STONE.long + STONE.gap, n++) {
    const { x, slope } = middleAt(z);
    const turn = Math.atan(slope);
    const two = hash(n, 11) < 0.55;
    const split = two ? 0.4 + 0.2 * hash(n, 12) : 1;
    let from = -STONE.wide / 2;
    for (const share of two ? [split, 1 - split] : [1]) {
      const wide = STONE.wide * share;
      const off = from + wide / 2;
      from += wide;
      shape.block([x + off * Math.cos(turn), STONE.over - STONE.thick / 2 + 0.02 * hash(n, share, 13), z - off * Math.sin(turn)], [wide - STONE.gap, STONE.thick, STONE.long], [0, turn + (hash(n, share, 14) - 0.5) * 0.08, 0], PATH, hash(n, share, 15) * 0.7, 0.05);
    }
  }
  // the timbers by the way in
  for (const z of FRAMES) {
    const { x, slope } = middleAt(z);
    const [turn, off] = [Math.atan(slope), wallAt(z) - POST.in];
    for (const side of [-1, 1]) shape.block([x + side * off, POST.high / 2, z], [POST.thick, POST.high, POST.thick], [0, turn, side * -0.03], WOOD, 0.25 + 0.3 * hash(z, side, 16));
    shape.block([x, POST.high + 0.16, z], [off * 2 + 0.7, 0.36, 0.42], [0, turn, 0.01], WOOD, 0.5);
  }
  // the blocked end: a wall of hot rock
  const end = middleAt(ENDS.north).x;
  const face = (i: number, j: number): V3 => [end + (i - 3) * 0.95, j * 0.95 - 0.2, ENDS.north + 0.05 + 0.35 * hash(i, j, 17)];
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 5; j++) {
      shape.tri(face(i, j), face(i + 1, j), face(i + 1, j + 1), END, hash(i, j, 18));
      shape.tri(face(i, j), face(i + 1, j + 1), face(i, j + 1), END, hash(i, j, 19));
    }
  // the rune gate stands before it
  layFrame((...a) => shape.block(...a));
  return shape.geometry();
}

const VERTEX = /* glsl */ `
attribute float vein;
varying vec3 vAt;
varying vec3 vFace;
varying vec3 vOwn;
varying float vVein;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  vFace = normal;
  vOwn = color;
  vVein = vein;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uRim;
uniform vec3 uBody;
uniform vec3 uHeart;
uniform vec3 uAir;
uniform vec3 uOutside;
varying vec3 vAt;
varying vec3 vFace;
varying vec3 vOwn;
varying float vVein;
${NOISE_GLSL}
${LAVA_GLSL}
void main() {
  vec3 n = normalize(vFace);
  // the light: a little from above, much of it from the hot ground, the daylight by the way out
  float low = exp(-max(vAt.y, 0.0) * 0.75);
  float day = smoothstep(${(ENDS.south - 11).toFixed(1)}, ${ENDS.south.toFixed(1)}, vAt.z);
  vec3 light = vec3(0.62, 0.5, 0.56) * (0.62 + 0.38 * n.y) + uBody * (0.95 * low * (0.62 - 0.38 * n.y)) + uOutside * (day * day * (0.35 + 0.45 * max(n.z, 0.0)));
  float grain = noise3(vAt * 5.0) * 0.6 + noise3(vAt * 13.0) * 0.4;
  vec3 c = vOwn * light * (0.84 + 0.32 * grain);
  if (vVein > 0.01) c = withLava(c, vOwn, vAt, vVein, uTime);
  float air = 1.0 - exp(-max(length(cameraPosition - vAt) - 6.0, 0.0) * 0.045);
  // (the places under the ground are drawn with the numbers of their colours as they are)
  gl_FragColor = vec4(mix(c, uAir, air * 0.8), 1.0);
}`;

/** the way out: a ragged opening in the rock, and through it the world outside, painted by the way one looks (so it stands far off, as the world does, and moves behind the rock) */
const OUT = { half: 1.7, high: 3 } as const;
const OUT_VERTEX = /* glsl */ `
varying vec3 vAt;
varying vec2 vIn;
void main() {
  vIn = position.xy * vec2(-1.0, 1.0);
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;
const OUT_FRAGMENT = /* glsl */ `
uniform float uNight;
uniform vec3 uRock;
uniform vec3 uZenith;
uniform vec3 uLow;
uniform vec3 uFar;
uniform vec3 uNear;
uniform vec3 uGround;
varying vec3 vAt;
varying vec2 vIn;
${NOISE_GLSL}
float ridge(float turn, float seed) { return noise3(vec3(turn * 3.0, seed, 0.0)) * 0.7 + noise3(vec3(turn * 9.0, seed, 4.0)) * 0.3; }
void main() {
  // how far inside the opening the point is: an arch, its edge broken in facets
  vec2 p = vec2(vIn.x, vAt.y);
  float edge = 0.55 * (noise3(vec3(p * 1.6, 2.0)) - 0.5) + 0.22 * (noise3(vec3(p * 4.5, 7.0)) - 0.5);
  vec2 q = vec2(p.x / ${OUT.half.toFixed(2)}, max(p.y, 0.0) / ${OUT.high.toFixed(2)});
  float deep = (1.0 - pow(pow(abs(q.x), 2.6) + pow(q.y, 2.6), 1.0 / 2.6)) * ${OUT.half.toFixed(2)} + edge;
  // the world outside, by the way one looks
  vec3 d = normalize(vAt - cameraPosition);
  float turn = atan(d.x, d.z);
  float up = d.y;
  vec3 sky = mix(uLow, uZenith, smoothstep(0.0, 0.6, up));
  float star = step(0.99, hash3(floor(vec3(turn * 130.0, up * 130.0, 3.0)))) * uNight * smoothstep(0.1, 0.3, up);
  vec3 c = sky + star * 0.7;
  float soft = fwidth(up) + 0.002;
  c = mix(c, uFar, 1.0 - smoothstep(-soft, soft, up - (0.07 + 0.17 * ridge(turn, 1.0))));
  c = mix(c, uNear, 1.0 - smoothstep(-soft, soft, up - (0.015 + 0.09 * ridge(turn, 5.0))));
  // the yard: flat stones laid on the ground outside, their seams lost far off
  vec2 g = (cameraPosition + d * (cameraPosition.y / max(-d.y, 0.02))).xz * 0.8;
  g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 seam = min(fract(g), 1.0 - fract(g));
  vec2 blur = fwidth(g) + 0.001;
  float line = 1.0 - min(smoothstep(0.02, 0.05 + blur.x, seam.x), smoothstep(0.02, 0.05 + blur.y, seam.y));
  float close = 1.0 - smoothstep(0.1, 0.5, max(blur.x, blur.y));
  vec3 yard = uGround * (0.95 + close * (0.1 * hash3(vec3(floor(g), 1.0)) - 0.2 * line));
  c = mix(c, yard, 1.0 - smoothstep(-soft, soft, up + 0.02));
  // the light swells at the edge of the rock, and the rock itself is lit along it
  c = mix(c, uLow, 0.3 * exp(-max(deep, 0.0) * 6.0));
  vec3 rock = uRock * (0.7 + 0.5 * noise3(vec3(p * 3.0, 11.0))) + uLow * 0.3 * exp(min(deep, 0.0) * 14.0);
  gl_FragColor = vec4(mix(rock, c, smoothstep(-0.012, 0.012, deep)), 1.0);
}`;

/** the sparks over the hot ground: how many, how high and how fast they rise */
const SPARKS = { many: 70, high: 2.6, rate: 0.16, size: 0.045 } as const;
/** the light on the hero: the cave has no lamps of the room's */
const LAMP = 2.6;

export function caveLife(): Live {
  const object = new THREE.Group();
  object.name = "cave";
  const time = { value: 0 };
  const outside = { value: raw(P.OUTSIDE.day) };
  const [day, night] = [raw(P.OUTSIDE.day), raw(P.OUTSIDE.night)];
  const geometry = caveShape();
  const stuff = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    vertexColors: true,
    uniforms: { uTime: time, uRim: { value: raw(P.LAVA.rim) }, uBody: { value: raw(P.LAVA.body) }, uHeart: { value: raw(P.LAVA.heart) }, uAir: { value: raw(P.AIR) }, uOutside: outside },
  });
  const rock = new THREE.Mesh(geometry, stuff);
  rock.name = "cave.rock";
  object.add(rock);

  const leaves = new Shape();
  layLeaves((...a) => leaves.block(...a));
  const gate = createGate(leaves.geometry(), stuff);
  object.add(gate.object);

  const mouthShape =new THREE.PlaneGeometry(6, 5).rotateY(Math.PI);
  const views = (["zenith", "low", "far", "near", "ground"] as const).map((name) => ({ name, day: raw(P.VIEW[name].day), night: raw(P.VIEW[name].night), shown: { value: raw(P.VIEW[name].day) } }));
  const dark = { value: 0 };
  const mouthStuff = new THREE.ShaderMaterial({
    vertexShader: OUT_VERTEX,
    fragmentShader: OUT_FRAGMENT,
    uniforms: { uNight: dark, uRock: { value: raw(P.ROCK.dark) }, uZenith: views[0].shown, uLow: views[1].shown, uFar: views[2].shown, uNear: views[3].shown, uGround: views[4].shown },
  });
  const mouth = new THREE.Mesh(mouthShape, mouthStuff);
  mouth.name = "cave.out";
  mouth.position.set(middleAt(ENDS.south).x, 2, ENDS.south - 0.02);
  object.add(mouth);

  const sparkShape = new THREE.OctahedronGeometry(1);
  const sparkStuff = new THREE.MeshBasicMaterial({ color: raw(P.LAVA.body), toneMapped: false });
  const sparks = new THREE.InstancedMesh(sparkShape, sparkStuff, SPARKS.many);
  sparks.name = "cave.sparks";
  sparks.frustumCulled = false;
  object.add(sparks);
  const dummy = new THREE.Object3D();
  const rise = (now: number): void => {
    for (let n = 0; n < SPARKS.many; n++) {
      const t = (now * SPARKS.rate * (0.7 + 0.6 * hash(n, 31)) + hash(n, 32)) % 1;
      const z = ENDS.north + 1 + hash(n, 33) * (ENDS.south - ENDS.north - 6);
      const side = n % 2 ? 1 : -1;
      dummy.position.set(middleAt(z).x + side * wallAt(z) * (0.62 + 0.3 * hash(n, 34)) + 0.18 * Math.sin(now * 0.9 + n), t * SPARKS.high, z);
      // (it swells out of the ground and goes out by itself, so none comes or goes at once)
      dummy.scale.setScalar(Math.max(0.0001, SPARKS.size * Math.min(1, t * 8) * (1 - t)));
      dummy.updateMatrix();
      sparks.setMatrixAt(n, dummy.matrix);
    }
    sparks.instanceMatrix.needsUpdate = true;
  };
  rise(0);
  object.add(new THREE.HemisphereLight(raw(P.LIGHT.above), raw(P.LIGHT.below), LAMP));

  return {
    object,
    frame(tick) {
      outside.value.copy(day).lerp(night, tick.night);
      dark.value = tick.night;
      for (const v of views) v.shown.value.copy(v.day).lerp(v.night, tick.night);
      const told = gate.frame(tick);
      if (tick.still) return told;
      time.value = tick.time;
      rise(tick.time);
      return true;
    },
    release() {
      gate.release();
      for (const o of [geometry, stuff, mouthShape, mouthStuff, sparkShape, sparkStuff, sparks]) o.dispose();
    },
  };
}

/** (the height of the rock over the path, for the checks: the hero and its jump go under it) */
export const CAVE_ROOF = Math.min(RING.high, CAVE.high);
