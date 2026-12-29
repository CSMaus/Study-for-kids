import * as THREE from "three";
import type { Guest } from "./guest";
import * as P from "./palette";
import { CARROT_PIECES, LIKES, answers, apart, carrotLeft, feed, heartsAt, nearestPet, offered, poseOf, settle, spawnPets, stepPet, stroke, type Food, type Free, type HeroAt, type Pet, type PetCoat, type PetKind, type PetPose, type PetSound, type PetSpot } from "./pets";
import { makeRng } from "./rng";
import { GROUND_TOP } from "./vocabulary";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { isEye } from "../look/again";
import { lookMode } from "../look/mode";
import { heartShape, heartTurn } from "../look/heart";
import { plainer } from "../look/forms";
import { hasModel, model, type Model } from "../look/models";

/** the soft edge of a part of an animal in the new look (of a box one long), and how many steps round it */
const SOFT_EDGE = 0.3;
const SOFT_STEPS = 3;

/**
 * the cats and rabbits that are stroked (pets.ts), drawn: every one of them is boxes of one mesh drawn in one call (each box an instance with its own colour, placed anew each frame by
 * the joints of its animal: the head, the tail, the four legs of a cat, the ears and hind feet of a rabbit), and the hearts that rise over a stroked one are a second mesh, one call.
 * a guest of the world (guest.ts): whoever leads the hero tells it where the hero is and strokes the animal the hero reaches.
 */

type Joint = "body" | "head" | "tail" | "leg0" | "leg1" | "leg2" | "leg3" | "earL" | "earR" | "footL" | "footR" | "nose" | "open" | "shut";
/** a box of an animal: the joint it turns with, its size, its middle from the joint, its colour, and a tilt of its own about x */
type Part = { joint: Joint; size: readonly [number, number, number]; at: readonly [number, number, number]; colour: number; tilt?: number };

const part = (joint: Joint, w: number, h: number, d: number, x: number, y: number, z: number, colour: number, tilt?: number): Part => ({ joint, size: [w, h, d], at: [x, y, z], colour, ...(tilt === undefined ? {} : { tilt }) });

/** where the joints of a cat and of a rabbit are, from the ground under the middle of the animal */
const CAT_HEAD: readonly [number, number, number] = [0, 0.72, 0.52];
const CAT_TAIL: readonly [number, number, number] = [0, 0.6, -0.45];
const CAT_LEGS: readonly (readonly [number, number, number])[] = [
  [-0.13, 0.28, 0.3],
  [0.13, 0.28, 0.3],
  [-0.13, 0.28, -0.3],
  [0.13, 0.28, -0.3],
];
const CAT_TAIL_TILT = 0.9;
const BUNNY_HEAD: readonly [number, number, number] = [0, 0.62, 0.38];
const BUNNY_EARS: readonly (readonly [number, number, number])[] = [
  [-0.12, 0.17, -0.02],
  [0.12, 0.17, -0.02],
];
const BUNNY_FEET: readonly (readonly [number, number, number])[] = [
  [-0.2, 0.06, -0.2],
  [0.2, 0.06, -0.2],
];

type CatLook = { fur: number; chest: number; paw: number; tip: number; eye: number };
const CAT_LOOKS: Record<string, CatLook> = {
  ginger: { fur: P.REWARD_FUR_GINGER, chest: P.WHITE, paw: P.WHITE, tip: P.WHITE, eye: P.INK },
  grey: { fur: P.PET_GREY, chest: P.PET_GREY, paw: P.WHITE, tip: P.PET_GREY, eye: P.INK },
  black: { fur: P.REWARD_FUR_BLACK, chest: P.REWARD_FUR_BLACK, paw: P.REWARD_FUR_BLACK, tip: P.WHITE, eye: P.REWARD_EYE_BRIGHT },
  patched: { fur: P.WHITE, chest: P.WHITE, paw: P.PINK, tip: P.REWARD_FUR_GINGER, eye: P.INK },
  tabby: { fur: P.PET_TABBY, chest: P.PET_CREAM, paw: P.PET_CREAM, tip: P.PET_STRIPE, eye: P.INK },
};

/** the boxes of a cat (the cat of the world, creatures.ts, in a coat): a patch stands a little out of the fur it lies on, so no face of it lies in a plane of the body */
function catParts(coat: PetCoat): Part[] {
  const c = CAT_LOOKS[coat] ?? CAT_LOOKS.grey;
  const out: Part[] = [part("body", 0.4, 0.38, 0.9, 0, 0.46, 0, c.fur), part("body", 0.3, 0.2, 0.1, 0, 0.42, 0.47, c.chest), part("head", 0.46, 0.4, 0.4, 0, 0, 0, c.fur)];
  for (const x of [-0.15, 0.15]) out.push(part("head", 0.14, 0.16, 0.1, x, 0.26, 0, c.fur), part("head", 0.08, 0.1, 0.02, x, 0.25, 0.055, P.PINK));
  out.push(part("head", 0.08, 0.06, 0.04, 0, -0.04, 0.22, P.PINK_DEEP));
  for (const x of [-0.11, 0.11]) out.push(part("open", 0.07, 0.09, 0.03, x, 0.06, 0.205, c.eye), part("shut", 0.11, 0.03, 0.03, x, 0.04, 0.205, c.eye));
  CAT_LEGS.forEach((_, i) => out.push(part(`leg${i}` as Joint, 0.12, 0.28, 0.12, 0, -0.14, 0, c.fur), part(`leg${i}` as Joint, 0.13, 0.06, 0.13, 0, -0.25, 0, c.paw)));
  out.push(part("tail", 0.1, 0.1, 0.5, 0, 0.16, -0.16, c.fur, CAT_TAIL_TILT), part("tail", 0.12, 0.14, 0.12, 0, 0.38, -0.33, c.tip));
  if (coat === "tabby") {
    for (const z of [-0.28, -0.04, 0.2]) out.push(part("body", 0.42, 0.05, 0.09, 0, 0.635, z, P.PET_STRIPE));
    out.push(part("head", 0.1, 0.04, 0.42, 0, 0.19, 0, P.PET_STRIPE));
  }
  // a black cat has a pale rim along its back and on the tips of its ears, so it is read on a dark ground and by night
  if (coat === "black") {
    out.push(part("body", 0.44, 0.07, 0.94, 0, 0.63, 0, P.PET_RIM));
    for (const x of [-0.15, 0.15]) out.push(part("head", 0.16, 0.08, 0.12, x, 0.315, 0, P.PET_RIM));
  }
  if (coat === "patched") out.push(part("body", 0.3, 0.2, 0.34, 0.07, 0.57, -0.2, P.REWARD_FUR_GINGER), part("head", 0.26, 0.22, 0.42, -0.12, 0.11, -0.005, P.REWARD_FUR_GINGER));
  return out;
}

const BUNNY_FUR: Record<string, number> = { white: P.WHITE, grey: P.PET_GREY, sandy: P.PET_SANDY, spotted: P.WHITE };

/** the boxes of a rabbit (the rabbit of the world, shapes.ts `BUNNY`, in a coat, with hind feet to thump with) */
function bunnyParts(coat: PetCoat): Part[] {
  const fur = BUNNY_FUR[coat] ?? P.WHITE;
  const spot = coat === "spotted";
  const out: Part[] = [part("body", 0.5, 0.45, 0.7, 0, 0.3, 0, fur), part("body", 0.18, 0.18, 0.14, 0, 0.4, -0.4, coat === "white" ? P.PINK : P.WHITE), part("head", 0.42, 0.4, 0.4, 0, 0, 0, fur)];
  out.push(part("earL", 0.11, 0.42, 0.08, 0, 0.21, 0, spot ? P.PET_PATCH : fur), part("earL", 0.05, 0.3, 0.02, 0, 0.21, 0.05, P.PINK));
  out.push(part("earR", 0.11, 0.42, 0.08, 0, 0.21, 0, fur), part("earR", 0.05, 0.3, 0.02, 0, 0.21, 0.05, P.PINK));
  out.push(part("nose", 0.08, 0.06, 0.04, 0, -0.02, 0.22, P.PINK_DEEP));
  for (const x of [-0.11, 0.11]) out.push(part("open", 0.06, 0.07, 0.03, x, 0.08, 0.205, P.INK), part("shut", 0.1, 0.03, 0.03, x, 0.06, 0.205, P.INK));
  out.push(part("footL", 0.14, 0.1, 0.3, 0, 0, 0.04, fur), part("footR", 0.14, 0.1, 0.3, 0, 0, 0.04, fur));
  if (spot) out.push(part("body", 0.3, 0.2, 0.3, 0.12, 0.44, -0.1, P.PET_PATCH), part("head", 0.2, 0.2, 0.42, -0.13, 0.11, -0.005, P.PET_PATCH));
  return out;
}

const partsOf = (kind: PetKind, coat: PetCoat): Part[] => (kind === "cat" ? catParts(coat) : bunnyParts(coat));

/** the heart of small boxes: where each stands, in boxes from the middle of its foot */
const HEART_CELLS: readonly (readonly [number, number])[] = [
  [-1, 3],
  [1, 3],
  [-2, 2],
  [-1, 2],
  [0, 2],
  [1, 2],
  [2, 2],
  [-1, 1],
  [0, 1],
  [1, 1],
  [0, 0],
];
/** the boxes of the two flat hearts crossed: the one across, and the one along without the boxes of the middle (they are in the first) */
export const HEART_BOTH: readonly (readonly [number, number, number])[] = [...HEART_CELLS.map(([x, y]) => [x, y, 0] as const), ...HEART_CELLS.filter(([x]) => x !== 0).map(([x, y]) => [0, y, x] as const)];
export const HEART_BOX = 0.15;
/** a heart as it is drawn in the look that is on: the shape of one instance, where its instances stand, how large each is, and how the heart is turned as it rises */
export type HeartDrawing = { shape: THREE.BufferGeometry; cells: readonly (readonly [number, number, number])[]; size: number; turn: (rise: number) => number };
export const heartDrawing = (): HeartDrawing =>
  lookMode() === "new" ? { shape: heartShape(), cells: [[0, 0, 0]], size: 1, turn: heartTurn } : { shape: new THREE.BoxGeometry(1, 1, 1), cells: HEART_BOTH, size: HEART_BOX, turn: () => 0 };
/** the heart glows a little of its own, so it is seen by night */
export const HEART_GLOW = 0.35;
const HERE: readonly [number, number, number] = [0, 0, 0];
/** how many hearts may be in the air at once (those of the animal stroked now, and of one stroked a moment before) */
const HEARTS_MOST = 6;
/** how high over the ground the hearts begin: over the head of the animal */
const HEART_FROM: Record<PetKind, number> = { cat: 1.05, bunny: 1.3 };

/** how the pose moves the joints: the arch of the back, the dip of the head with it, the tail that goes up, the ears that go back, the pivot a cat rolls about and a rabbit stands up about */
const ARCH_LIFT = 0.1;
const ARCH_TALL = 0.3;
const ARCH_SHORT = 0.14;
const ARCH_HEAD = 0.3;
const ARCH_LEGS = 0.05;
const TAIL_UP = 0.62;
const EARS_BACK = -1.15;
const ROLL_PIVOT = 0.4;
const TALL_PIVOT: readonly [number, number, number] = [0, 0.08, -0.3];
const NONE = 0;

/**
 * the carrot at the mouth of a rabbit that eats, in the measures of its head: it sticks out before the mouth, under the nose, its thin end in the mouth and its leaves to the hero. its
 * thirds from the thin end to the thick one (how thick each is), how long a third is, where the first begins before the face and how far under the middle of the head, and the two
 * leaves after the last third (their size, and how far each is aside and up)
 */
export const MOUTH_CARROT = { thick: [0.09, 0.12, 0.14], long: 0.17, from: 0.205, under: -0.13, leaf: [0.07, 0.07, 0.13], leaves: [[-0.035, 0.02], [0.035, -0.02]] } as const;
const CARROT_BOXES = CARROT_PIECES + MOUTH_CARROT.leaves.length;
/** the fish at the mouth of a cat, by the same rule: its head in the mouth, its tail (in the place of the leaves) to the hero; `flat`: how thin it is from side to side beside its height */
export const MOUTH_FISH = { thick: [0.13, 0.16, 0.09], long: 0.15, from: 0.205, under: -0.13, leaf: [0.03, 0.1, 0.12], leaves: [[0, 0.045], [0, -0.045]] } as const;
const MEALS = { carrot: { at: MOUTH_CARROT, flat: 1 }, fish: { at: MOUTH_FISH, flat: 0.55 } } as const;
/** the colours of the boxes: the thirds from the end at the mouth, then the leaves or the tail */
const MEAL_COLOURS: Record<Food, readonly number[]> = {
  carrot: [P.PET_CARROT_TIP, P.PET_CARROT, P.PET_CARROT, P.PET_CARROT_LEAF, P.PET_CARROT_LEAF_DARK],
  fish: [P.PET_FISH, P.PET_FISH_SIDE, P.PET_FISH, P.PET_FISH_FIN, P.PET_FISH_FIN],
};

export type PetsGuest = Guest & {
  /** where the hero is now, or null when it is not in the world */
  lead(hero: HeroAt | null): void;
  /** the animal the key of action would stroke now */
  near(): Pet | null;
  /** the animal is stroked: its kind when there is such an animal */
  stroke(id: number): PetKind | null;
  /** food is held out to the animal: what it does with it (pets.ts, `offered`), or null when there is no such animal */
  offer(id: number, food: Food): "eat" | "refuse" | "stroke" | null;
  /** what the animals did that is heard since this was last asked */
  heard(): PetSound[];
  /** the ground has changed: animals that had no home look for one again */
  settle(): void;
  pets(): readonly Pet[];
};

/**
 * the lighter forms of a part of an animal (look/forms.ts): from how far the eye they are taken, in blocks, and the cell of their grid, in blocks (never more than about four points of the
 * screen). an animal farther than `none` is a few points of the screen and is not drawn. the batch keeps `room` times the space of the whole shapes for them
 */
const PET_FORMS = { from: [4, 9, 20], cell: [0.02, 0.045, 0.1], none: 90, room: 2.2, hold: 0.9, step: 1, /** the form that throws the shadow */ shade: 2 } as const;
/** a joint of the new look: which joint of the animal it turns with, its number in the batch, and the forms of its shape there (the whole one, then the lighter ones as they are made) */
type SoftJoint = { name: Joint; id: number; forms: readonly number[] };
type SoftPets = {
  mesh: THREE.BatchedMesh;
  /** where the eye was when the animals were drawn last */
  eye: THREE.Vector3;
  /** makes the lighter forms of one part; called once a frame, so no frame waits for all of them */
  lighten(): void;
  /** the joints of every animal, in the order of the animals */
  joints: readonly (readonly SoftJoint[])[];
  /** where every animal is and how it is turned (x, z, heading): the shadow of the sun reads from it who walks (view.ts `shade`) */
  movers: Float32Array;
  dispose(): void;
};
/** a part of the file that stands at several joints of one animal */
const SHARED: Readonly<Record<string, readonly Joint[]>> = { leg: ["leg0", "leg1", "leg2", "leg3"], foot: ["footL", "footR"] };

/** all the animals of the new look as one batch, one call to the screen: given when the files of all their coats are here */
function softPets(pets: readonly Pet[], then: (made: SoftPets) => void): void {
  const nameOf = (p: Pet): string => `pet-${p.kind}-${p.coat}`;
  const names = [...new Set(pets.map(nameOf))];
  if (names.length === 0 || !names.every(hasModel)) return;
  const models = new Map<string, Model>();
  for (const name of names)
    model(name, (file) => {
      models.set(name, file);
      if (models.size < names.length) return;
      const [points, corners] = [...models.values()].flatMap((f) => f.parts).reduce(([a, b], { geometry: g }) => [a + g.attributes.position.count, b + (g.index?.count ?? 0)], [0, 0]);
      const count = pets.reduce((n, p) => n + (models.get(nameOf(p))?.parts ?? []).reduce((k, q) => k + (SHARED[q.material.name]?.length ?? 1), 0), 0);
      const material = new THREE.MeshLambertMaterial({ color: P.WHITE, vertexColors: true });
      const mesh = new THREE.BatchedMesh(count, Math.ceil(points * PET_FORMS.room), Math.ceil(corners * PET_FORMS.room), material);
      mesh.name = "pets-soft";
      // (the batch sorts out what is in the picture in this very call, so it is made after ours)
      const eye = new THREE.Vector3();
      const sortOut = mesh.onBeforeRender;
      mesh.onBeforeRender = function (this: THREE.BatchedMesh, ...told) {
        // (the count of the shadow calls it too, with the eye of the sun and with no scene)
        if (told[1]) {
          if (isEye(told[2])) eye.setFromMatrixPosition(told[2].matrixWorld);
          sortOut.apply(this, told);
          return;
        }
        // (the shadow is thrown by a lighter form: what is drawn is listed in this call, so the form of the picture is back right after it)
        const worn = joints.flatMap((list) => list.map(({ id, forms }) => [id, mesh.getGeometryIdAt(id), forms[Math.min(PET_FORMS.shade, forms.length - 1)]] as const));
        for (const [id, , shade] of worn) mesh.setGeometryIdAt(id, shade);
        sortOut.apply(this, told);
        for (const [id, picture] of worn) mesh.setGeometryIdAt(id, picture);
      };
      // (nothing of them is seen through: they need no order, and each joint out of the picture is left out by itself)
      mesh.sortObjects = false;
      const shapes = new Map<string, readonly (readonly [string, number[]])[]>();
      const waiting: { whole: THREE.BufferGeometry; forms: number[] }[] = [];
      for (const [key, { parts }] of models)
        shapes.set(
          key,
          parts.map((q) => {
            const forms = [mesh.addGeometry(q.geometry)];
            waiting.push({ whole: q.geometry, forms });
            return [q.material.name, forms] as const;
          }),
        );
      const joints = pets.map((p) => (shapes.get(nameOf(p)) ?? []).flatMap(([part, forms]) => (SHARED[part] ?? [part as Joint]).map((name) => ({ name, id: mesh.addInstance(forms[0]), forms }))));
      const movers = new Float32Array(pets.length * 3);
      mesh.userData.movers = movers;
      then({
        mesh,
        eye,
        joints,
        movers,
        lighten() {
          const next = waiting.shift();
          if (!next) return;
          let last = next.whole;
          for (const cell of PET_FORMS.cell) {
            // (a part that has no lighter form of its own at this distance keeps the one before it)
            const made = plainer(last, cell);
            next.forms.push(made ? mesh.addGeometry(made) : next.forms[next.forms.length - 1]);
            last = made ?? last;
          }
        },
        dispose() {
          mesh.removeFromParent();
          mesh.dispose();
          material.dispose();
        },
      });
    });
}

export function createPets(seed: number, spots: readonly PetSpot[], free: Free): PetsGuest {
  const rng = makeRng(seed);
  let pets = spawnPets(spots, rng, free);
  let hero: HeroAt | null = null;
  let sounds: PetSound[] = [];
  let stillWas: boolean | null = null;

  const parts = pets.map((p) => partsOf(p.kind, p.coat));
  const first: number[] = [];
  // (the boxes of the carrot are the first of the mesh, so with the animals of the new look, which have a batch of their own, no more than those is drawn)
  let total: number = CARROT_BOXES;
  for (const list of parts) {
    first.push(total);
    total += list.length;
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ color: P.WHITE });
  // (before the boxes of the animals, in the same mesh and the same call: the boxes of the carrot at the mouth of the rabbit that eats. one carrot is carried at a time, so one rabbit eats)
  // in the new look (src/look) a part of an animal is a box with soft round edges: the same parts, the same colours, the same moves
  const body = lookMode() === "new" ? new RoundedBoxGeometry(1, 1, 1, SOFT_STEPS, SOFT_EDGE) : box;
  const bodies = new THREE.InstancedMesh(body, material, total);
  bodies.name = "pets";
  const tint = new THREE.Color();
  parts.forEach((list, k) => list.forEach((q, i) => bodies.setColorAt(first[k] + i, tint.setHex(q.colour))));
  /** the food the boxes at the mouth are painted as now */
  let painted: Food | null = null;
  const paint = (food: Food): void => {
    if (painted === food) return;
    painted = food;
    MEAL_COLOURS[food].forEach((colour, i) => bodies.setColorAt(i, tint.setHex(colour)));
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
  };
  paint("carrot");
  const carrot = { setMatrixAt: (i: number, to: THREE.Matrix4): void => void bodies.setMatrixAt(i, to) };
  const heartMaterial = new THREE.MeshLambertMaterial({ color: P.PET_HEART, emissive: P.PET_HEART, emissiveIntensity: HEART_GLOW });
  const heart = heartDrawing();
  const hearts = new THREE.InstancedMesh(heart.shape, heartMaterial, HEARTS_MOST * heart.cells.length);
  hearts.name = "pet-hearts";
  hearts.count = 0;
  const object = new THREE.Group();
  object.add(bodies, hearts);

  // in the new look the animals are the ones of the sample (src/assets/look/pet-<kind>-<coat>.glb), taken apart by the same joints; till their files are here they are the boxes above
  let soft: SoftPets | null = null;
  let gone0 = false;
  /** the form each animal is drawn in now */
  const formOf: number[] = [];
  const eyeWas = new THREE.Vector3();
  if (lookMode() === "new")
    softPets(pets, (made) => {
      if (gone0) return made.dispose();
      soft = made;
      object.add(made.mesh);
      stillWas = null;
    });

  const root = new THREE.Matrix4();
  const joint =new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const gone = new THREE.Matrix4().makeScale(NONE, NONE, NONE);
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler();

  /** T(at) · R(x, y, z in the order YXZ) · S(scale) into `into` */
  const compose = (into: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.Matrix4 => into.compose(at.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz, "YXZ")), size.set(sx, sy, sz));

  /** the matrix of a joint of an animal in a pose, from the ground under its middle */
  const jointOf = (kind: PetKind, name: Joint, pose: PetPose): THREE.Matrix4 => {
    const arch = pose.arch;
    if (kind === "cat") {
      if (name === "body") return compose(joint, 0, ARCH_LIFT * arch, 0, 0, 0, 0, 1, 1 + ARCH_TALL * arch, 1 - ARCH_SHORT * arch);
      if (name === "head" || name === "open" || name === "shut") return compose(joint, CAT_HEAD[0], CAT_HEAD[1], CAT_HEAD[2] - (ARCH_SHORT / 2) * arch, pose.nod + ARCH_HEAD * arch, 0, 0);
      if (name === "tail") return compose(joint, CAT_TAIL[0], CAT_TAIL[1] + ARCH_LIFT * arch, CAT_TAIL[2] + (ARCH_SHORT / 2) * arch, TAIL_UP * pose.tail, 0, pose.sway * (1 - pose.tail / 2));
      const i = Number(name.slice(-1));
      const leg = CAT_LEGS[i] ?? CAT_LEGS[0];
      // the legs swing in diagonal pairs; arched, they come together under the back
      const diagonal = i === 0 || i === 3 ? 1 : -1;
      return compose(joint, leg[0], leg[1], leg[2] - Math.sign(leg[2]) * ARCH_LEGS * arch, pose.swing * diagonal, 0, 0);
    }
    // (the whole head of a rabbit reaches forward by `nod`: a bite of the carrot)
    if (name === "head" || name === "open" || name === "shut") return compose(joint, BUNNY_HEAD[0], BUNNY_HEAD[1], BUNNY_HEAD[2] + pose.nod);
    if (name === "nose") return compose(joint, BUNNY_HEAD[0], BUNNY_HEAD[1] + pose.nose, BUNNY_HEAD[2] + pose.nod);
    if (name === "earL" || name === "earR") {
      const ear = BUNNY_EARS[name === "earL" ? 0 : 1];
      return compose(joint, BUNNY_HEAD[0] + ear[0], BUNNY_HEAD[1] + ear[1], BUNNY_HEAD[2] + ear[2] + pose.nod, EARS_BACK * pose.ears, 0, 0);
    }
    if (name === "footL" || name === "footR") {
      const foot = BUNNY_FEET[name === "footL" ? 0 : 1];
      return compose(joint, foot[0], foot[1] + (name === "footR" ? pose.thump : 0), foot[2]);
    }
    return joint.identity();
  };

  /** the food at the mouth of an animal whose root is in `root`: the thirds that are left, those at the mouth bitten off first, and the leaves (the tail) after them */
  const placeMeal = (kind: PetKind, food: Food, pose: PetPose, left: number): void => {
    paint(food);
    const { at: c, flat } = MEALS[food];
    const head = jointOf(kind, "head", pose);
    const eaten = CARROT_PIECES - left;
    for (let i = 0; i < CARROT_PIECES; i++) {
      if (i < eaten) carrot.setMatrixAt(i, gone);
      else carrot.setMatrixAt(i, m.copy(root).multiply(head).multiply(compose(local, 0, c.under, c.from + (i - eaten + 1 / 2) * c.long, 0, 0, 0, c.thick[i] * flat, c.thick[i], c.long)));
    }
    c.leaves.forEach(([x, y], k) => carrot.setMatrixAt(CARROT_PIECES + k, m.copy(root).multiply(head).multiply(compose(local, x, c.under + y, c.from + left * c.long + c.leaf[2] / 2, 0, 0, 0, c.leaf[0], c.leaf[1], c.leaf[2]))));
  };

  const place = (time: number, still: boolean): void => {
    let heartN = 0;
    let eats = false;
    pets.forEach((p, k) => {
      const list = parts[k];
      if (!p.placed) {
        if (!soft) list.forEach((_, i) => bodies.setMatrixAt(first[k] + i, gone));
        for (const { id } of soft?.joints[k] ?? []) soft?.mesh.setVisibleAt(id, false);
        return;
      }
      const pose = poseOf(p, time, still);
      const y = p.floor + GROUND_TOP + pose.lift;
      // the root: where it stands and how it is turned; a rabbit leans about its hind feet, a cat rolls about the middle of its body; a squash keeps its feet on the ground
      compose(root, p.x, y, p.z, 0, p.heading, 0, 1 / Math.sqrt(pose.squash), pose.squash, 1 / Math.sqrt(pose.squash));
      if (pose.pitch !== 0) {
        const pivot = p.kind === "bunny" && pose.pitch < 0 ? TALL_PIVOT : HERE;
        root.multiply(compose(tmp, pivot[0], pivot[1], pivot[2], pose.pitch, 0, 0)).multiply(compose(tmp, -pivot[0], -pivot[1], -pivot[2]));
      }
      if (pose.roll !== 0) root.multiply(compose(tmp, 0, ROLL_PIVOT, 0, 0, 0, pose.roll * Math.PI)).multiply(compose(tmp, 0, -ROLL_PIVOT, 0));
      const drawn = soft;
      if (drawn) {
        const away = Math.hypot(p.x - drawn.eye.x, y - drawn.eye.y, p.z - drawn.eye.z);
        // (a form is left only when the animal is well past its bound, so it does not change to and fro)
        let form = formOf[k] ?? 0;
        while (form < PET_FORMS.from.length && away > PET_FORMS.from[form]) form++;
        while (form > 0 && away < PET_FORMS.from[form - 1] * PET_FORMS.hold) form--;
        formOf[k] = form;
        for (const { name, id, forms } of drawn.joints[k]) {
          const seen = !((name === "open" && pose.eyesShut) || (name === "shut" && !pose.eyesShut));
          drawn.mesh.setVisibleAt(id, seen && away < PET_FORMS.none);
          // (one too far to be drawn has its place all the same: the ball round all of them is found by it)
          if (!seen) continue;
          const shape = forms[Math.min(form, forms.length - 1)];
          if (drawn.mesh.getGeometryIdAt(id) !== shape) drawn.mesh.setGeometryIdAt(id, shape);
          drawn.mesh.setMatrixAt(id, m.copy(root).multiply(jointOf(p.kind, name, pose)));
        }
        drawn.movers[k * 3] = p.x;
        drawn.movers[k * 3 + 1] = p.z;
        drawn.movers[k * 3 + 2] = p.heading;
      } else list.forEach((q, i) => {
        if ((q.joint === "open" && pose.eyesShut) || (q.joint === "shut" && !pose.eyesShut)) {
          bodies.setMatrixAt(first[k] + i, gone);
          return;
        }
        m.copy(root).multiply(jointOf(p.kind, q.joint, pose)).multiply(compose(local, q.at[0], q.at[1], q.at[2], q.tilt ?? 0, 0, 0, q.size[0], q.size[1], q.size[2]));
        bodies.setMatrixAt(first[k] + i, m);
      });
      const left = eats ? 0 : carrotLeft(p);
      if (left > 0) {
        eats = true;
        placeMeal(p.kind, p.meal ?? LIKES[p.kind], pose, left);
      }
      for (const h of heartsAt(p, still)) {
        if (heartN >= HEARTS_MOST) break;
        // the heart faces the way the animal does, which is to the hero
        compose(root, p.x + Math.cos(p.heading) * h.aside, p.floor + GROUND_TOP + HEART_FROM[p.kind] + h.rise, p.z - Math.sin(p.heading) * h.aside, 0, p.heading + heart.turn(h.rise), h.lean, h.size, h.size, h.size);
        // a heart is two flat hearts crossed, so it is a heart from the side as well (the near look is from the side); the boxes of the middle are the same in both and are put once
        const s = heart.size;
        heart.cells.forEach(([cx, cy, cz], n) => {
          m.copy(root).multiply(compose(local, cx * s, cy * s, cz * s, 0, 0, 0, s, s, s));
          hearts.setMatrixAt(heartN * heart.cells.length + n, m);
        });
        heartN++;
      }
    });
    hearts.count = heartN * heart.cells.length;
    // (no rabbit eats: the boxes of the carrot are nowhere)
    if (!eats) for (let i = 0; i < CARROT_BOXES; i++) carrot.setMatrixAt(i, gone);
    // (a box of no size is still counted by the video card: with the animals of the new look only the carrot is asked for, and only while it is eaten)
    if (soft) {
      bodies.count = CARROT_BOXES;
      bodies.visible = eats;
    }
    bodies.instanceMatrix.needsUpdate = true;
    hearts.instanceMatrix.needsUpdate = true;
    // the animals walk: the ball round all of them, which says whether they are in the picture, is found again
    bodies.computeBoundingSphere();
    soft?.mesh.computeBoundingSphere();
    hearts.computeBoundingSphere();
  };
  place(0, true);

  return {
    id: "pets",
    object,
    footprints: [],
    advance(tick) {
      soft?.lighten();
      const stroked = pets.some(answers);
      // with less motion nothing walks: the picture is made again only while a heart rises, and once when it comes to stand
      // (and when the eye has come nearer or gone away: the forms go by it)
      const moved = soft !== null && soft.eye.distanceTo(eyeWas) > PET_FORMS.step;
      if (tick.still && !stroked && !moved && stillWas === true) return false;
      if (soft) eyeWas.copy(soft.eye);
      stillWas = tick.still;
      pets = pets.map((p) => {
        const next = stepPet(p, tick.dt, hero, rng, free, tick.still);
        if (next.heard.length > 0) sounds.push(...next.heard);
        return next.pet;
      });
      if (!tick.still) pets = apart(pets, hero, tick.dt, free);
      place(tick.time, tick.still);
      return true;
    },
    lead(next) {
      hero = next;
    },
    near() {
      return hero ? nearestPet(pets, hero) : null;
    },
    stroke(id) {
      const p = pets.find((x) => x.id === id && x.placed);
      if (!p) return null;
      pets = pets.map((x) => (x === p ? stroke(x) : x));
      sounds.push(p.kind);
      stillWas = null;
      return p.kind;
    },
    offer(id, food) {
      const p = pets.find((x) => x.id === id && x.placed);
      if (!p) return null;
      const what = offered(p, food);
      pets = pets.map((x) => (x === p ? feed(x, food) : x));
      // one that likes it is heard as when it is stroked, one that does not sniffs
      sounds.push(what === "refuse" ? "sniff" : p.kind);
      stillWas = null;
      return what;
    },
    heard() {
      const out = sounds;
      sounds = [];
      return out;
    },
    settle() {
      pets = pets.map((p, k) => settle(p, spots[k], rng, free));
      stillWas = null;
    },
    pets: () => pets,
    dispose() {
      gone0 = true;
      soft?.dispose();
      box.dispose();
      heart.shape.dispose();
      material.dispose();
      heartMaterial.dispose();
      bodies.dispose();
      hearts.dispose();
    },
  };
}
