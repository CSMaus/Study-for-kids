import * as THREE from "three";
import { warmed, type Fires } from "@/look/firelight";
import { clearOfHaze } from "@/look/haze";
import { LAVA_GLSL, NOISE_GLSL, SHOWN_GLSL } from "@/look/lava";
import type { Tick } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import { raw } from "../../kit/library";
import * as P from "../site/palette";
import { MINE, MOUNTAIN_FRONT, SHAFT, hash, mountainHigh, roofAt } from "./mountain";

/**
 * the mine of the dragons: a shaft in the face of the rock one can walk into, and from it, by the key of action, into the cave behind it (burrow/cave), with a frame of timber, rails with a cart, and the stone that glows: in the cart, in a
 * heap by the rails, as veins in the rock round the mouth, and deep in the shaft. all is told in numbers here (`pieces`, `bodies`), and drawn as boxes, one call for each stuff.
 */

type V3 = readonly [number, number, number];
type Stuff = "wood" | "woodDark" | "iron" | "wheel" | "dark" | "ember";
/** a box by its middle (from the middle of the mouth: x to the east, y over the floor, z out of the rock), its size, its turns */
export type MinePiece = { stuff: Stuff; at: V3; size: V3; turn?: V3; body?: string };
const deep = SHAFT.front - SHAFT.back;
const FRAME = { off: 1.95, out: 0.4 } as const;
/** where the timbers in the shaft stand, how far out the rails go, where the cart stands on them */
const PROPS = [-2.4, -4.8] as const;
const RAILS = 5.7;
const CART = 4.4;
const HEAP = { x: 2.7, z: 4.6 } as const;
/** a vein runs aslant through the rock as a string of small stones: where it begins (from the middle of the mouth, over the floor), how it climbs, how many stones */
const VEINS = [
  { x: 4.6, y: 1.2, lean: -0.7, many: 6 },
  { x: 3.2, y: 4.6, lean: 0.5, many: 5 },
  { x: -3.1, y: 1.1, lean: -0.9, many: 6 },
  { x: -4.2, y: 4.4, lean: -0.4, many: 4 },
  { x: 0.9, y: 5.9, lean: -0.25, many: 6 },
] as const;
const VEIN = { step: 0.42, over: 0.4, size: [0.09, 0.08], thick: 0.14 } as const;

const pieces: MinePiece[] = [];
const box = (stuff: Stuff, at: V3, size: V3, more: { turn?: V3; body?: string } = {}): void => void pieces.push({ stuff, at, size, ...more });
/* the timbers: the frame of the mouth, and one more in the shaft */
for (const side of [-1, 1]) {
  box("wood", [side * FRAME.off, 2.05, FRAME.out], [0.6, 4.1, 0.7], { body: "post" });
  box("wood", [side * FRAME.off, 3.75, FRAME.out + 0.75], [0.4, 0.4, 1.5], { turn: [0.6, 0, 0] });
  for (const z of PROPS) box("woodDark", [side * 1.8, 1.83, z], [0.38, 3.66, 0.4], { body: "prop" });
}
box("wood", [0, 4.45, FRAME.out], [5.2, 0.7, 0.8], { body: "lintel" });
for (const z of PROPS) box("woodDark", [0, 3.82, z], [3.98, 0.3, 0.4], { body: "beam" });
/* the rails out of the shaft, and what they lie on */
for (const side of [-1, 1]) box("iron", [side * 0.6, 0.12, (RAILS + 0.1 - deep) / 2], [0.12, 0.1, RAILS - 0.1 + deep]);
for (let z = RAILS - 0.5; z > 0.7 - deep; z -= 0.95) box("wood", [0, 0.04, z], [1.8, 0.08, 0.3]);
/* the stone that glows in the sides of the shaft, between its timbers */
for (let n = 0; n < 10; n++) box("ember", [(n % 2 ? 1 : -1) * 1.98, 0.6 + hash(n, 85) * 2.6, -0.6 - (n / 10) * (deep - 1.4)], [0.12, 0.2 + 0.16 * hash(n, 86), 0.3 + 0.2 * hash(n, 87)], { turn: [1 / 2, 0, 0] });
/* the end of the shaft: there the key of action takes the hero on into the cave (burrow/cave). before it hangs the picture of the way on (DEPTH) */
box("dark", [0, 2, 0.04 - deep], [3.98, 3.98, 0.06]);
/* the cart with its load */
box("iron", [0, 0.85, CART], [1.5, 0.8, 2], { body: "cart" });
box("wheel", [0, 1.2, CART], [1.2, 0.14, 1.7]);
for (const x of [-0.66, 0.66]) for (const z of [-0.6, 0.6]) box("wheel", [x, 0.42, CART + z], [0.14, 0.5, 0.5], { turn: [Math.PI / 4, 0, 0] });
for (let n = 0; n < 7; n++) box("ember", [(hash(n, 61) - 1 / 2) * 0.9, 1.4 + hash(n, 62) * 0.22, CART + (hash(n, 63) - 1 / 2) * 1.3], [0.4, 0.36, 0.42], { turn: [hash(n, 71), hash(n, 72) * 3, hash(n, 73)] });
/* the heap by the rails */
for (let n = 0; n < 8; n++) box("ember", [HEAP.x + (hash(n, 64) - 1 / 2) * 1, 0.2 + hash(n, 65) * 0.35, HEAP.z + (hash(n, 66) - 1 / 2) * 1], [0.44, 0.4, 0.46], { turn: [hash(n, 74), hash(n, 75) * 3, hash(n, 76)] });
/* the veins: a stone is set in the side of the rock only where the rock stands at the plane of the mouth */
for (const v of VEINS)
  for (let k = 0; k < v.many; k++) {
    const [x, y] = [v.x + k * VEIN.step * Math.sign(v.lean) * -1, v.y + k * VEIN.step * Math.abs(v.lean)];
    const [u, z] = [MINE.u - x, SHAFT.front - 1 / 2];
    const roof = roofAt(u, z);
    if (roof ? MINE.high + y - VEIN.over < roof.from : mountainHigh(u, z) < MINE.high + y + VEIN.over || mountainHigh(u, z + 1) > MINE.high + y - VEIN.over) continue;
    const size = VEIN.size[0] + hash(k, v.many, 69) * VEIN.size[1];
    box("ember", [x, y, 0], [size * 2 * (1 + 0.6 * hash(k, 70)), size * 2, VEIN.thick], { turn: [0, 0, 1 / 2] });
  }

export const minePieces = (): readonly MinePiece[] => pieces;
const placed = (p: MinePiece): V3 => [MOUNTAIN_FRONT - MINE.u + p.at[0], MINE.high + p.at[1], SHAFT.front + p.at[2]];

/** what of the mine stops the hero: its timbers, its end, the cart, the heap */
export function mineBodies(): { name: string; min: V3; max: V3 }[] {
  const around = (name: string, at: V3, size: V3): { name: string; min: V3; max: V3 } => ({ name, min: [at[0] - size[0] / 2, at[1] - size[1] / 2, at[2] - size[2] / 2], max: [at[0] + size[0] / 2, at[1] + size[1] / 2, at[2] + size[2] / 2] });
  const x = MOUNTAIN_FRONT - MINE.u;
  return [
    ...pieces.flatMap((p) => (p.body ? [around(`mine.${p.body}`, placed(p), p.size)] : [])),
    around("mine.dark", [x, MINE.high + 2, SHAFT.back + 0.26], [3.98, 4, 0.5]),
    around("mine.heap", [x + HEAP.x, MINE.high + 0.35, SHAFT.front + HEAP.z], [1.2, 0.7, 1.2]),
  ];
}
/** where one stands who comes to the mine by the atlas (beside the rails, so the cart does not hide the mouth) and who comes out of the cave (before the mouth), and the height of that ground */
export const MINE_STANDS = { come: { x: MOUNTAIN_FRONT - MINE.u - 1.8, z: SHAFT.front + 8 }, out: { x: MOUNTAIN_FRONT - MINE.u - 1.3, z: SHAFT.front + 1.6 }, floor: MINE.high } as const;
/** whether the one who stands there is in the mouth of the shaft, where the key of action takes one into the cave */
export const inMineMouth = (x: number, z: number, floor: number): boolean => Math.abs(x - (MOUNTAIN_FRONT - MINE.u)) < SHAFT.half && z > SHAFT.back && z < SHAFT.front + 0.9 && Math.abs(floor - MINE.high) < 1;
/** the light in the mouth of the shaft, for its stones and its lanterns: its place in the world and how far it reaches (the end of the shaft, and the yard) */
export const MINE_LIGHT = { at: [MOUNTAIN_FRONT - MINE.u, GROUND_TOP + MINE.high + 1.8, SHAFT.front + 0.6], reach: 9 } as const;
/** the lanterns on both sides of the mouth */
export const MINE_LANTERNS = [-1, 1].map((side) => ({ u: MINE.u + side * 3, z: SHAFT.front + 1.9 }));

/** (by day the glow is faint, so the sides of a stone are told apart by the sun; no two stones are of one tone) */
const GLOW = { day: 0.22, night: 0.7, flicker: 0.12, tone: 0.4 } as const;
/** the shaft goes on behind its end: the sides, the floor and the roof of the next blocks are counted on one flat picture from the way one looks, with the lava of the cave in them */
const DEPTH = { half: 1.99, high: 3.98, long: 14, before: 0.12 } as const;
const DEPTH_VERTEX = /* glsl */ `
varying vec3 vIn;
varying vec3 vEye;
void main() {
  vIn = position;
  vEye = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const DEPTH_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform vec3 uRock;
uniform vec3 uRim;
uniform vec3 uBody;
uniform vec3 uHeart;
uniform vec3 uAir;
varying vec3 vIn;
varying vec3 vEye;
${NOISE_GLSL}
${LAVA_GLSL}
void main() {
  // where the look meets a side, the floor or the roof of the shaft behind the picture
  vec3 d = normalize(vEye);
  float tx = ((d.x > 0.0 ? 1.0 : -1.0) * ${DEPTH.half.toFixed(2)} - vIn.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
  float ty = ((d.y > 0.0 ? 1.0 : -1.0) * ${(DEPTH.high / 2).toFixed(2)} - vIn.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
  float tz = ${DEPTH.long.toFixed(1)} / max(-d.z, 1e-4);
  float t = min(min(abs(tx), abs(ty)), tz);
  vec3 at = vIn + d * t;
  bool ground = abs(ty) <= abs(tx) && d.y < 0.0;
  float far = clamp(-at.z / ${DEPTH.long.toFixed(1)}, 0.0, 1.0);
  float low = exp(-(at.y + ${(DEPTH.high / 2).toFixed(2)}) * 0.8);
  vec3 c = uRock * (0.55 + 0.5 * noise3(at * 4.0)) * (0.8 + uBody * 1.1 * low);
  c = withLava(c, uRock, at + vec3(40.0, 8.0, 3.0), ground ? 2.4 : 1.4, uTime);
  vec3 shown = mix(c, uAir + uBody * 0.3, smoothstep(0.15, 1.0, far) * 0.85);
${SHOWN_GLSL}
}`;
export type Mine = { object: THREE.Group; advance(tick: Tick): void; dispose(): void };

export function createMine(fires: Fires): Mine {
  const object = new THREE.Group();
  object.name = "dragons.mine";
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const plain = clearOfHaze(warmed(new THREE.MeshLambertMaterial(), fires));
  const ember = clearOfHaze(new THREE.MeshLambertMaterial({ emissive: P.DRAGON_MINE.light, emissiveIntensity: GLOW.day, flatShading: true }));
  const dummy = new THREE.Object3D();
  const hue = new THREE.Color();
  const meshes = ([["ember", ember], ["plain", plain]] as const).map(([kind, stuff]) => {
    const list = pieces.filter((p) => (p.stuff === "ember") === (kind === "ember"));
    const mesh = new THREE.InstancedMesh(cube, stuff, list.length);
    mesh.name = `dragons.mine.${kind}`;
    list.forEach((p, n) => {
      const [x, y, z] = placed(p);
      dummy.position.set(x, GROUND_TOP + y, z);
      dummy.rotation.set(...(p.turn ?? ([0, 0, 0] as const)));
      dummy.scale.set(...p.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, hue.set(P.DRAGON_MINE[p.stuff]).multiplyScalar(kind === "plain" ? 1 : 1 - GLOW.tone * hash(n, 88)));
    });
    mesh.computeBoundingSphere();
    object.add(mesh);
    return mesh;
  });
  const time = { value: 0 };
  const depthShape = new THREE.PlaneGeometry(DEPTH.half * 2, DEPTH.high);
  const depthStuff = new THREE.ShaderMaterial({
    vertexShader: DEPTH_VERTEX,
    fragmentShader: DEPTH_FRAGMENT,
    uniforms: { uTime: time, uRock: { value: raw(P.DRAGON_MINE.rock) }, uRim: { value: raw(P.DRAGON_MINE.rim) }, uBody: { value: raw(P.DRAGON_MINE.body) }, uHeart: { value: raw(P.DRAGON_MINE.heart) }, uAir: { value: raw(P.DRAGON_MINE.air) } },
  });
  const depth = new THREE.Mesh(depthShape, depthStuff);
  depth.name = "dragons.mine.depth";
  depth.position.set(MOUNTAIN_FRONT - MINE.u, GROUND_TOP + MINE.high + 2, SHAFT.back + DEPTH.before);
  object.add(depth);
  return {
    object,
    advance(tick) {
      const now = tick.still ? 0 : tick.time;
      time.value = now;
      ember.emissiveIntensity = (GLOW.day + (GLOW.night - GLOW.day) * tick.night) * (1 + GLOW.flicker * Math.sin(now * 1.7));
    },
    dispose() {
      object.removeFromParent();
      for (const o of [...meshes, cube, plain, ember, depthShape, depthStuff]) o.dispose();
    },
  };
}
