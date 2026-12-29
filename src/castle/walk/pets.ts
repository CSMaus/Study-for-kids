import { insideRects, type Rect } from "@/world/guest";
import type { Free, PetSpot } from "@/world/pets";
import { yardsOf, type Picture } from "@/world/vocabulary";
import { YARD_MARGIN } from "@/world/wander";
import { TY } from "../outer/castle/data";
import { CASTLE_AT } from "../outer/place";
import type { AboveView } from "./above";
import { cellOf, surfaceFrom } from "./grid";
import type { Place } from "./place";

/**
 * the cats and rabbits of the walk that are stroked (world/pets.ts): where each of them lives, and the ground they may stand on. in the village eight rabbits and five cats, of every
 * coat; by the river two rabbits; in the court of the castle two cats (they are there when the court is built: their ground is the terrace). they stand where the hero can stand, on
 * the height of their home, and keep out of the water, of the yards of the picture (the houses with their gardens, the plots the child builds on), and of the way to every door.
 */

/** the line of the key of action at an animal */
export const PET_LINE = "walk.pet";

/** the open ground of the village round its square, the south bank of the river by the path, and the terrace before the castle's entrance (from the middle of the castle) */
const VILLAGE: Rect = { x0: -17, x1: 17, z0: -11, z1: 24 };
const SQUARE: Rect = { x0: -8, x1: 8, z0: 3, z1: 19 };
const RIVERSIDE: Rect = { x0: -30, x1: -6, z0: -20.5, z1: -16.5 };
const COURT: Rect = { x0: -6, x1: 6, z0: 5.5, z1: 10.5 };
const COURT_AT: Rect = { x0: CASTLE_AT.x + COURT.x0, x1: CASTLE_AT.x + COURT.x1, z0: CASTLE_AT.z + COURT.z0, z1: CASTLE_AT.z + COURT.z1 };
/** how far from home each wanders */
const ROAM_VILLAGE = 7;
const ROAM_RIVER = 5;
const ROAM_COURT = 4;

const at = (kind: PetSpot["kind"], coat: PetSpot["coat"], zone: Rect, floor: number, reach: number): PetSpot => ({ kind, coat, zone, floor, reach });

export const PET_SPOTS: readonly PetSpot[] = [
  at("cat", "ginger", SQUARE, 0, ROAM_VILLAGE),
  at("cat", "grey", VILLAGE, 0, ROAM_VILLAGE),
  at("cat", "black", VILLAGE, 0, ROAM_VILLAGE),
  at("cat", "patched", SQUARE, 0, ROAM_VILLAGE),
  at("cat", "tabby", VILLAGE, 0, ROAM_VILLAGE),
  at("bunny", "white", SQUARE, 0, ROAM_VILLAGE),
  at("bunny", "grey", VILLAGE, 0, ROAM_VILLAGE),
  at("bunny", "sandy", VILLAGE, 0, ROAM_VILLAGE),
  at("bunny", "spotted", SQUARE, 0, ROAM_VILLAGE),
  at("bunny", "white", VILLAGE, 0, ROAM_VILLAGE),
  at("bunny", "grey", VILLAGE, 0, ROAM_VILLAGE),
  at("bunny", "sandy", SQUARE, 0, ROAM_VILLAGE),
  at("bunny", "spotted", VILLAGE, 0, ROAM_VILLAGE),
  at("bunny", "sandy", RIVERSIDE, 0, ROAM_RIVER),
  at("bunny", "white", RIVERSIDE, 0, ROAM_RIVER),
  at("cat", "grey", COURT_AT, TY, ROAM_COURT),
  at("cat", "ginger", COURT_AT, TY, ROAM_COURT),
];

/** how far from the leaf of a door of a house, and round the doorway of a door of the castle, the animals keep: the way of the child to the door is free of them */
const GATE_KEEP = 2;
const DOOR_KEEP = 1.5;
/** a surface is the ground of an animal when it is this near the height of its home (a step of a porch is not) */
const LEVEL = 0.05;

/**
 * the near look at an animal while it is stroked (the owner's niece on a phone saw an animal of 40 pixels behind the back of the hero): the camera stands at the side of the two, so the
 * hero and the animal are seen side on and the hero does not hide the animal. it is `CLOSE_FAR` from the point between them, at the height of the hero's chest, with the angle
 * `CLOSE_FOV`: the picture is some three blocks high there, so a cat (a block high with its ears) is a third of it, and the head of the hero and the hearts that rise are in it. the side is the one nearer where the camera is now; a side where the camera would stand in a thing
 * (ground one cannot stand on, there or on the way) is left for the other, and with both taken the camera stays behind the hero and only comes nearer.
 */
export const CLOSE_TIME = 0.8;
const CLOSE_FAR = 3.3;
const CLOSE_FOV = 50;
const CLOSE_HIGH = 1.6;
const CLOSE_LOOK = 1.35;
/** the point looked at lies this much of the way from the hero to the animal */
const CLOSE_TO_PET = 0.6;
const CLOSE_PROBES = 4;
const CLOSE_BEHIND = 1.9;
const CLOSE_BEHIND_HIGH = 1.5;
const CLOSE_PET_LOOK = 0.45;

/**
 * where the camera stands for the near look: `hero` and `pet` on the ground, `base` the height of that ground in the scene, `yaw` the way the camera looks now, `open` whether the camera
 * may be over a point of the ground
 */
export function closeUp(hero: { x: number; z: number }, pet: { x: number; z: number }, base: number, yaw: number, open: (x: number, z: number) => boolean): AboveView {
  const far = Math.hypot(pet.x - hero.x, pet.z - hero.z) || 1;
  const [dx, dz] = [(pet.x - hero.x) / far, (pet.z - hero.z) / far];
  const mid = { x: hero.x + (pet.x - hero.x) * CLOSE_TO_PET, z: hero.z + (pet.z - hero.z) * CLOSE_TO_PET };
  // the camera is behind the hero now, against the way it looks: the side nearer that is tried first
  const first = dz * -Math.sin(yaw) + -dx * -Math.cos(yaw) >= 0 ? 1 : -1;
  for (const side of [first, -first]) {
    const [nx, nz] = [dz * side, -dx * side];
    let clear = true;
    for (let k = 1; k <= CLOSE_PROBES; k++) clear &&= open(mid.x + (nx * CLOSE_FAR * k) / CLOSE_PROBES, mid.z + (nz * CLOSE_FAR * k) / CLOSE_PROBES);
    if (clear) return { position: [mid.x + nx * CLOSE_FAR, base + CLOSE_HIGH, mid.z + nz * CLOSE_FAR], target: [mid.x, base + CLOSE_LOOK, mid.z], fov: CLOSE_FOV };
  }
  return { position: [hero.x - Math.sin(yaw) * CLOSE_BEHIND, base + CLOSE_BEHIND_HIGH, hero.z - Math.cos(yaw) * CLOSE_BEHIND], target: [pet.x, base + CLOSE_PET_LOOK, pet.z], fov: CLOSE_FOV };
}

/** the words of the picture whose ground the animals keep out of: what is built (a house, the fountain, what the child built on a plot), a plot, a small animal of a house */
const KEPT: ReadonlySet<string> = new Set(["build", "plot", "pet"]);

/**
 * the yards of the village the animals keep out of, each with a margin: the ground of each thing that is built, one by one. (the yards the world's own animals keep out of, `yardsOf` of
 * the whole picture, are one yard here, the whole village: its houses stand near enough to meet. the lanes, the square and the front gardens are ground to roam on)
 */
export function petYards(picture: Picture, margin: number): Rect[] {
  return picture.filter((word) => KEPT.has(word.word)).flatMap((word) => yardsOf([word], margin));
}

/** the ground the animals may stand on, in the walking place of the world as it is now and the village's picture as it is now (both are asked each time: they are made again) */
export function petGround(place: () => Place, picture: () => Picture): Free {
  let yards: readonly Rect[] = [];
  let yardsFor: Picture | null = null;
  return (x, z, floor) => {
    const here = place();
    const c = here.cells;
    const n = cellOf(c, x, z);
    if (n < 0 || here.water?.cells[n] === 1) return false;
    const surface = surfaceFrom(c, n, floor);
    if (surface === null || Math.abs(surface - floor) > LEVEL) return false;
    const shown = picture();
    if (shown !== yardsFor) {
      yardsFor = shown;
      yards = petYards(shown, YARD_MARGIN);
    }
    if (insideRects(yards, x, z)) return false;
    if (here.gates?.some((g) => Math.hypot(g.at[0] - x, g.at[2] - z) < GATE_KEEP)) return false;
    return !here.doors.some((d) => x > d.zone.x0 - DOOR_KEEP && x < d.zone.x1 + DOOR_KEEP && z > d.zone.z0 - DOOR_KEEP && z < d.zone.z1 + DOOR_KEEP);
  };
}
