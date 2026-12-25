import { workNow } from "../frames";
import type { SceneLight } from "./gather";
import type { TravelEvent, TravelTint } from "./link";
import type { PaceName } from "./plan";

/**
 * a passage of cubes from one picture to another that is not the same world: from the walk to the page of the sandbox, of a house, of the camp, to the view from above, from the menu into the
 * walk. the world left reads its place into blocks (or the page gives a still picture: the menu's), and hands them over here; the world that comes next takes them when it is made (`new`) or,
 * the walk, when it is there already (`walk`), and plays the whole passage on its own screen: the blocks fall apart into the whirl, it reads its own first frame, and puts it together.
 * a page asks the world shown for the reading the same way (`askDeparture`): the world that draws takes the asking in its next frame.
 */

/**
 * the blocks of a place, read from its scene (gather.ts): the numbers of their instances (engine.ts), the camera they were seen with, the middle of the place, the layers of the textures they
 * show (the world that takes them is another canvas: the textures go with them as bytes), the light of their scene and the radius they were read to
 */
export type HandSet = {
  data: Float32Array;
  count: number;
  heroes: number;
  view: Float32Array;
  proj: Float32Array;
  origin: [number, number, number];
  layers: Uint8Array;
  layerCount: number;
  light: SceneLight;
  reach: number;
};

/** a still picture of the screen left (the menu's picture): it is laid as a wall of blocks before the camera of the world that comes */
export type HandPicture = { source: CanvasImageSource; width: number; height: number };

/** which world takes the passage: the walk that is there (it says when its place is ready), or the next world made */
export type HandTo = "walk" | "new";

export type TravelBaton = {
  pace: PaceName;
  tint: TravelTint;
  seed: number;
  still: boolean;
  to: HandTo;
  /** when it was handed over (the world's clock of work), and so how long it waits */
  at: number;
  /** the world that read the blocks (it does not take them back), or null for a page's own baton */
  from: object | null;
  set: HandSet | null;
  picture: HandPicture | null;
  event?: (e: TravelEvent) => void;
  /** the next place is whole */
  done?: () => void;
};

/** a reading asked of the world shown: when its place is in blocks `then` is called (the page goes on); the passage is then played by the world that comes */
export type HandAsk = {
  pace: PaceName;
  tint: TravelTint;
  seed: number;
  still: boolean;
  to: HandTo;
  then: () => void;
  event?: (e: TravelEvent) => void;
  done?: () => void;
  /** which world is to read its place: the walk, or a world with no walk (the view from above, the menu's picture, a page's); any when not said */
  by?: "walk" | "other";
};

/** a baton not taken in this long (ms) is let go of: a page that never came does not start a passage much later */
export const HANDOFF_MOST = 5000;
/** a world made this long before the baton was handed over still counts as the next one (it was made in the same moment) */
const BORN_SLACK = 50;

const hold: { baton: TravelBaton | null; asked: HandAsk | null } = { baton: null, asked: null };

export function handOver(b: Omit<TravelBaton, "at" | "from">, from: object | null = null): void {
  hold.baton = { ...b, at: workNow(), from };
}

/** whether a baton waits for this world (a page that brings the walk brings it with no loading screen then) */
export const batonWaiting = (to: HandTo): boolean => hold.baton !== null && hold.baton.to === to && workNow() - hold.baton.at <= HANDOFF_MOST;

/** whether there is anything for a world to take: a baton or an asking */
export const handPending = (): boolean => hold.baton !== null || hold.asked !== null;

/**
 * the baton, for the world that may take it: the walk (`walk`), or another world (`new`): any shown world but the one that read the blocks (a world kept made ahead, the view from above, is
 * shown only now), or, for a page's own baton, a world made at `born` after it was handed over
 */
export function takeBaton(walk: boolean, born: number, self: object): TravelBaton | null {
  const b = hold.baton;
  if (!b) return null;
  if (workNow() - b.at > HANDOFF_MOST) {
    hold.baton = null;
    return null;
  }
  const fits = b.to === "walk" ? walk : !walk && (b.from !== null ? b.from !== self : born >= b.at - BORN_SLACK);
  if (!fits) return null;
  hold.baton = null;
  return b;
}

export function askDeparture(a: HandAsk): void {
  hold.asked = a;
}

/** the asking, for the world shown that takes it (`walk`: the world is the walk's) */
export function takeAsked(walk: boolean): HandAsk | null {
  const a = hold.asked;
  if (!a || (a.by === "walk" && !walk) || (a.by === "other" && walk)) return null;
  hold.asked = null;
  return a;
}

/** the page gives up its asking when no world took it (no world drawn): true when it was still there, and the page then goes on at once */
export function dropAsked(a: HandAsk): boolean {
  if (hold.asked !== a) return false;
  hold.asked = null;
  return true;
}
