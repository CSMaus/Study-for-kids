import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lookMode } from "@/look/mode";
import type { Guest } from "@/world/guest";
import * as P from "@/world/palette";
import type { Food } from "@/world/pets";
import { makeRng } from "@/world/rng";
import { GROUND_TOP } from "@/world/vocabulary";
import type { PartId } from "../outer/castle/data";
import { BASKET, FOOD_PILES, pilesOf, type FoodPile } from "./food";

/**
 * the baskets of food of the world (food.ts), drawn: a round wicker basket heaped with carrots, or with small fish. all that stand are one mesh of one material, one call to the screen.
 * in the look of blocks a basket is four walls of boards and the food is boxes; in the new look both are round.
 */

/** the basket: its foot and its mouth (half across), how thick its rim is, how many sides it has, and the darker bands woven round it (at which share of the height) */
const WICKER = { foot: 0.3, mouth: 0.4, rim: 0.045, sides: 14, bands: [0.28, 0.64], heap: 0.36 } as const;
/** the heap: rings of things from the outside in (how many, how far out, how high over the foot, how steep they stand) */
const HEAP: readonly { n: number; out: number; up: number; lean: number }[] = [
  { n: 7, out: 0.23, up: 0.4, lean: 0.55 },
  { n: 4, out: 0.1, up: 0.5, lean: 0.85 },
];
const CARROT = { long: 0.36, thick: 0.07, leaf: 0.13 } as const;
export const FISH = { long: 0.34, high: 0.075, flat: 0.045, tail: 0.1 } as const;
/** how much a thing is turned aside of its place, so no heap is even */
const LOOSE = 0.35;

type Bit = { shape: THREE.BufferGeometry; colour: number | null; at?: readonly [number, number, number]; turn?: readonly [number, number, number]; size?: readonly [number, number, number] };

const place = new THREE.Matrix4();
const point = new THREE.Vector3();
const scale = new THREE.Vector3();
const spin = new THREE.Quaternion();
const angles = new THREE.Euler();
const tint = new THREE.Color();

/** a shape at its place in one colour, ready to be joined with the others; the shape itself is let go */
function laid({ shape, colour, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1] }: Bit): THREE.BufferGeometry {
  const out = shape.index ? shape.toNonIndexed() : shape.clone();
  shape.dispose();
  out.deleteAttribute("uv");
  out.applyMatrix4(place.compose(point.set(...at), spin.setFromEuler(angles.set(...turn, "YXZ")), scale.set(...size)));
  // (what was painted already keeps its colours)
  if (colour === null) return out;
  const n = out.attributes.position.count;
  const colours = new Float32Array(n * 3);
  tint.setHex(colour);
  for (let i = 0; i < n; i++) tint.toArray(colours, i * 3);
  out.setAttribute("color", new THREE.BufferAttribute(colours, 3));
  return out;
}

const join = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const made = mergeGeometries(list);
  for (const g of list) g.dispose();
  return made;
};

/** one carrot, or one fish, lying along +y with its tail end (the leaves, the tail) up, its middle at 0 */
export function foodShape(food: Food, round: boolean): THREE.BufferGeometry {
  if (food === "carrot") {
    const { long, thick, leaf } = CARROT;
    return join([
      laid({ shape: round ? new THREE.ConeGeometry(thick, long, 7) : new THREE.BoxGeometry(thick * 1.6, long, thick * 1.6), colour: P.PET_CARROT, turn: [Math.PI, 0, 0] }),
      ...[-1, 0, 1].map((k) => laid({ shape: round ? new THREE.ConeGeometry(0.03, leaf, 5) : new THREE.BoxGeometry(0.04, leaf, 0.04), colour: k === 0 ? P.PET_CARROT_LEAF_DARK : P.PET_CARROT_LEAF, at: [k * 0.03, long / 2 + leaf / 2 - 0.02, 0], turn: [0, 0, -k * 0.4] })),
    ]);
  }
  const { long, high, flat, tail } = FISH;
  const body = (): THREE.BufferGeometry => (round ? new THREE.SphereGeometry(1, 8, 5) : new THREE.BoxGeometry(1.7, 1.7, 1.7));
  return join([
    laid({ shape: body(), colour: P.PET_FISH, size: [flat, long / 2, high] }),
    // the lighter side is a little fish inside the fish that stands out of it below, so the two never lie in one plane
    laid({ shape: body(), colour: P.PET_FISH_SIDE, at: [0, -0.01, high * 0.3], size: [flat * 1.12, (long / 2) * 0.82, high * 0.78] }),
    ...[-1, 1].map((k) => laid({ shape: round ? new THREE.ConeGeometry(0.035, tail, 4) : new THREE.BoxGeometry(0.03, tail, 0.05), colour: P.PET_FISH_FIN, at: [0, long / 2 + 0.03, k * 0.035], turn: [k * 0.6 + (round ? Math.PI : 0), 0, 0], size: [0.6, 1, 1] })),
    ...[-1, 1].map((k) => laid({ shape: new THREE.BoxGeometry(0.014, 0.024, 0.024), colour: P.INK, at: [k * flat * 0.86, -long * 0.32, 0] })),
  ]);
}

/** a basket with its heap, its foot at 0 */
export function heapOf(food: Food, seed: number, round: boolean): THREE.BufferGeometry {
  const rng = makeRng(seed);
  const bits: THREE.BufferGeometry[] = [];
  const { foot, mouth, rim, sides, bands, heap } = WICKER;
  const high = BASKET.high;
  if (round) {
    bits.push(laid({ shape: new THREE.CylinderGeometry(mouth, foot, high, sides, 1, true), colour: P.PET_BASKET, at: [0, high / 2, 0] }));
    for (const b of bands) bits.push(laid({ shape: new THREE.TorusGeometry(foot + (mouth - foot) * b, rim * 0.55, 5, sides), colour: P.PET_BASKET_DARK, at: [0, high * b, 0], turn: [Math.PI / 2, 0, 0] }));
    bits.push(laid({ shape: new THREE.TorusGeometry(mouth, rim, 6, sides), colour: P.PET_BASKET, at: [0, high, 0], turn: [Math.PI / 2, 0, 0] }));
    // what is under the heap is dark, so the ground is not seen between the things
    bits.push(laid({ shape: new THREE.CircleGeometry(mouth - rim / 2, sides), colour: P.PET_BASKET_DARK, at: [0, heap, 0], turn: [-Math.PI / 2, 0, 0] }));
  } else {
    bits.push(laid({ shape: new THREE.BoxGeometry(foot * 2.3, heap, foot * 2.3), colour: P.PET_BASKET_DARK, at: [0, heap / 2, 0] }));
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      // two of the walls are shorter, so no two of them share a corner
      const wide = k % 2 === 0 ? mouth * 2 : mouth * 2 - rim * 2;
      bits.push(laid({ shape: new THREE.BoxGeometry(wide, high, rim), colour: P.PET_BASKET, at: [Math.sin(a) * (mouth - rim / 2), high / 2, Math.cos(a) * (mouth - rim / 2)], turn: [0, a, 0] }));
    }
  }
  for (const ring of HEAP)
    for (let k = 0; k < ring.n; k++) {
      const a = ((k + rng() * LOOSE) / ring.n) * Math.PI * 2;
      // each leans outwards over the rim, its leaves (its tail) up and out
      bits.push(laid({ shape: foodShape(food, round), colour: null, at: [Math.sin(a) * ring.out, ring.up + rng() * 0.04, Math.cos(a) * ring.out], turn: [ring.lean + rng() * LOOSE, a, 0] }));
    }
  return join(bits);
}

export type FoodGuest = Guest & { /** the parts of the castle that stand now */ built(parts: readonly PartId[]): void };

export function createFood(built: readonly PartId[]): FoodGuest {
  const round = lookMode() === "new";
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: round ? THREE.DoubleSide : THREE.FrontSide });
  const object = new THREE.Group();
  object.name = "food";
  let mesh: THREE.Mesh | null = null;
  let shown = "";
  let fresh = false;
  const draw = (piles: readonly FoodPile[]): void => {
    const now = piles.map((p) => p.id).join();
    if (now === shown) return;
    shown = now;
    mesh?.removeFromParent();
    mesh?.geometry.dispose();
    const heaps = piles.map((p) => {
      const g = heapOf(p.food, FOOD_PILES.indexOf(p) + 1, round);
      return g.applyMatrix4(place.compose(point.set(p.x, GROUND_TOP + p.floor, p.z), spin.setFromEuler(angles.set(0, p.yaw, 0)), scale.set(1, 1, 1)));
    });
    mesh = heaps.length > 0 ? new THREE.Mesh(join(heaps), material) : null;
    if (mesh) {
      mesh.name = "food-baskets";
      object.add(mesh);
    }
    fresh = true;
  };
  draw(pilesOf(built));
  return {
    id: "food",
    object,
    footprints: [],
    built: (parts) => draw(pilesOf(parts)),
    // (they stand: the picture is drawn again only when a basket came or went)
    advance() {
      const was = fresh;
      fresh = false;
      return was;
    },
    dispose() {
      mesh?.geometry.dispose();
      material.dispose();
    },
  };
}
