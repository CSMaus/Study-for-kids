import { between } from "./rng";
import { SPEED, clear, type Blocked } from "./wander";

/**
 * the cats and rabbits that are stroked on the walk. this is their life as plain values: where each
 * wanders round its home, which of them the hero can reach, and what a stroke does. the first stroke is a small joy (a cat arches its back, shuts its eyes, lifts its tail; a rabbit lays
 * its ears back, twitches its nose, thumps a hind foot and hops on the spot), the second a bigger one (the cat rolls onto its back, the rabbit stands up tall), and after the second the
 * animal walks after the hero for a while and then goes back to its own day. nothing is counted and nothing is kept: it is only a joy. the picture of it is in petsView.ts.
 */

export type PetKind = "cat" | "bunny";
/** what is carried in the hand and given to them, and which of it each of them eats */
export type Food = "carrot" | "fish";
export const LIKES: Record<PetKind, Food> = { cat: "fish", bunny: "carrot" };
export const CAT_COATS = ["ginger", "grey", "black", "patched", "tabby"] as const;
export const BUNNY_COATS = ["white", "grey", "sandy", "spotted"] as const;
export type PetCoat = (typeof CAT_COATS)[number] | (typeof BUNNY_COATS)[number];

/** where an animal lives: its kind and coat, the ground its home is looked for in, the height of that ground, and how far from home it wanders */
export type PetSpot = { kind: PetKind; coat: PetCoat; zone: { x0: number; x1: number; z0: number; z1: number }; floor: number; reach: number };

/** whether an animal may stand at a point of the ground at a height */
export type Free = (x: number, z: number, floor: number) => boolean;

/** (`eat`: it eats the food it likes; `refuse`: it sniffs food that is not its own and turns away) */
export type Mood = "roam" | "petted" | "follow" | "eat" | "refuse";
/** what an animal does while it rests between two walks */
export type Idle = "sit" | "graze" | "tall" | "wash";

export type Pet = {
  id: number;
  kind: PetKind;
  coat: PetCoat;
  /** it has a home (free ground was found for it); one that has none is not drawn and not stroked */
  placed: boolean;
  home: { x: number; z: number };
  floor: number;
  reach: number;
  x: number;
  z: number;
  heading: number;
  tx: number;
  tz: number;
  /** seconds it still rests, of how many, and what it does meanwhile */
  rest: number;
  restFull: number;
  idle: Idle;
  /** the cycle of its steps, in radians */
  phase: number;
  moving: boolean;
  mood: Mood;
  /** how many strokes it remembers: none, the first, the second */
  stage: 0 | 1 | 2;
  /** seconds in the mood it is in, and seconds it still remembers the last stroke for */
  t: number;
  memory: number;
  /** seconds it follows the hero for (longer after a carrot than after a stroke) */
  stay: number;
  /** one that has sniffed food that is not its own and turned away remembers it: the next touch is a stroke */
  sniffed: boolean;
  /** what it eats now or ate last (null before it was ever fed) */
  meal: Food | null;
};

/** the hero as the animals know it: where it stands, at what height, and the way it looks (a vector of length one over the ground) */
export type HeroAt = { x: number; z: number; floor: number; ax: number; az: number };

/** (`crunch`: a bite of the food; `sniff`: it sniffs food that is not its own) */
export type PetSound = "cat" | "bunny" | "heart" | "crunch" | "sniff";

/** how near the hero is to stroke an animal, how much higher or lower it may stand, and how far aside of its look the animal may be (the cosine of the angle) */
export const PET_REACH = 1.6;
const FLOOR_GAP = 0.6;
const FACING_COS = 0.2;
/** nearer than this the hero stands over the animal and looks at it whichever way it is turned */
const OVER = 0.35;

/** a stroke lasts this long; the hearts of it rise from these moments on, each for `HEART_LIFE` seconds and `HEART_RISE` blocks */
export const STROKE_TIME = 2.2;
export const HEART_AT: readonly number[] = [0.15, 0.45, 0.75];
export const HEART_LIFE = 1.2;
export const HEART_RISE = 1.2;
/** with less motion one heart rises */
const HEARTS_STILL = 1;
/** a stroke is remembered this long: the next within it is the second */
export const MEMORY = 25;
/** after the second stroke the animal follows the hero this long, this far behind, and gives up when the hero is this far away */
export const FOLLOW_TIME = 15;
export const FOLLOW_GAP = 1.5;
const FOLLOW_SLACK = 0.25;
const FOLLOW_LOST = 14;
const FOLLOW_SPEED: Record<PetKind, number> = { cat: 3.4, bunny: 3.8 };
/** how fast it turns to the hero, in radians a second */
const TURN_RATE = 7;

/**
 * food: a carrot is given to a rabbit, a small fish to a cat (they are taken from the heaps, castle/walk/food.ts). one that is given what it likes eats it for `EAT_TIME`: a rabbit stands up
 * to it, a cat bends to it, it takes it out of the hand at `EAT_TAKE`, bites a third off at each of `BITE_AT` (a crunch each), hearts rise from `EAT_HEART_AT`, it hops for joy at
 * `EAT_HOP`, and then it follows the hero for `FED_FOLLOW`, twice as long as after a stroke. one that is given the other food sniffs it for `SNIFF_TIME` and turns `REFUSE_TURN` away
 * from it till `REFUSE_TIME`: the food stays in the hand
 */
export const CARROT_PIECES = 3;
export const EAT_TIME = 3.9;
export const EAT_TAKE = 0.4;
export const BITE_AT: readonly number[] = [0.9, 1.5, 2.1];
const EAT_HEART_AT: readonly number[] = [2.25, 2.5, 2.75];
const EAT_HOP = { from: 2.45, to: 2.95, height: 0.5 } as const;
export const FED_FOLLOW = FOLLOW_TIME * 2;
export const REFUSE_TIME = 2;
export const SNIFF_TIME = 0.8;
const REFUSE_TURN = 2.3;

const ARRIVED = 0.15;
const REST_MIN = 1.5;
const REST_MAX = 6;
const REST_AFTER = 1;
const BUMP_REST = 0.3;
const TRIES = 24;
const HOME_TRIES = 80;
const LEG_MIN = 1.5;
const LEG_MAX = 4;
const HOME_SPREAD = 0.9;
const CYCLE: Record<PetKind, number> = { bunny: 9, cat: 12 };
const IDLES: Record<PetKind, readonly (readonly [Idle, number])[]> = {
  bunny: [
    ["graze", 0.4],
    ["tall", 0.2],
    ["sit", 0.4],
  ],
  cat: [
    ["wash", 0.3],
    ["sit", 0.7],
  ],
};

const blockedAt = (free: Free, floor: number): Blocked => (x, z) => !free(x, z, floor);

/** the animals of the spots given, each at a home on free ground in its zone; one that finds none is not placed yet (`settle` looks again) */
export function spawnPets(spots: readonly PetSpot[], rng: () => number, free: Free): Pet[] {
  return spots.map((spot, id) => settle({ id, kind: spot.kind, coat: spot.coat, placed: false, home: { x: 0, z: 0 }, floor: spot.floor, reach: spot.reach, x: 0, z: 0, heading: 0, tx: 0, tz: 0, rest: 0, restFull: 1, idle: "sit", phase: 0, moving: false, mood: "roam", stage: 0, t: 0, memory: 0, stay: FOLLOW_TIME, sniffed: false, meal: null }, spot, rng, free));
}

/** an animal that has no home yet is given one when its zone has free ground now; one that has a home keeps it */
export function settle(pet: Pet, spot: PetSpot, rng: () => number, free: Free): Pet {
  if (pet.placed) return pet;
  for (let n = 0; n < HOME_TRIES; n++) {
    const x = between(rng, spot.zone.x0, spot.zone.x1);
    const z = between(rng, spot.zone.z0, spot.zone.z1);
    if (!free(x, z, spot.floor)) continue;
    const rest = between(rng, 0, REST_MAX);
    return { ...pet, placed: true, home: { x, z }, x, z, tx: x, tz: z, heading: between(rng, -Math.PI, Math.PI), rest, restFull: REST_MAX, idle: idleOf(pet.kind, rng) };
  }
  return pet;
}

function idleOf(kind: PetKind, rng: () => number): Idle {
  let roll = rng();
  for (const [idle, weight] of IDLES[kind]) {
    roll -= weight;
    if (roll < 0) return idle;
  }
  return "sit";
}

/** the animal the key of action would stroke: the nearest of those within the reach that the hero looks towards, on ground of its own height; null when there is none */
export function nearestPet(pets: readonly Pet[], hero: HeroAt, reach: number = PET_REACH): Pet | null {
  let best: Pet | null = null;
  let least = reach;
  for (const p of pets) {
    if (!p.placed || Math.abs(p.floor - hero.floor) > FLOOR_GAP) continue;
    const dx = p.x - hero.x;
    const dz = p.z - hero.z;
    const far = Math.hypot(dx, dz);
    if (far > least) continue;
    if (far > OVER && (dx * hero.ax + dz * hero.az) / far < FACING_COS) continue;
    best = p;
    least = far;
  }
  return best;
}

/** an animal that was stroked: the first stroke, or the second when it remembers the first (one that follows the hero is at the second already) */
export function stroke(p: Pet): Pet {
  const stage = p.stage === 0 ? 1 : 2;
  return { ...p, mood: "petted", stage, t: 0, memory: MEMORY, moving: false, tx: p.x, tz: p.z };
}

/** what food held out to an animal does: it eats what it likes, it sniffs the other and turns away, and when it has done so already it is stroked */
export const offered = (p: Pet, food: Food): "eat" | "refuse" | "stroke" => (LIKES[p.kind] === food ? "eat" : p.sniffed ? "stroke" : "refuse");

/** an animal food is held out to: it begins to eat it (and is at the second stroke: it will follow), or begins to sniff it */
export function feed(p: Pet, food: Food): Pet {
  const stands = { t: 0, memory: MEMORY, moving: false, tx: p.x, tz: p.z };
  if (offered(p, food) === "eat") return { ...p, ...stands, mood: "eat", stage: 2, meal: food };
  if (offered(p, food) === "refuse") return { ...p, ...stands, mood: "refuse", sniffed: true };
  return stroke(p);
}

/** the rabbit has taken the carrot out of the hand: it is at its mouth now */
export const tookCarrot = (p: Pet): boolean => p.mood === "eat" && p.t >= EAT_TAKE;
/** how many thirds of the carrot are at the mouth of a rabbit that eats: all of them when it has just taken it, none when it has not yet or has eaten it */
export const carrotLeft = (p: Pet): number => (tookCarrot(p) ? BITE_AT.filter((at) => p.t < at).length : 0);
/** the animal stands and answers a touch (a stroke, a carrot): the near look stays on it */
export const answers = (p: Pet): boolean => p.mood === "petted" || p.mood === "eat" || p.mood === "refuse";

/** an animal is a body: how near its middle the hero's middle may be, and the middle of another animal; how fast it gives way; and the ways it tries, turned from straight away (radians) */
export const HERO_ROOM = 0.95;
export const PET_ROOM = 0.85;
const GIVE_WAY_SPEED = 9;
const GIVE_WAYS: readonly number[] = [0, 0.8, -0.8, 1.5, -1.5];

/**
 * the animals a frame later, none of them in the hero or in another: one that is too near steps aside, on ground it may stand on. one that is stroked or fed gives way to the hero alone,
 * the others go round it. one that had to step aside while it walked stays there a moment and then looks for another way
 */
export function apart(pets: readonly Pet[], hero: HeroAt | null, dt: number, free: Free): Pet[] {
  const out = [...pets];
  const order = pets.map((_, i) => i).sort((a, b) => Number(answers(pets[b])) - Number(answers(pets[a])) || a - b);
  const settled: Pet[] = [];
  for (const i of order) {
    let p = out[i];
    if (!p.placed) continue;
    const giveTo = (x: number, z: number, room: number): void => {
      const [dx, dz] = [p.x - x, p.z - z];
      const far = Math.hypot(dx, dz);
      if (far >= room) return;
      const away = far > 0 ? Math.atan2(dx, dz) : p.heading;
      const by = Math.min(room - far, GIVE_WAY_SPEED * dt);
      for (const turn of GIVE_WAYS) {
        const nx = p.x + Math.sin(away + turn) * by;
        const nz = p.z + Math.cos(away + turn) * by;
        if (!free(nx, nz, p.floor)) continue;
        p = { ...p, x: nx, z: nz, tx: nx, tz: nz, ...(p.mood === "roam" && p.moving ? { rest: BUMP_REST, restFull: BUMP_REST } : {}) };
        return;
      }
    };
    for (const q of settled) if (Math.abs(q.floor - p.floor) <= FLOOR_GAP) giveTo(q.x, q.z, PET_ROOM);
    if (hero && Math.abs(hero.floor - p.floor) <= FLOOR_GAP) giveTo(hero.x, hero.z, HERO_ROOM);
    out[i] = p;
    settled.push(p);
  }
  return out;
}

/** how many hearts a stroke lifts: all of them, or one with less motion */
export const heartsOf = (still: boolean): number => (still ? HEARTS_STILL : HEART_AT.length);

/** the turn from one heading towards another, by no more than a share of a radian */
function turnTo(from: number, to: number, most: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, gap));
}

function pickTarget(p: Pet, rng: () => number, free: Free): readonly [number, number] {
  const blocked = blockedAt(free, p.floor);
  const away = Math.hypot(p.home.x - p.x, p.home.z - p.z);
  for (let n = 0; n < TRIES; n++) {
    let x: number;
    let z: number;
    if (away <= p.reach) {
      // round its home, anywhere within its reach
      const turn = between(rng, -Math.PI, Math.PI);
      const far = Math.sqrt(rng()) * p.reach;
      x = p.home.x + Math.sin(turn) * far;
      z = p.home.z + Math.cos(turn) * far;
    } else {
      // far from home (it followed the hero there): a leg more or less the way home
      const turn = Math.atan2(p.home.x - p.x, p.home.z - p.z) + between(rng, -HOME_SPREAD, HOME_SPREAD);
      const far = between(rng, LEG_MIN, LEG_MAX);
      x = p.x + Math.sin(turn) * far;
      z = p.z + Math.cos(turn) * far;
    }
    if (!blocked(x, z) && clear([p.x, p.z], [x, z], blocked)) return [x, z];
  }
  return [p.x, p.z];
}

function roam(was: Pet, dt: number, rng: () => number, free: Free): Pet {
  const memory = Math.max(0, was.memory - dt);
  // (what it remembers of the carrot goes with what it remembers of the stroke)
  const p = memory > 0 || !was.sniffed ? was : { ...was, sniffed: false };
  const stage = memory > 0 ? p.stage : 0;
  const dx = p.tx - p.x;
  const dz = p.tz - p.z;
  const left = Math.hypot(dx, dz);
  if (left < ARRIVED) {
    const rest = p.rest - dt;
    if (rest > 0) return { ...p, rest, memory, stage, moving: false, t: p.t + dt };
    const [tx, tz] = pickTarget(p, rng, free);
    const next = between(rng, REST_MIN, REST_MAX);
    return { ...p, tx, tz, rest: next, restFull: next, idle: idleOf(p.kind, rng), memory, stage, moving: false, t: 0 };
  }
  const reach = Math.min(left, SPEED[p.kind] * dt);
  const x = p.x + (dx / left) * reach;
  const z = p.z + (dz / left) * reach;
  if (!free(x, z, p.floor)) return { ...p, tx: p.x, tz: p.z, rest: BUMP_REST, restFull: BUMP_REST, memory, stage, moving: false };
  return { ...p, x, z, heading: turnTo(p.heading, Math.atan2(dx, dz), TURN_RATE * dt), phase: p.phase + dt * CYCLE[p.kind], memory, stage, moving: true };
}

const home = (p: Pet): Pet => ({ ...p, mood: "roam", t: 0, tx: p.x, tz: p.z, rest: REST_AFTER, restFull: REST_AFTER, idle: "sit", moving: false });

/**
 * an animal a frame later, and what of it is heard in that frame (a heart that begins to rise). it roams round its home; stroked, it stands and turns to the hero for `STROKE_TIME`, and
 * after the second stroke it follows the hero for `FOLLOW_TIME`, `FOLLOW_GAP` behind, and then goes home. with less motion (`still`) it does not walk: it turns at once and one heart rises
 */
export function stepPet(p: Pet, dt: number, hero: HeroAt | null, rng: () => number, free: Free, still = false): { pet: Pet; heard: PetSound[] } {
  if (!p.placed) return { pet: p, heard: [] };
  if (p.mood === "petted" || p.mood === "eat") {
    const eats = p.mood === "eat";
    const t = p.t + dt;
    const heard: PetSound[] = [];
    if (eats) {
      BITE_AT.forEach((at) => {
        if (p.t < at && t >= at) heard.push("crunch");
      });
    }
    (eats ? EAT_HEART_AT : HEART_AT).slice(0, heartsOf(still)).forEach((at) => {
      if (p.t < at && t >= at) heard.push("heart");
    });
    const to = hero ? Math.atan2(hero.x - p.x, hero.z - p.z) : p.heading;
    const heading = still ? to : turnTo(p.heading, to, TURN_RATE * dt);
    if (t < (eats ? EAT_TIME : STROKE_TIME)) return { pet: { ...p, t, heading }, heard };
    if (p.stage === 2 && hero && !still) return { pet: { ...p, mood: "follow", t: 0, heading, stay: eats ? FED_FOLLOW : FOLLOW_TIME }, heard };
    return { pet: { ...home(p), heading, stage: still ? 0 : p.stage }, heard };
  }
  if (p.mood === "refuse") {
    // it sniffs the carrot with its nose to the hero, then turns away from it
    const t = p.t + dt;
    const to = (hero ? Math.atan2(hero.x - p.x, hero.z - p.z) : p.heading) + (t < SNIFF_TIME || !hero ? 0 : REFUSE_TURN);
    const heading = still ? to : turnTo(p.heading, to, TURN_RATE * dt);
    return { pet: t < REFUSE_TIME ? { ...p, t, heading } : { ...home(p), heading }, heard: [] };
  }
  if (still) return { pet: p.moving ? { ...p, moving: false } : p, heard: [] };
  if (p.mood === "follow") {
    const t = p.t + dt;
    if (!hero || t >= p.stay || Math.abs(hero.floor - p.floor) > FLOOR_GAP) return { pet: { ...home(p), stage: 0, memory: 0 }, heard: [] };
    const dx = hero.x - p.x;
    const dz = hero.z - p.z;
    const far = Math.hypot(dx, dz);
    if (far > FOLLOW_LOST) return { pet: { ...home(p), stage: 0, memory: 0 }, heard: [] };
    const heading = turnTo(p.heading, Math.atan2(dx, dz), TURN_RATE * dt);
    if (far <= FOLLOW_GAP + FOLLOW_SLACK) return { pet: { ...p, t, heading, moving: false }, heard: [] };
    const reach = Math.min(far - FOLLOW_GAP, FOLLOW_SPEED[p.kind] * dt);
    const phase = p.phase + dt * CYCLE[p.kind];
    // ground it may not stand on (water, a yard, a doorway) is gone round: it slides along the edge, the longer way first; where it cannot, it waits and looks after the hero
    const ways: readonly (readonly [number, number])[] = Math.abs(dx) >= Math.abs(dz) ? [[dx / far, dz / far], [Math.sign(dx), 0], [0, Math.sign(dz)]] : [[dx / far, dz / far], [0, Math.sign(dz)], [Math.sign(dx), 0]];
    for (const [wx, wz] of ways) {
      const x = p.x + wx * reach;
      const z = p.z + wz * reach;
      if ((wx !== 0 || wz !== 0) && free(x, z, p.floor)) return { pet: { ...p, t, x, z, tx: x, tz: z, heading, phase, moving: true }, heard: [] };
    }
    return { pet: { ...p, t, heading, moving: false }, heard: [] };
  }
  return { pet: roam(p, dt, rng, free), heard: [] };
}

/* ---------- how it is drawn at a moment ---------- */

export type PetPose = {
  /** how high it is off its ground, and how it is squashed (1 is as it is) */
  lift: number;
  squash: number;
  /** it leans forward (a rabbit that grazes) or back (one that stands tall), in radians; and how far it is rolled onto its back */
  pitch: number;
  roll: number;
  /** the back arched, the tail up, the ears laid back: 0 none to 1 whole (a little over 1 as it overshoots) */
  arch: number;
  tail: number;
  ears: number;
  eyesShut: boolean;
  /** the nose is this much off its place (a twitch), the hind foot this much lifted (a thump), the head this much down (a wash) */
  nose: number;
  thump: number;
  nod: number;
  /** the swing of the legs, in radians: of a walk, or of paws in the air */
  swing: number;
  /** the sway of the tail from side to side */
  sway: number;
};

/** the back arches in this long, and a pose is let go of over this long at the end of a stroke */
const ARCH_IN = 0.25;
const RELEASE = 0.35;
const ROLL_IN = 0.5;
const TALL_IN = 0.3;
const SETTLE = 0.35;
/** the overshoot of a thing that comes in with weight (the curve "back out") */
const BACK = 1.70158;
const HOP_HEIGHT: Record<PetKind, number> = { bunny: 0.35, cat: 0.04 };
const LEG_SWING = 0.75;
const PAWS_RATE = 9;
const PAWS_SWING = 0.5;
const PURR_RATE = 38;
const PURR = 0.012;
const NOSE_RATE = 26;
const NOSE = 0.02;
const NOSE_IDLE = 0.008;
/** the thump of the hind foot, the squat before the hop, the hop and its landing, as moments of the stroke */
const THUMP_FROM = 0.45;
const THUMP_TO = 1.15;
const THUMP_RATE = 20;
const THUMP = 0.09;
const SQUAT_FROM = 1.2;
const JUMP_FROM = 1.42;
const JUMP_TO = 1.9;
const LAND_TO = 2.05;
const SQUAT = 0.72;
const STRETCH = 1.14;
const JUMP_HEIGHT = 0.75;
const TALL_PITCH = -0.95;
const GRAZE_PITCH = 0.5;
const NOD_RATE = 5;
const NOD = 0.1;
const WASH_DIP = 0.6;
const WASH_NOD = 0.25;
const WASH_RATE = 6;
const SWAY_RATE = { walk: 15, idle: 2.4 } as const;
const SWAY = 0.35;
/** a rabbit that eats leans back this far (less than one that stands tall: its mouth stays at the carrot); a bite is a reach of the head this far for this long, and it chews so */
const EAT_PITCH = -0.55;
const BITE = { lasts: 0.18, reach: 0.07, chew: 0.012, chewRate: 30 } as const;
/** a cat that eats: how far its head is down, how far it goes at a bite and as it chews (radians, down is over zero) */
const CAT_EATS = { down: 0.12, bite: 0.24, chew: 0.03 } as const;
/** a rabbit that sniffs reaches its head forward this far (blocks), and lays its ears back as it turns away */
const BUNNY_SNIFFS = 0.05;
/** a cat that sniffs lifts its nose this far (radians, up is below zero) and its nose goes so */
const SNIFF = { up: -0.32, nod: 0.07, rate: 22 } as const;

const clamp = (v: number): number => Math.max(0, Math.min(1, v));
/** 0 to 1 with a little overshoot before it settles */
const backOut = (u: number): number => {
  const v = clamp(u) - 1;
  return 1 + (BACK + 1) * v * v * v + BACK * v * v;
};

const REST_POSE: PetPose = { lift: 0, squash: 1, pitch: 0, roll: 0, arch: 0, tail: 0, ears: 0, eyesShut: false, nose: 0, thump: 0, nod: 0, swing: 0, sway: 0 };

/** how an animal is drawn now. with less motion it stands in its quiet pose: stroked, its eyes are shut and its tail is up, and nothing else of it moves */
export function poseOf(p: Pet, time: number, still: boolean): PetPose {
  if (p.mood === "eat") {
    // with less motion it sits and the carrot at its mouth grows shorter; its eyes shut when it is eaten
    if (still) return { ...REST_POSE, eyesShut: p.t >= EAT_HOP.from };
    // up on its hind feet to the carrot; a quick reach of the head at each bite, and it chews between them; then down and a hop for joy
    const up = backOut(p.t / TALL_IN) * clamp((EAT_HOP.from - p.t) / RELEASE);
    const chews = p.t >= BITE_AT[0] && p.t < EAT_HOP.from;
    const bite = BITE_AT.reduce((most, at) => (p.t >= at && p.t < at + BITE.lasts ? Math.sin(((p.t - at) / BITE.lasts) * Math.PI) * BITE.reach : most), 0);
    const hop = p.t >= EAT_HOP.from && p.t < EAT_HOP.to ? Math.sin(((p.t - EAT_HOP.from) / (EAT_HOP.to - EAT_HOP.from)) * Math.PI) : 0;
    // a cat stays on its four feet: its head goes down over the fish and jerks at each bite, its tail stands up for joy
    if (p.kind === "cat") {
      const joy = backOut((p.t - EAT_HOP.from) / ARCH_IN);
      return { ...REST_POSE, nod: CAT_EATS.down * up + (bite / BITE.reach) * CAT_EATS.bite + (chews ? Math.sin(p.t * BITE.chewRate) * CAT_EATS.chew : 0), lift: hop * EAT_HOP.height, squash: 1 + (STRETCH - 1) * hop, tail: p.t >= EAT_HOP.from ? joy : 0, sway: Math.sin(p.t * SWAY_RATE.idle * 2) * SWAY, eyesShut: chews || p.t >= EAT_HOP.from };
    }
    return { ...REST_POSE, pitch: EAT_PITCH * up, nose: Math.sin(p.t * NOSE_RATE) * NOSE, nod: bite + (chews ? Math.sin(p.t * BITE.chewRate) * BITE.chew : 0), lift: hop * EAT_HOP.height, squash: 1 + (STRETCH - 1) * hop, ears: hop / 2, eyesShut: p.t >= EAT_HOP.from };
  }
  if (p.mood === "refuse") {
    const away = p.t >= SNIFF_TIME;
    if (still) return { ...REST_POSE, eyesShut: away, tail: away ? 1 : 0 };
    if (p.kind === "bunny") {
      // its head comes forward to the fish and its nose goes fast; then its ears lie back
      if (!away) return { ...REST_POSE, nod: BUNNY_SNIFFS * clamp(p.t / ARCH_IN), nose: Math.sin(p.t * NOSE_RATE) * NOSE };
      return { ...REST_POSE, ears: backOut((p.t - SNIFF_TIME) / ARCH_IN) * clamp((REFUSE_TIME - p.t) / RELEASE), eyesShut: true };
    }
    // its nose goes up to the carrot and sniffs; then the nose stays up, the eyes shut and the tail stands and flicks
    if (!away) return { ...REST_POSE, nod: (SNIFF.up + Math.sin(p.t * SNIFF.rate) * SNIFF.nod) * clamp(p.t / ARCH_IN) };
    const proud = backOut((p.t - SNIFF_TIME) / ARCH_IN) * clamp((REFUSE_TIME - p.t) / RELEASE);
    return { ...REST_POSE, nod: SNIFF.up * proud, tail: proud, eyesShut: true, sway: Math.sin(p.t * SWAY_RATE.walk) * SWAY * clamp(proud) };
  }
  if (p.mood === "petted") {
    if (still) return { ...REST_POSE, eyesShut: true, tail: p.kind === "cat" ? 1 : 0 };
    const out = clamp((STROKE_TIME - p.t) / RELEASE);
    if (p.kind === "cat") {
      if (p.stage === 2) {
        // onto its back, paws in the air
        const roll = backOut(p.t / ROLL_IN) * out;
        return { ...REST_POSE, roll, eyesShut: true, swing: Math.sin(p.t * PAWS_RATE) * PAWS_SWING * clamp(roll), sway: Math.sin(p.t * SWAY_RATE.idle * 2) * SWAY * clamp(roll), lift: Math.sin(p.t * PURR_RATE) * PURR };
      }
      const arch = backOut(p.t / ARCH_IN) * out;
      return { ...REST_POSE, arch, tail: arch, eyesShut: arch > 1 / 2, lift: Math.sin(p.t * PURR_RATE) * PURR * clamp(arch) };
    }
    const nose = Math.sin(p.t * NOSE_RATE) * NOSE;
    if (p.stage === 2) {
      // up on its hind feet, tall as a post, ears straight
      const tall = backOut(p.t / TALL_IN) * out;
      return { ...REST_POSE, pitch: TALL_PITCH * tall, nose, eyesShut: tall > 1 / 2 };
    }
    const ears = backOut(p.t / ARCH_IN) * out;
    const thump = p.t > THUMP_FROM && p.t < THUMP_TO ? Math.abs(Math.sin((p.t - THUMP_FROM) * THUMP_RATE)) * THUMP : 0;
    let lift = 0;
    let squash = 1;
    if (p.t >= SQUAT_FROM && p.t < JUMP_FROM) squash = 1 - (1 - SQUAT) * Math.sin((clamp((p.t - SQUAT_FROM) / (JUMP_FROM - SQUAT_FROM)) * Math.PI) / 2);
    else if (p.t >= JUMP_FROM && p.t < JUMP_TO) {
      const u = (p.t - JUMP_FROM) / (JUMP_TO - JUMP_FROM);
      lift = Math.sin(u * Math.PI) * JUMP_HEIGHT;
      squash = 1 + (STRETCH - 1) * Math.sin(u * Math.PI);
    } else if (p.t >= JUMP_TO && p.t < LAND_TO) squash = 1 - (1 - SQUAT) * Math.sin(((p.t - JUMP_TO) / (LAND_TO - JUMP_TO)) * Math.PI) / 2;
    return { ...REST_POSE, ears, nose, thump, lift, squash, eyesShut: ears > 1 / 2 };
  }
  if (still) return REST_POSE;
  if (p.moving) return { ...REST_POSE, lift: Math.abs(Math.sin(p.phase)) * HOP_HEIGHT[p.kind], swing: Math.sin(p.phase) * LEG_SWING, sway: Math.sin(time * SWAY_RATE.walk) * SWAY, ears: p.kind === "bunny" && p.mood === "follow" ? 1 / 2 : 0 };
  const sway = Math.sin(time * SWAY_RATE.idle + p.id) * SWAY;
  if (p.mood === "follow") return { ...REST_POSE, sway, tail: p.kind === "cat" ? 1 : 0, nose: Math.sin(time * NOSE_RATE) * NOSE_IDLE };
  // resting: it settles into the thing it does and out of it
  const ease = clamp(Math.min((p.restFull - p.rest) / SETTLE, p.rest / SETTLE));
  const nose = p.kind === "bunny" ? Math.sin(time * NOSE_RATE + p.id) * NOSE_IDLE : 0;
  if (p.idle === "graze") return { ...REST_POSE, sway, nose, pitch: (GRAZE_PITCH + Math.sin(time * NOD_RATE) * NOD) * ease };
  if (p.idle === "tall") return { ...REST_POSE, sway, nose, pitch: TALL_PITCH * ease };
  if (p.idle === "wash") return { ...REST_POSE, sway, nod: (WASH_DIP + Math.sin(time * WASH_RATE) * WASH_NOD) * ease };
  return { ...REST_POSE, sway, nose };
}

export type HeartAt = { /** how high over the animal's head, how far aside, how big (1 whole, 0 gone), and how it leans as it sways (radians) */ rise: number; aside: number; size: number; lean: number };

const HEART_POP = 0.12;
const HEART_DRIFT = 0.14;
const HEART_DRIFT_RATE = 5;
const HEART_APART = 0.32;
const HEART_LEAN = 0.22;

/** the hearts that rise over a stroked animal now: each pops in, rises `HEART_RISE` and melts away in `HEART_LIFE` */
export function heartsAt(p: Pet, still: boolean): HeartAt[] {
  if (p.mood !== "petted" && p.mood !== "eat") return [];
  return heartsFrom(p.t, p.mood === "eat" ? EAT_HEART_AT : HEART_AT, still);
}

/** the hearts that are in the air `t` seconds into a joy whose hearts begin at the moments `from` (a stroke, a carrot eaten; the dragon's too) */
export function heartsFrom(t: number, from: readonly number[], still: boolean): HeartAt[] {
  const out: HeartAt[] = [];
  const count = heartsOf(still);
  from.slice(0, count).forEach((begins, k) => {
    const age = t - begins;
    if (age < 0 || age > HEART_LIFE) return;
    const u = age / HEART_LIFE;
    out.push({ rise: u * HEART_RISE, aside: count === 1 ? 0 : (k - (count - 1) / 2) * HEART_APART + Math.sin(age * HEART_DRIFT_RATE + k) * HEART_DRIFT, size: clamp(age / HEART_POP) * (1 - u * u), lean: still ? 0 : Math.sin(age * HEART_DRIFT_RATE + k) * HEART_LEAN });
  });
  return out;
}
