import type { Box3, Vec3 } from "../vocabulary";

/**
 * a scene of an example of the sandbox (the tab "Пример", .local/sandbox-ideas.md): a list of things, each with a name of its own that it keeps from one scene to the next. a thing
 * that is in two scenes in a row goes from its first place to its second; a new thing pops in; a thing that is gone leaves as the step says (bursts, clicks into another, crumbles,
 * shrinks or walks away). pure data: a test counts what a scene holds and how far it reaches without a canvas, and the drawing (example/guest.ts) only follows it.
 */

/**
 * what a thing looks like: a cube (one), a ghost of a cube (one to add), a bar of ten, a plate of a hundred, a tile of a number line, a plank of any size, a post, an animal, a food;
 * and the things of the snow field (.local/sandbox/food-snow-ways.md, section 1): a plump cell of snow, the grass with flowers it leaves, a snowball, a snowdrift with a sign, a
 * little flag, and the parts of a snowman (a carrot nose, coal eyes, twig arms, a bucket)
 */
export const LOOKS = ["cube", "ghost", "ten", "hundred", "tile", "plank", "post", "bunny", "cat", "carrot", "fish", "apple", "snow", "grass", "snowball", "drift", "flag", "nose", "eyes", "arms", "bucket"] as const;
export type Look = (typeof LOOKS)[number];

/** the looks of the snow field: they twinkle under the moon, snowflakes fall over them, and with less motion they come in by a soft fade */
export const SNOW_LOOKS: ReadonlySet<Look> = new Set<Look>(["snow", "snowball", "drift"]);
/** the looks a snow field is made of, all of them (the sky snows while one of these is shown) */
export const WINTER_LOOKS: ReadonlySet<Look> = new Set<Look>(["snow", "grass", "snowball", "drift", "flag", "nose", "eyes", "arms", "bucket"]);

/** the colour of a thing by what it is for: the first number, the second, the third, what is taken, what is the same, the answer, a ten, a hundred, wood, earth, a line, the ghost */
export const TONES = ["a", "b", "c", "take", "same", "answer", "rest", "ten", "hundred", "wood", "earth", "line", "ghost", "tile", "centre", "ice", "fire", "snow", "grass"] as const;
export type Tone = (typeof TONES)[number];

/** the sounds a thing of a timed step asks for at its beats (the snow field): a cell slaps down, the hands pat a snowball, it crunches as it grows, sits with a puff, the wind, the bells of the end, a carrot pops, a snowman laughs, a small ball crumbles */
export const BEAT_SOUNDS = ["snowSlap", "snowPat", "snowCrunch", "snowPuff", "snowWind", "snowBells", "snowPop", "snowLaugh", "snowCrumble", "snowHop"] as const;
export type BeatSound = (typeof BEAT_SOUNDS)[number];

/**
 * a moment of a thing in a timed step, at `t` seconds from the start of the step: a sound (its pitch as a rate, 1 as it is), and a puff of snow dust at a point (`dust`), or
 * sparkles of the end (`sparkle`)
 */
export type Beat = { readonly t: number; readonly sound?: BeatSound; readonly rate?: number; readonly dust?: Vec3; readonly sparkle?: Vec3; readonly much?: number };

export type Thing = {
  /** the name it keeps from scene to scene */
  readonly id: string;
  readonly look: Look;
  readonly tone: Tone;
  /** the middle of it, in blocks of the world (a cube of the first layer has its middle at height 1) */
  readonly at: Vec3;
  /** a plank's size; the other looks have their own */
  readonly size?: Vec3;
  /** turned about the vertical, in radians (an animal looks toward +z at 0) */
  readonly turn?: number;
  /** turned about the axis toward the viewer, in radians: a bar laid along x, a ray of a star */
  readonly spin?: number;
  /** the number written over it */
  readonly num?: number;
  /** a new thing appears here and then goes to its place */
  readonly from?: Vec3;
  /** a thing that moves goes through these points on its way, a hop to each */
  readonly via?: readonly Vec3[];
  /** it goes to its place in one high hop, as a rabbit jumps a long way along a number line */
  readonly hop?: true;
  /** its turn among the things that change in a step: they change one after another by it; left out, together (a new thing comes in the order of the list) */
  readonly order?: number;
  /** how much it counts (a cube 1, a bar 10, a plate 100, a carrot 1); left out, what its look counts */
  readonly value?: number;
  /** it is part of the answer of the example */
  readonly answer?: true;
  /** what is left over: the remainder of a division */
  readonly rest?: true;
  /** the share it belongs to (the rabbit or the plate it was given to), from 0 */
  readonly group?: number;
  /** a bar clicked from cubes of two numbers: the tone of each of its ten cubes from the foot up, so it is seen whose cubes it is made of (the tone is then the tone of its foot) */
  readonly cells?: readonly Tone[];

  /* ---------- a timed step (the snow field): each thing says when its change comes, so a way can lay out a whole little film as data ---------- */
  /** how large it is, a share of its look's size (a snowball grows); between two scenes it grows to it springily */
  readonly scale?: number;
  /** when its change begins, in seconds from the start of the step: it pops in, moves, rolls, falls, turns into its new look or jumps then, and not by its order */
  readonly delay?: number;
  /** how long its move takes, in seconds (a roll, a fall) */
  readonly dur?: number;
  /** it rolls along its way on the ground (through `via`), turning about the axis across its way, with no arc; its size at each point of the way is in `scales` */
  readonly roll?: true;
  /** its size at each point of a roll (from, each of `via`, then `at`): it grows by a springy jump as it comes to each */
  readonly scales?: readonly number[];
  /** it falls from `from` straight down, faster and faster, and lands with a squash */
  readonly fall?: true;
  /** it is a live thing: it squashes as it lands, stretches as it rises, wobbles after */
  readonly springy?: true;
  /** how many times invisible hands pat it as it pops in (a snowball made: two pats) */
  readonly pats?: number;
  /** it jumps in place, this high, at `jumpAt` seconds of the step (left out, at `delay`) */
  readonly jump?: number;
  readonly jumpAt?: number;
  /** its number comes only this many seconds into the step (a snowball gets its number once it sits), and goes at `numUntil` */
  readonly numDelay?: number;
  readonly numUntil?: number;
  /** it crumbles into dust at this second of the step (a small snowball that is not enough) */
  readonly vanish?: number;
  /** what it asks for at its moments: sounds, puffs of dust (seconds from the start of the step) */
  readonly beats?: readonly Beat[];
  /** a sign that names a number of the example: the snowdrift of all the snow says 24, the flag says 2 (both.ts reads it: both numbers stand on the scene as things) */
  readonly shows?: number;
};

/**
 * how the things that are gone from a scene leave it: a burst of pieces, a click into what takes their place, a crumble into what comes out of them, a shrink, a walk away, a puff of
 * steam (ice and fire that meet: two things of the same order go together)
 */
export type Leave = "burst" | "merge" | "crumble" | "shrink" | "walk" | "steam";

/** the size of a thing of a look, in blocks, as it stands unturned, at its scale */
export function sizeOf(thing: Pick<Thing, "look" | "size"> & { readonly scale?: number }): Vec3 {
  const own = lookSize(thing);
  const k = thing.scale ?? 1;
  return k === 1 ? own : [own[0] * k, own[1] * k, own[2] * k];
}

function lookSize(thing: Pick<Thing, "look" | "size">): Vec3 {
  switch (thing.look) {
    case "cube":
    case "ghost":
      return [1, 1, 1];
    case "ten":
      return [1, TEN, 1];
    case "hundred":
      return [TEN, TEN, 1];
    case "tile":
      return TILE_SIZE;
    case "plank":
      return thing.size ?? [1, 1, 1];
    case "post":
      return POST_SIZE;
    case "bunny":
    case "cat":
      return ANIMAL_SIZE;
    case "snow":
      return thing.size ?? SNOW_SIZE;
    case "grass":
      return GRASS_SIZE;
    case "snowball":
      return [1, 1, 1];
    case "drift":
      return DRIFT_SIZE;
    case "flag":
      return FLAG_SIZE;
    case "nose":
      return NOSE_SIZE;
    case "eyes":
      return EYES_SIZE;
    case "arms":
      return ARMS_SIZE;
    case "bucket":
      return BUCKET_SIZE;
    default:
      return FOOD_SIZE;
  }
}

/** the things of the snow field: a plump cell of snow (each a little higher or lower), the grass it leaves, a snowdrift with its sign, a flag, the parts of a snowman */
export const SNOW_SIZE: Vec3 = [0.94, 0.3, 0.94];
export const GRASS_SIZE: Vec3 = [0.94, 0.08, 0.94];
export const DRIFT_SIZE: Vec3 = [1.5, 1.5, 1.1];
export const FLAG_SIZE: Vec3 = [0.5, 1.2, 0.2];
export const NOSE_SIZE: Vec3 = [0.12, 0.12, 0.34];
export const EYES_SIZE: Vec3 = [0.34, 0.1, 0.06];
export const ARMS_SIZE: Vec3 = [2, 0.5, 0.1];
export const BUCKET_SIZE: Vec3 = [0.46, 0.36, 0.46];

export const TEN = 10;
export const TILE_SIZE: Vec3 = [0.94, 0.16, 0.94];
export const POST_SIZE: Vec3 = [0.24, 1.3, 0.24];
export const ANIMAL_SIZE: Vec3 = [0.6, 1.3, 1.4];
export const FOOD_SIZE: Vec3 = [0.6, 1, 0.6];
/** where the things stand: the top of the ground (as the world has it), and the middle of a cube of the first layer */
export const GROUND = 0.5;
export const FIRST = 1;

/** the round sign of a number over a thing: its side in blocks, the radius of its circle, and how far over the top of the thing it stands */
// the circle is 0.88 of a cube's face (the owner, 23.12.2026: on a phone held across the numbers must be at least 18 px, with the camera holding the whole showing). two cubes
// one over another, seen from above, stand 0.86 of a block apart on the picture, so a circle larger than this lay over the next
export const LABEL_SIZE = 0.97;
export const LABEL_RADIUS = (LABEL_SIZE * 58) / 128;
export const LABEL_LIFT = 0.62;

/** a cube's sign stands on its front face, a little out of it: in a tower the sign over a cube's top lay on the cube above (11 + 2 read 1, 3, 5 … and "10" in the air) */
export const onFace = (look: Look): boolean => look === "cube" || look === "ghost";
export const FACE_OUT = 0.08;

/**
 * a bar of ten standing up has its sign on the front face of its top cell, where the tenth cube had its number when they gathered; over its top the sign made the picture a block
 * taller, and on a phone held across the numbers too small (the owner, 23.12.2026)
 */
export const onTopCell = (thing: Pick<Thing, "look" | "spin">): boolean => thing.look === "ten" && !thing.spin;

/** the middle of the sign of a thing that stands at rest: on the front face of a cube, else over its top, as it is turned about the axis toward the viewer */
export function labelPoint(thing: Thing): Vec3 {
  const [w, h, d] = sizeOf(thing);
  if (onFace(thing.look)) return [thing.at[0], thing.at[1], thing.at[2] + d / 2 + FACE_OUT];
  if (onTopCell(thing)) return [thing.at[0], thing.at[1] + h / 2 - 0.5, thing.at[2] + d / 2 + FACE_OUT];
  const spin = thing.spin ?? 0;
  const half = (h * Math.abs(Math.cos(spin)) + w * Math.abs(Math.sin(spin))) / 2;
  return [thing.at[0], thing.at[1] + half + LABEL_LIFT, thing.at[2]];
}

/** how much a thing counts: its own value, else its look's (a tile, a plank and a post count nothing unless told) */
export function valueOf(thing: Thing): number {
  if (thing.value !== undefined) return thing.value;
  switch (thing.look) {
    case "cube":
    case "ghost":
    case "bunny":
    case "cat":
    case "carrot":
    case "fish":
    case "apple":
      return 1;
    case "ten":
      return TEN;
    case "hundred":
      return TEN * TEN;
    default:
      return 0;
  }
}

/** the half sizes of a thing along x and y once it is turned about the axis toward the viewer (a bar laid along x is ten wide and one high) */
function spunHalf(thing: Thing): Vec3 {
  const [w, h, d] = sizeOf(thing);
  const spin = thing.spin ?? 0;
  const c = Math.abs(Math.cos(spin));
  const s = Math.abs(Math.sin(spin));
  return [(w * c + h * s) / 2, (w * s + h * c) / 2, d / 2];
}

/** the box a list of things takes, with every place a thing comes from or passes through; null for none */
export function extentOfThings(things: readonly Thing[]): Box3 | null {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const thing of things) {
    const half = spunHalf(thing);
    for (const at of [thing.at, ...(thing.from ? [thing.from] : []), ...(thing.via ?? [])]) {
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], at[i] - half[i]);
        hi[i] = Math.max(hi[i], at[i] + half[i]);
      }
    }
  }
  return lo[0] <= hi[0] ? { x: [lo[0], hi[0]], y: [Math.min(lo[1], GROUND), hi[1]], z: [lo[2], hi[2]] } : null;
}
