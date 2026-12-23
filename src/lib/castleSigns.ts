import { CASTLE_AT, CASTLE_HALF, GATE_OFFSET_Z, toWorld } from "@/castle/outer/place";
import { SIGN } from "@/castle/outer/site/data";
import type { Progress } from "@/lessons/engine";
import { HOUSE_WHICH, PLOTS, layoutOf, siteSizeOf, type HouseWhich } from "@/lessons/topics/plots";
import { SIGN_OUT } from "@/world/vocabulary";
import { CAMP_SPOTS } from "./campYard";
import { SANDBOX_SIGN } from "./sandboxYard";
import { BOARD_REACH } from "./villageHouse";
import { BUILD_PLOTS, TRAINING_HOUSES, boardOf, groundOfHouse, inRect } from "./villageMap";

/**
 * the signs of the world the hero can come up to in the walk (the signs on posts): the sign in front of each site of the village, whose task builds the house of that site, and the sign of
 * the castle, whose task builds the next step of the castle. the places are the ones the pictures are drawn at: a site's sign stands in front of its plot (world/vocabulary.ts), the castle's
 * in the middle of the future hall (castle/outer/site/data.ts). the castle's sign goes when the hall is built, so the castle is also asked for on the road in front of its gate.
 */
export type WorldSign =
  | { kind: "castle"; id: string; x: number; z: number; reach: number }
  | { kind: "house"; id: string; plot: string; which: HouseWhich; x: number; z: number; reach: number }
  | { kind: "camp"; id: `camp.${CampStation}`; station: CampStation; x: number; z: number; reach: number }
  /** the board inside a house of a training round the square: its page of the training (/topics/<topic>/lesson) */
  | { kind: "lesson"; id: string; topic: string; x: number; z: number; reach: number }
  /** the sign of the sandbox by the plots of sand: the page of the sandbox */
  | { kind: "sandbox"; id: "sandbox"; x: number; z: number; reach: number };

/** the address a sign leads out of the game to, as the router is told it */
export type SignPage =
  | { to: "/topics/$topic/lesson"; params: { topic: string } }
  | { to: "/topics/$topic/house/$which"; params: { topic: string; which: HouseWhich } }
  | { to: "/sandbox" };

/**
 * the address a sign leads out of the game to, for the signs that open a page of their own (a training, a house, the sandbox); null for the others (the castle, the camp). a site of the
 * village opens the page of its house, the very page the top view and the topic open (the owner, 23.12.2026: they are links to one action, building the house), and its way back returns to
 * the place in the game the child came from. a plot whose houses are not described yet opens the same page, which says so
 */
export function pageOf(sign: WorldSign): SignPage | null {
  if (sign.kind === "lesson") return { to: "/topics/$topic/lesson", params: { topic: sign.topic } };
  if (sign.kind === "house") {
    const plot = PLOTS.find((p) => p.id === sign.plot);
    return plot ? { to: "/topics/$topic/house/$which", params: { topic: plot.houses, which: sign.which } } : null;
  }
  return sign.kind === "sandbox" ? { to: "/sandbox" } : null;
}

/**
 * the places of the training camp the hero walks up to (docs/KIDS-TRAINING.md, 1.3): the board by the gate, which opens the window that chooses a training; the building plot, which begins
 * the building training at once; the trough of the feeding and the dummies of the battles, which are not open yet
 */
export const CAMP_STATIONS = ["board", "build", "feed", "battle"] as const;
export type CampStation = (typeof CAMP_STATIONS)[number];
/** the trainings of the camp that can be played now; the others are shown closed, with "soon" */
export const CAMP_OPEN: readonly CampStation[] = ["board", "build"];

/** how near the hero stands to a sign to read it, in blocks: by a sign of a site, by the sign of the castle (it is large), on the road at the gate, at a place of the camp */
export const SIGN_REACH = { house: 2.6, castle: 4.5, gate: 5, camp: 2.6, sandbox: 2.6 } as const;
/** how far south of the gate the place on the road is where the castle is asked for (past the moat) */
const GATE_ROAD = 13;

export function signsOf(progress: Progress): WorldSign[] {
  const layout = layoutOf(siteSizeOf(progress));
  const signs: WorldSign[] = [];
  PLOTS.forEach((plot, row) => {
    for (const which of HOUSE_WHICH) {
      const [x, z] = layout.site(row, which);
      signs.push({ kind: "house", id: `house.${plot.id}.${which}`, plot: plot.id, which, x, z: z + layout.size[1] / 2 + SIGN_OUT, reach: SIGN_REACH.house });
    }
  });
  const [sx, sz] = toWorld(SIGN.at[0], SIGN.at[1]);
  signs.push({ kind: "castle", id: "castle.sign", x: sx, z: sz, reach: SIGN_REACH.castle });
  const [gx, gz] = toWorld(0, GATE_OFFSET_Z + GATE_ROAD);
  signs.push({ kind: "castle", id: "castle.gate", x: gx, z: gz, reach: SIGN_REACH.gate });
  for (const station of CAMP_STATIONS) {
    const [x, z] = CAMP_SPOTS[station];
    signs.push({ kind: "camp", id: `camp.${station}`, station, x, z, reach: SIGN_REACH.camp });
  }
  for (const house of TRAINING_HOUSES) {
    const [x, z] = boardOf(house);
    signs.push({ kind: "lesson", id: `lesson.${house.topic}`, topic: house.topic, x, z, reach: BOARD_REACH });
  }
  signs.push({ kind: "sandbox", id: "sandbox", x: SANDBOX_SIGN[0], z: SANDBOX_SIGN[1], reach: SIGN_REACH.sandbox });
  return signs;
}

/** how far round a site of the village a press in the view from above still means that site, in blocks */
const SITE_ROUND = 1.5;

/**
 * what a press on the ground means in the view from above: the site of the village the point lies on (its house is built there, or stands there already), or the castle when the point
 * lies on the ground of the castle; null for any other ground
 */
export function spotAt(progress: Progress, x: number, z: number): WorldSign | null {
  const signs = signsOf(progress);
  const layout = layoutOf(siteSizeOf(progress));
  let row = 0;
  for (const plot of PLOTS) {
    for (const which of HOUSE_WHICH) {
      const [sx, sz] = layout.site(row, which);
      if (Math.abs(x - sx) <= layout.size[0] / 2 + SITE_ROUND && Math.abs(z - sz) <= layout.size[1] / 2 + SITE_ROUND) return signs.find((sign) => sign.id === `house.${plot.id}.${which}`) ?? null;
    }
    row += 1;
  }
  if (Math.abs(x - CASTLE_AT.x) <= CASTLE_HALF.x && Math.abs(z - CASTLE_AT.z) <= CASTLE_HALF.z) return castleSpot(signs);
  // a house of a training round the square (its roof and its porch): its page; a plot of sand, or the sign by them: the sandbox
  const training = TRAINING_HOUSES.find((house) => inRect(groundOfHouse(house), x, z));
  if (training) return signs.find((sign) => sign.kind === "lesson" && sign.topic === training.topic) ?? null;
  const sand = BUILD_PLOTS.some((p) => x >= p.x[0] - SITE_ROUND && x <= p.x[1] + SITE_ROUND && z >= p.z[0] - SITE_ROUND && z <= p.z[1] + SITE_ROUND);
  if (sand || Math.hypot(x - SANDBOX_SIGN[0], z - SANDBOX_SIGN[1]) <= SITE_ROUND) return signs.find((sign) => sign.kind === "sandbox") ?? null;
  return null;
}

/** the castle as a thing to build: the sign of the castle */
export const castleSpot = (signs: readonly WorldSign[]): WorldSign | null => signs.find((sign) => sign.id === "castle.sign") ?? null;

/**
 * how much the sign of a site must be ahead of the look to be the one the hero is at (the cosine of the most angle between the look and the way to the sign, 60 degrees): a hero by the
 * sign that looks at the house, its door or the road is not at the sign (the owner's word of 23.12.2026: the key of action does what the hero faces)
 */
const SITE_SIGN_AHEAD = 0.5;
/** nearer than this the sign of a site is the hero's whatever way it looks: it stands at the post */
const SITE_SIGN_CLOSE = 0.8;

/**
 * the sign the hero stands at: the nearest one within its reach, or none. `yaw` is the way the hero looks (the walk's yaw: it looks along (sin, cos) of it); with it, the sign of a site
 * counts only when the hero looks at it
 */
export function signNear(signs: readonly WorldSign[], x: number, z: number, yaw?: number): WorldSign | null {
  let best: WorldSign | null = null;
  let least = Infinity;
  for (const sign of signs) {
    const far = Math.hypot(sign.x - x, sign.z - z);
    const ahead = yaw === undefined || sign.kind !== "house" || far <= SITE_SIGN_CLOSE || ((sign.x - x) * Math.sin(yaw) + (sign.z - z) * Math.cos(yaw)) / far >= SITE_SIGN_AHEAD;
    if (far <= sign.reach && far < least && ahead) {
      best = sign;
      least = far;
    }
  }
  return best;
}
