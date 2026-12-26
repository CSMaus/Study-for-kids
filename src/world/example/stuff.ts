import type { BlockKind } from "@/world/blocks";
import * as P from "@/world/palette";
import { TONE_COLOUR } from "./palette";
import type { Tone } from "./scene";

/**
 * what the blocks of a number are made of (.local/sandbox/blocks-by-way.md, the decision of 27.12.2026). the stuff is chosen by the tone of a thing (whose number it is:
 * `a` the first, `b` the second, `c`, `take`, the tens and the hundreds of nobody), and the ways of showing are not changed: the same layouts, the same steps. each
 * action has its set, and a way may have a set of its own; this table is the one place where it is said
 */
export type Stuff = { readonly kind: BlockKind; readonly sort: number };
type StuffSet = Partial<Record<Tone, Stuff>>;

const AMBER: Stuff = { kind: "amber", sort: 0 };
/** the amber of what is left over: it glows more quietly, and its number is dark */
const AMBER_QUIET: Stuff = { kind: "amber", sort: 1 };
const MOON: Stuff = { kind: "moon", sort: 0 };
const SANDSTONE: Stuff = { kind: "stone", sort: 0 };
const SLATE: Stuff = { kind: "stone", sort: 1 };
/** the plain stone of the world: a slab of a floor or of a path that is nobody's, a post */
export const FLAGSTONE: Stuff = { kind: "stone", sort: 3 };
const ICE: Stuff = { kind: "ice", sort: 0 };
const HEAT: Stuff = { kind: "heat", sort: 0 };

/** adding is the dragon's treasure: the numbers added are sun amber and moonstone in turn, so two that stand side by side are never of one stuff */
const ADD: StuffSet = { a: AMBER, b: MOON, c: AMBER, take: MOON, ten: AMBER, hundred: AMBER, tile: FLAGSTONE };
/** subtracting is ice and heat: what there is is floes of ice (the tens and the hundreds of nobody too), what is taken is stones of heat */
const SUB: StuffSet = { a: ICE, b: HEAT, c: ICE, take: HEAT, ten: ICE, hundred: ICE, tile: FLAGSTONE };
/** multiplying is a wall of hewn stones: the rows are sandstone and slate in turn; the heart of the star is amber */
const MUL: StuffSet = { a: SANDSTONE, b: SLATE, ten: SANDSTONE, hundred: SANDSTONE, centre: AMBER, tile: FLAGSTONE };
/** dividing is a treasure dealt out: the heap and what is dealt are amber; what is left over is a quiet amber */
const DIV: StuffSet = { a: AMBER, b: AMBER, c: SLATE, take: AMBER, ten: AMBER, hundred: AMBER, rest: AMBER_QUIET, tile: FLAGSTONE };
/** the stones of a wall or of a floor: sandstone, and the second sort of a row is slate */
const DIV_STONE: StuffSet = { a: SANDSTONE, b: SANDSTONE, c: SLATE, take: SANDSTONE, ten: SANDSTONE, hundred: SANDSTONE, rest: SANDSTONE, tile: FLAGSTONE };

/** the set of an action, by the first letters of the name of its ways */
const ACTIONS: readonly (readonly [string, StuffSet])[] = [["add", ADD], ["sub", SUB], ["mul", MUL], ["div", DIV]];

/** the ways with a set of their own */
const WAYS: Readonly<Record<string, StuffSet>> = {
  // the heap is the stones of the wall from the start
  divWall: DIV_STONE,
  // the columns of the floor are sandstone and slate (amber beside slate is not wanted)
  divFloor: DIV_STONE,
  // the field of snow is not of blocks
  divSnow: {},
  // one of each stuff side by side, for a look (a check in the browser)
  sample: { a: AMBER, b: MOON, c: SANDSTONE, take: SLATE, rest: { kind: "crate", sort: 0 } },
};

/** the stuff of the blocks of a tone in a way of showing (the name of the way, as the game knows it); null is the plain coloured block */
export function stuffOfWay(way: string | null, tone: Tone): Stuff | null {
  if (way === null) return null;
  const set = WAYS[way] ?? ACTIONS.find(([start]) => way.startsWith(start))?.[1];
  return set?.[tone] ?? null;
}

/** the colour a stuff is seen as from afar: the small picture of a way, a ghost, the light in a number cut into a slab of it */
export function colourOfStuff(stuff: Stuff): number {
  if (stuff.kind === "amber") return P.BLOCK_AMBER_LIGHT;
  if (stuff.kind === "moon") return P.BLOCK_MOON;
  if (stuff.kind === "ice") return TONE_COLOUR.ice;
  if (stuff.kind === "heat") return TONE_COLOUR.fire;
  if (stuff.kind === "stone") return stuff.sort === 0 ? P.BLOCK_STONE_SAND : stuff.sort === 1 ? P.BLOCK_STONE_SLATE : stuff.sort === 2 ? P.BLOCK_STONE_GREEN : P.BLOCK_STONE_FLAG;
  return P.BLOCK_CRATE_WOOD;
}

/** the colour of a tone in a way of showing: of its stuff, else the plain colour of the tone */
export function colourOfTone(way: string | null, tone: Tone): number {
  const stuff = stuffOfWay(way, tone);
  return stuff ? colourOfStuff(stuff) : TONE_COLOUR[tone];
}
