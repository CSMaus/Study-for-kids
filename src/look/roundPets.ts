import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { askAgain } from "./again";
import { lookMode } from "./mode";
import { hasModel, model, type Model } from "./models";

/**
 * the round cats and rabbits of the new look for every place that is not the walk's own guest (world/petsView.ts moves those by their joints): the wild ones of the world, the animals of the
 * houses, of the examples of the sandbox, of the kitchen. each is put together out of the same files (src/assets/look/pet-<kind>-<coat>.glb), whose parts are named by the joint they turn with.
 * a coat that has no file is the grey one painted anew. a place makes its old figure of boxes first and gives its shape here to be changed, so with no file, and in the old look, nothing changes.
 */

/** the word in the `userData` of a mesh of a round animal: it throws a shadow and takes none, its own lay in stripes on its fur (world/view.ts, `shade`) */
export const ROUND = "round";

export type RoundKind = "cat" | "bunny";
export type RoundPose = "stand" | "sit" | "lie";
export type RoundTrim = { sort: "bow" | "scarf"; colour: number; knot: number };
export type RoundPet = {
  kind: RoundKind;
  coat: string;
  pose: RoundPose;
  /** the colour the grey fur becomes, for a coat with no file of its own */
  fur?: number;
  /** the colour of the eyes where the fur is too dark for black ones */
  eye?: number;
  trim?: RoundTrim;
  /** the colours are drawn as they are written, with no change of the light's own space (the rooms of the castle, kit/color.ts) */
  raw?: boolean;
};

/** where a part of a file is put: its joint, how it is turned about x and about y, and how tall it is made */
type Put = { part: string; at: readonly [number, number, number]; tip?: number; turn?: number; tall?: number };

const both = (part: string, x: number, y: number, z: number, tip = 0, turn = 0): Put[] => [-1, 1].map((s) => ({ part, at: [s * x, y, z] as const, tip, turn: s * turn }));

/** the joints of the two animals in each pose, from the ground under the middle (the standing ones are those of world/petsView.ts) */
const POSES: Record<RoundKind, Record<RoundPose, readonly Put[]>> = {
  cat: {
    stand: [
      { part: "body", at: [0, 0, 0] },
      { part: "head", at: [0, 0.72, 0.52] },
      { part: "open", at: [0, 0.72, 0.52] },
      { part: "tail", at: [0, 0.6, -0.45] },
      ...both("leg", 0.13, 0.28, 0.3),
      ...both("leg", 0.13, 0.28, -0.3),
    ],
    // the back goes down to the ground behind and the chest up before, the hind paws lie under it, the tail goes round the side
    sit: [
      { part: "body", at: [0, -0.02, 0.2], tip: -0.85 },
      { part: "head", at: [0, 0.79, 0.27] },
      { part: "open", at: [0, 0.79, 0.27] },
      { part: "tail", at: [0.04, 0.16, -0.38], tip: -0.5, turn: -0.5 },
      ...both("leg", 0.12, 0.3, 0.3).map((p) => ({ ...p, tall: 1.05 })),
      ...both("leg", 0.17, 0.09, -0.08, -1.5, 0.12),
    ],
    lie: [
      { part: "body", at: [0, -0.2, 0] },
      { part: "head", at: [0, 0.4, 0.5] },
      { part: "shut", at: [0, 0.4, 0.5] },
      { part: "tail", at: [0.12, 0.14, -0.4], tip: -1.1, turn: -0.7 },
      ...both("leg", 0.14, 0.09, 0.3, -1.5),
      ...both("leg", 0.17, 0.09, -0.36, -1.5, 0.2),
    ],
  },
  bunny: {
    stand: [
      { part: "body", at: [0, 0, 0] },
      { part: "head", at: [0, 0.62, 0.38] },
      { part: "open", at: [0, 0.62, 0.38] },
      { part: "nose", at: [0, 0.62, 0.38] },
      { part: "earL", at: [-0.12, 0.79, 0.36] },
      { part: "earR", at: [0.12, 0.79, 0.36] },
      ...both("foot", 0.2, 0.06, -0.2),
    ],
    sit: [],
    lie: [
      { part: "body", at: [0, -0.04, 0] },
      { part: "head", at: [0, 0.46, 0.38] },
      { part: "shut", at: [0, 0.46, 0.38] },
      { part: "nose", at: [0, 0.46, 0.38] },
      { part: "earL", at: [-0.12, 0.62, 0.34], tip: -1.3 },
      { part: "earR", at: [0.12, 0.62, 0.34], tip: -1.3 },
      ...both("foot", 0.2, 0.06, -0.2),
    ],
  },
};
// (a rabbit that stands on its four feet is a rabbit that sits)
const putsOf = (kind: RoundKind, pose: RoundPose): readonly Put[] => (POSES[kind][pose].length > 0 ? POSES[kind][pose] : POSES[kind].stand);

/** the coat whose file is painted anew, and the light of its fur in the file (red, green, blue, in the light's own space) */
const PLAIN = "grey";
const PLAIN_FUR = new THREE.Color(0xa9adb9);
const EYES = new Set(["open", "shut"]);
/** darker than this is the black of an eye */
const DARK = 0.06;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * the colours of a part in another coat. the fur of the file is grey (more blue than red), its muzzle, chest and paws go over to white, and its ears and nose are pink (more red than blue): a
 * point is parted into how much of it is fur, how much is white and how much light falls on it, and only the fur is changed. pink stays as it is
 */
function repaint(colour: THREE.BufferAttribute, part: string, fur: THREE.Color, eye: THREE.Color | null): void {
  for (let i = 0; i < colour.count; i++) {
    const [r, g, b] = [colour.getX(i), colour.getY(i), colour.getZ(i)];
    if (EYES.has(part)) {
      if (eye && Math.max(r, g, b) < DARK) colour.setXYZ(i, eye.r, eye.g, eye.b);
      continue;
    }
    if (part === "nose" || r > b * 1.02 || b <= 0) continue;
    // (white has as much red as blue; the less red against the blue, the more of the point is fur)
    const k = r / b;
    const off = k * PLAIN_FUR.b - PLAIN_FUR.r;
    const w = k >= 1 ? 1 : off <= 0 ? 0 : off / (off + (1 - k));
    const light = b / ((1 - w) * PLAIN_FUR.b + w);
    colour.setXYZ(i, light * ((1 - w) * fur.r + w), light * ((1 - w) * fur.g + w), light * ((1 - w) * fur.b + w));
  }
}

/** a part of a file by itself, painted, round its own joint: its places, its normals and its colours alone, so parts of different files fit together */
function partShape(file: Model, name: string, pet: RoundPet): THREE.BufferGeometry | null {
  const from = file.parts.find((p) => p.material.name === name)?.geometry;
  if (!from) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", from.attributes.position.clone());
  g.setAttribute("normal", from.attributes.normal.clone());
  if (from.index) g.setIndex(from.index.clone());
  const [n, was] = [from.attributes.position.count, from.attributes.color];
  const colour = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3);
  if (was) for (let i = 0; i < n; i++) colour.setXYZ(i, was.getX(i), was.getY(i), was.getZ(i));
  if (pet.fur !== undefined) repaint(colour, name, new THREE.Color(pet.fur), pet.eye === undefined ? null : new THREE.Color(pet.eye));
  if (pet.raw) toWritten(colour);
  g.setAttribute("color", colour);
  return g;
}

const mixed = new THREE.Color();
function toWritten(colour: THREE.BufferAttribute): void {
  for (let i = 0; i < colour.count; i++) {
    mixed.setRGB(colour.getX(i), colour.getY(i), colour.getZ(i)).convertLinearToSRGB();
    colour.setXYZ(i, mixed.r, mixed.g, mixed.b);
  }
}

/** a ball of one colour, for what is not in the files: the bow and the scarf, the body and the crown of the cat of the reward (world/creatures.ts) */
export function softBall(size: readonly [number, number, number], at: readonly [number, number, number], colour: number, raw = false): THREE.BufferGeometry {
  return plain(new THREE.SphereGeometry(0.5, 20, 14).scale(...size).translate(...at), colour, raw);
}

/** any shape in one colour, with the parts the shapes of the animals have */
export function plain(g: THREE.BufferGeometry, colour: number, raw = false): THREE.BufferGeometry {
  g.deleteAttribute("uv");
  const c = new THREE.Color(colour);
  const list = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3);
  for (let i = 0; i < list.count; i++) list.setXYZ(i, c.r, c.g, c.b);
  if (raw) toWritten(list);
  g.setAttribute("color", list);
  return g;
}

/** many shapes as one; the ones it was made of are let go */
export function joined(shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const whole = mergeGeometries([...shapes], false);
  shapes.forEach((g) => g.dispose());
  return whole;
}

/** a bow under the chin, or a scarf round the neck with its end hanging down before the chest */
function trimShapes(pet: RoundPet, trim: RoundTrim): THREE.BufferGeometry[] {
  const head = putsOf(pet.kind, pet.pose).find((p) => p.part === "head")?.at ?? [0, 0, 0];
  const [y, z] = [head[1] - 0.2, head[2]];
  const raw = pet.raw ?? false;
  if (trim.sort === "bow") {
    // (a rabbit has its chest farther under the chin than a cat)
    const [front, under] = pet.kind === "cat" ? [z + 0.17, y - 0.02] : [z + 0.1, y - 0.06];
    return [...[-1, 1].map((s) => softBall([0.2, 0.15, 0.09], [s * 0.11, under, front], trim.colour, raw)), softBall([0.09, 0.09, 0.1], [0, under, front + 0.02], trim.knot, raw)];
  }
  const ring = new THREE.TorusGeometry(0.17, 0.06, 10, 24).rotateX(Math.PI / 2 - 0.25).translate(0, y, z - 0.08);
  return [plain(ring, trim.colour, raw), softBall([0.13, 0.28, 0.07], [0.09, y - 0.14, z + 0.12], trim.colour, raw)];
}

/** the whole animal as one shape with a colour on every point: it looks along +z, its feet at 0 */
function figure(file: Model, pet: RoundPet): THREE.BufferGeometry {
  const shapes: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  for (const put of putsOf(pet.kind, pet.pose)) {
    const g = partShape(file, put.part, pet);
    if (!g) continue;
    const turn = new THREE.Quaternion().setFromAxisAngle(UP, put.turn ?? 0).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(put.tip ?? 0, 0, 0)));
    shapes.push(g.applyMatrix4(m.compose(new THREE.Vector3(...put.at), turn, new THREE.Vector3(1, put.tall ?? 1, 1))));
  }
  if (pet.trim) shapes.push(...trimShapes(pet, pet.trim));
  return joined(shapes);
}

/** gives the file of an animal in the new look, when it is here; never in the old one */
function fileOf(pet: RoundPet, then: (file: Model) => void): void {
  const name = `pet-${pet.kind}-${pet.fur === undefined ? pet.coat : PLAIN}`;
  if (lookMode() === "new" && hasModel(name)) model(name, then);
}

/** gives the round animal as one shape (whoever asks lets it go) */
export function roundPet(pet: RoundPet, then: (shape: THREE.BufferGeometry) => void): void {
  fileOf(pet, (file) => {
    then(figure(file, pet));
    askAgain();
  });
}

/** gives the parts of an animal by the names of their joints, each round its own joint, for a figure that moves them itself */
export function roundParts(pet: RoundPet, then: (part: (name: string) => THREE.BufferGeometry) => void): void {
  fileOf(pet, (file) => {
    then((name) => partShape(file, name, pet) ?? new THREE.BufferGeometry());
    askAgain();
  });
}

/** a shape of boxes that is drawn somewhere already becomes the round animal in its place, so every mesh that has it shows the round one. `fit` lays it as the place wants it */
export function wearRound(shape: THREE.BufferGeometry, pet: RoundPet, fit?: (made: THREE.BufferGeometry) => void): void {
  roundPet(pet, (made) => {
    fit?.(made);
    shape.dispose();
    shape.copy(made);
    made.dispose();
  });
}
