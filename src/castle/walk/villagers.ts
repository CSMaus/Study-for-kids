import type { Free } from "@/world/pets";
import { between } from "@/world/rng";
import data from "./villagers.json";
import type { HeroLook } from "./heroBody";

/**
 * the villagers of the new look: three people with the looks of the sample (.local/look/folk.ts `HERO_LOOKS`), who live in the three houses with no training. each walks about the square,
 * stands a while, and when the child comes near it stops, turns to the child and says one short line, which stays long enough to be read. this file is what they do, with no drawing
 * (villagersView.ts): a step takes a villager and gives the next one.
 */

export type VillagerSpot = { id: string; at: readonly [number, number]; look: HeroLook };
export type VillagerLine = { id: string; when: "any" | "day" | "night" };
export const VILLAGERS = data.villagers as unknown as readonly VillagerSpot[];
export const VILLAGER_LINES = data.lines as readonly VillagerLine[];

export type Villager = {
  id: string;
  home: { x: number; z: number };
  x: number;
  z: number;
  heading: number;
  tx: number;
  tz: number;
  moving: boolean;
  /** how long it stands before it goes on, in seconds */
  rest: number;
  /** the line it says now, and how long it still says it */
  line: string | null;
  talk: number;
  /** how long it says nothing after a line */
  quiet: number;
  /** the line it said before, which it does not say twice running */
  said: string | null;
};

export type Near = { x: number; z: number };

export const VILLAGER_SPEED = 1.5;
/** the width of a villager's body, and the room between it and the hero, and between it and an animal */
export const VILLAGER_RADIUS = 0.34;
export const HERO_GAP = 1.15;
export const PET_GAP = 0.95;
/** where the child is heard from, and how near it is for the villager to stand and look at it */
const TALK_NEAR = 3.4;
const LOOK_NEAR = 2;
export const TALK_TIME = 7;
export const QUIET_TIME = 22;
const TURN_RATE = 5;
const ARRIVED = 0.12;
const REST = { from: 2, to: 6 } as const;
const REACH = 6;
const LEG = 2;
const TRIES = 24;
const PROBE = 0.4;
const DARK = 0.5;
const HOME_RING = 0.5;
const HOME_TURNS = 8;
const HOME_RINGS = 10;

function turnTo(from: number, to: number, most: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, gap));
}

/** the way from one point to another is open all along */
function open(x: number, z: number, tx: number, tz: number, free: Free): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(tx - x, tz - z) / PROBE));
  for (let k = 1; k <= n; k++) if (!free(x + ((tx - x) * k) / n, z + ((tz - z) * k) / n, 0)) return false;
  return true;
}

/** the free point nearest a place: the place itself, or on a ring round it */
function freeBy(x: number, z: number, free: Free): readonly [number, number] {
  if (free(x, z, 0)) return [x, z];
  for (let ring = 1; ring <= HOME_RINGS; ring++)
    for (let k = 0; k < HOME_TURNS; k++) {
      const turn = (k / HOME_TURNS) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(turn) * ring * HOME_RING, z + Math.cos(turn) * ring * HOME_RING];
      if (free(px, pz, 0)) return [px, pz];
    }
  return [x, z];
}

export function spawnVillagers(spots: readonly VillagerSpot[], rng: () => number, free: Free): Villager[] {
  return spots.map(({ id, at }) => {
    const [x, z] = freeBy(at[0], at[1], free);
    return { id, home: { x, z }, x, z, heading: between(rng, -Math.PI, Math.PI), tx: x, tz: z, moving: false, rest: between(rng, 0, REST.from), line: null, talk: 0, quiet: 0, said: null };
  });
}

/** how many lines said by any of them are not said again: fewer than there are for any hour */
export const REMEMBERED = 5;
/** a line for this hour that neither it nor the others (`spoken`) said just before */
export function pickLine(v: Villager, night: number, rng: () => number, spoken: readonly string[] = []): string {
  const hour = night > DARK ? "night" : "day";
  const fit = VILLAGER_LINES.filter((l) => l.id !== v.said && !spoken.includes(l.id) && (l.when === "any" || l.when === hour));
  return fit[Math.min(fit.length - 1, Math.floor(rng() * fit.length))].id;
}

/** `hushed`: another villager speaks now, so this one does not begin. `still`: less motion, it stands where it is and turns at once */
export function stepVillager(v: Villager, dt: number, hero: Near | null, night: number, rng: () => number, free: Free, hushed = false, still = false, spoken: readonly string[] = []): Villager {
  const far = hero ? Math.hypot(hero.x - v.x, hero.z - v.z) : Infinity;
  const quiet = Math.max(0, v.quiet - dt);
  const talk = Math.max(0, v.talk - dt);
  if (v.line === null && quiet === 0 && !hushed && far < TALK_NEAR) {
    const line = pickLine(v, night, rng, spoken);
    return { ...v, line, said: line, talk: TALK_TIME, quiet: 0, moving: false, tx: v.x, tz: v.z, rest: REST.from };
  }
  const ended = v.line !== null && talk === 0;
  const next: Villager = { ...v, quiet: ended ? QUIET_TIME : quiet, talk, line: ended ? null : v.line };
  if (hero && (next.line !== null || far < LOOK_NEAR)) {
    const to = Math.atan2(hero.x - v.x, hero.z - v.z);
    return { ...next, moving: false, tx: v.x, tz: v.z, heading: still ? to : turnTo(v.heading, to, TURN_RATE * dt) };
  }
  if (still) return { ...next, moving: false };
  const [dx, dz] = [v.tx - v.x, v.tz - v.z];
  const left = Math.hypot(dx, dz);
  if (left < ARRIVED) {
    const rest = v.rest - dt;
    if (rest > 0) return { ...next, rest, moving: false };
    for (let n = 0; n < TRIES; n++) {
      const [x, z] = [v.home.x + between(rng, -REACH, REACH), v.home.z + between(rng, -REACH, REACH)];
      if (Math.hypot(x - v.x, z - v.z) >= LEG && open(v.x, v.z, x, z, free)) return { ...next, tx: x, tz: z, rest: between(rng, REST.from, REST.to), moving: false };
    }
    return { ...next, rest: REST.from, moving: false };
  }
  const heading = turnTo(v.heading, Math.atan2(dx, dz), TURN_RATE * dt);
  const step = Math.min(left, VILLAGER_SPEED * dt);
  const [x, z] = [v.x + (dx / left) * step, v.z + (dz / left) * step];
  // something came into its way (an animal, another villager, the child): it stands and then chooses another way
  if (!free(x, z, 0)) return { ...next, heading, moving: false, tx: v.x, tz: v.z, rest: REST.from };
  return { ...next, x, z, heading, moving: true };
}
