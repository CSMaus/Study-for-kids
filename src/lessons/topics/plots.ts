import { builtHouses, occasionKey } from "@/lessons/engine";
import type { Progress } from "@/lessons/engine";
import { topicOf } from "@/lessons/topics";
import { SIGN_BOARD_SIZE, SIGN_POST } from "@/world/solids";
import { COATS, GROUND_TOP, KERB_WIDTH, PILE_START, SIGN_HEIGHT, SIGN_OUT, extentOf, plotAnchor } from "@/world/vocabulary";
import type { Anchor, Picture, Vec2, Vec3, Word } from "@/world/vocabulary";
import { houseFinale as addsubFinale, houseParts as addsubParts, houseSize as addsubSize } from "./house-addsub";
import { houseFinale as divFinale, houseParts as divParts, houseSize as divSize } from "./house-div";
import { houseFinale as multFinale, houseParts as multParts, houseSize as multSize } from "./house-mult";

/**
 * the plots of the village (docs/story-pack-k1/41-village.md): the ground of the themes the child can go to. a plot
 * is a name in the address (/topics/<plot>), the lessons that stand on it, and the topic whose two houses are built
 * on it. a plot has two sites, one for each house: a built house stands on its site as the house of its lesson was
 * built, with all its yard, and a site not built yet is marked and empty. the plots after the last theme are lawns that
 * wait for one. the village and the page of a theme read this list and the progress of the engine, and nothing else.
 */

export type HouseWhich = "a" | "b";
export const HOUSE_WHICH: readonly HouseWhich[] = ["a", "b"];

/**
 * the finished house of a topic, as the topic of the houses gives it (`houseParts` of its folder): every part standing.
 * `examples` are the names of the examples the lesson was made of, when it was made of a list (a link of homework, or
 * the record of a lesson the account of the device weighed); a topic whose house depends on its examples takes them,
 * and one whose house depends on the seed alone does not look at them
 */
export type HouseParts = (which: HouseWhich, seed: number, examples?: readonly string[]) => Picture;

export type Plot = {
  /** the name in the address and the id of the plot in the world */
  readonly id: string;
  /** the topics of the registry whose lessons are on the plot, in the order of the lessons; an address of any of them shows this plot */
  readonly lessons: readonly string[];
  /** the topic whose houses are built on the plot */
  readonly houses: string;
  /** the finished house of the topic by day, with no cat and no night; null for a topic whose houses are not described yet */
  readonly parts: HouseParts | null;
  /** the finished house with the cat of the reward, which is what the village shows at night; the house is the same as `parts` */
  readonly finale: HouseParts | null;
  /** the ground the biggest house of the topic takes with all its yard, as the topic of the houses says it (`houseSize`): whole blocks, without the room round the yard inside the rim of the site (`siteOf` adds it) */
  readonly size: (which: HouseWhich) => Vec2;
};

export const PLOTS: readonly Plot[] = [
  { id: "addition", lessons: ["addition", "subtraction"], houses: "addition", parts: addsubParts, finale: addsubFinale, size: (which) => addsubSize(which) },
  { id: "multiplication", lessons: ["multiplication"], houses: "multiplication", parts: multParts, finale: multFinale, size: (which) => multSize(which) },
  // added on 28.12.2026 at the end of the list, so the plots before it keep their rows and their sites (a record of before has no house of division)
  { id: "division", lessons: ["division"], houses: "division", parts: divParts, finale: divFinale, size: (which) => divSize(which) },
];

/** the plot an address names: by its own name or by the name of one of its lessons; null when the village has no such plot */
export function plotOf(name: string): Plot | null {
  return PLOTS.find((plot) => plot.id === name || plot.lessons.includes(name)) ?? null;
}

// ---------------------------------------------------------------------------------------------------- the ground

/** the room round the yard of a house inside the rim of its site, and between sites: along a row, and from one row to the next (where the signs stand) */
export const YARD_PAD = KERB_WIDTH + 0.2;
export const SITE_GAP = 1;
export const ROW_GAP = 2;
/** the width of a lawn that waits for a theme */
export const LAWN_WIDTH = 6;
/**
 * the square in the middle of the village (the owner's decisions of 22.12.2026): its middle and how many cells its tiles reach from it each way (x, z). the houses of the trainings and of
 * the villagers stand round it with their doors on it (src/lib/villageMap.ts), and the roads of the village go out of it
 */
export const VILLAGE_SQUARE = { x: 0, z: 11, half: [11, 8] as const } as const;
/** the middle of the village across the picture: the square */
export const VILLAGE_Z = VILLAGE_SQUARE.z;
/** the size of a site when no house says what it needs */
export const SITE_LEAST: Vec2 = [5, 5];

/**
 * where the site of each house of the village stands (src/lib/villageMap.ts draws the village round them): by the plot's row and the house, the side of the square it is on (-1 west, 1
 * east), how far from the middle of the village across its inner edge is, and where its front is (the edge with the sign, to the south, `z` of the scene). the sites stand west and east
 * of the houses round the square (22.12.2026, when the houses of the trainings and of the villagers were set round it, and set wider apart round a bigger square): those of the first plot
 * to the north-west and the north-east, their fronts on the roads of the west and the east, those of the second to the south-west and the south-east, their fronts toward the lane of
 * the south. a site grows away from the middle (west or east) and back from its front (north), so its sign stays by its road whatever its size
 */
export const SITE_PLACES: readonly Readonly<Record<HouseWhich, { side: -1 | 1; inner: number; front: number }>>[] = [
  { a: { side: -1, inner: 25, front: 16.5 }, b: { side: 1, inner: 25, front: 16.5 } },
  { a: { side: -1, inner: 25, front: 32.5 }, b: { side: 1, inner: 25, front: 32.5 } },
  // division (28.12.2026): south of the lane, west and east of the plots of sand, their fronts on the far lane (src/lib/villageMap.ts, ROADS)
  { a: { side: -1, inner: 26, front: 58.5 }, b: { side: 1, inner: 26, front: 58.5 } },
];
/**
 * the rows that have a lawn beside their first site: the two the village had when the lawns were laid. a row added later has none (its ground is taken), and the lawns keep
 * their places and their names
 */
export const LAWN_ROWS = 2;
/** the number the first lawn has in its name: the lawns were named after the two plots of then, the third plot of the village and the fourth, and keep those names */
const LAWN_FIRST = 3;
/** a plot beyond those placed (a topic to come) stands south of the building plots of the village, a row of sites deeper each */
const BEYOND_FRONT = 76;

/** the id of the lawn of a row: `lawn-3` and `lawn-4`, the names they had from the first, whatever plots came after */
export const lawnId = (row: number): string => `lawn-${LAWN_FIRST + row}`;

const round = (n: number): number => Math.round(n * 1e6) / 1e6;

/** the ground that a picture of a house takes with all that is named in it (walls, roof, garden, path, fence, lamps, the cat), whole blocks, with the room inside the rim; null when it names nothing */
export function yardSize(house: Picture): Vec2 | null {
  const box = extentOf(house);
  if (!box) return null;
  return [Math.ceil(round(box.x[1] - box.x[0] + 2 * YARD_PAD)), Math.ceil(round(box.z[1] - box.z[0] + 2 * YARD_PAD))];
}

/** where the sites and the lawns of the village stand for a size of site: each site in its own part of the village (`SITE_PLACES`), and the lawn of a plot beside its first site, further out */
export type Layout = {
  readonly size: Vec2;
  readonly lawnSize: Vec2;
  readonly site: (row: number, which: HouseWhich) => Vec2;
  readonly lawn: (row: number) => Vec2;
};

export function layoutOf(size: Vec2): Layout {
  const [w, d] = size;
  const placeOf = (row: number, which: HouseWhich) => {
    const known = SITE_PLACES[row]?.[which];
    if (known) return known;
    const last = SITE_PLACES[SITE_PLACES.length - 1][which];
    return { ...last, front: BEYOND_FRONT + (row - SITE_PLACES.length) * (d + ROW_GAP) };
  };
  const site = (row: number, which: HouseWhich): Vec2 => {
    const p = placeOf(row, which);
    return [p.side * (p.inner + w / 2), p.front - d / 2];
  };
  return {
    size,
    lawnSize: [LAWN_WIDTH, d],
    site,
    lawn: (row) => {
      const p = placeOf(row, "a");
      return [p.side * (p.inner + w + SITE_GAP + LAWN_WIDTH / 2), site(row, "a")[1]];
    },
  };
}

// ---------------------------------------------------------------------------------------------------- what was built

/** a house that was built: which of the two, the seed of its tasks, and the examples it was made of when the record has them: they make its parts */
export type Built = { readonly which: HouseWhich; readonly seed: number; readonly examples?: readonly string[] };

// the key of a house: its topic, the house, and the seed or the code of its examples after a question mark when the address had one
const HOUSE_KEY = /^([^/?]+)\/house\/(a|b)(?:\?[A-Za-z0-9_-]+)?$/;

/** the houses of a plot that were built, each house once: the last of the record when it was built twice, from any of the topics of the plot */
export function builtOf(progress: Progress, plot: Plot): Built[] {
  const names = new Set([plot.houses, ...plot.lessons]);
  const found = new Map<HouseWhich, Built>();
  for (const key of builtHouses(progress)) {
    const match = HOUSE_KEY.exec(key);
    if (!match || !names.has(match[1])) continue;
    const done = progress.done[key];
    const examples = done.examples?.map((example) => example.key);
    found.set(match[2] as HouseWhich, { which: match[2] as HouseWhich, seed: done.seed, ...(examples && examples.length > 0 ? { examples } : {}) });
  }
  return HOUSE_WHICH.flatMap((which) => found.get(which) ?? []);
}

/** whether the lesson of a topic was finished */
export function lessonDone(progress: Progress, topic: string): boolean {
  return occasionKey(topicOf(topic)?.lesson.id ?? `${topic}/lesson`) in progress.done;
}

/** whether a house of a plot was built */
export function houseDone(progress: Progress, plot: Plot, which: HouseWhich): boolean {
  return builtOf(progress, plot).some((built) => built.which === which);
}

/** how many houses are built in the village, which is whether it has a night to show */
export function builtCount(progress: Progress): number {
  return PLOTS.reduce((sum, plot) => sum + builtOf(progress, plot).length, 0);
}

// ---------------------------------------------------------------------------------------------------- the picture

/** the finished house of a plot with the cat of the reward, or null when its topic has none (yet) */
export type PartsOf = (plot: Plot, which: HouseWhich, seed: number, examples?: readonly string[]) => Picture | null;

/** the house of a plot as the topic gives it, with the cat; null when it gives none, or fails: a broken house leaves its site empty and the village stands */
export const housePartsOf: PartsOf = (plot, which, seed, examples) => {
  try {
    const make = plot.finale ?? plot.parts;
    return make ? make(which, seed, examples) : null;
  } catch {
    return null;
  }
};

/** a word moved by x and z, when it has a place to move */
function moved(word: Word, dx: number, dz: number): Word {
  const at = (from: Vec2 | undefined): Vec2 => [(from?.[0] ?? 0) + dx, (from?.[1] ?? 0) + dz];
  switch (word.word) {
    case "build": {
      // a house of the village stands whole at once: nothing of it grows in as it does in the picture of its building
      const { settle, ...rest } = word;
      void settle;
      return { ...rest, at: at(word.at) };
    }
    case "decor":
      // a house of the village stands whole at once, as it stood when it was built
      return { ...word, at: at(word.at), standing: true };
    case "finale":
      return { ...word, at: at(word.at) };
    case "pile":
      return { ...word, at: at(word.at ?? PILE_START) };
    case "chest":
      return { ...word, at: [word.at[0] + dx, word.at[1] + dz] };
    case "bush":
      return { ...word, at: [word.at[0] + dx, word.at[1] + dz] };
    case "painting":
      // the picture of the room hangs on its wall: it goes with the house (it stayed where the house was drawn, in the air over the middle of the village)
      return { ...word, at: [word.at[0] + dx, word.at[1], word.at[2] + dz] };
    default:
      return word;
  }
}

/**
 * the house put so that the middle of all that is named in it (walls, roof, garden, path, fence, lamps and the cat) is
 * the middle of the site, and nothing is left out: a site is as big as the yard of its house. the night and the cat of
 * the reward are kept in the words, so that a house stands in the same place by day and by night; the village leaves them
 * out by day (`villagePicture`)
 */
export function onSite(house: Picture, centre: Vec2): Picture {
  const shift = siteShift(house, centre);
  return shift ? house.map((word) => moved(word, shift[0], shift[1])) : house;
}

/** how far a house is moved onto its site: by whole cells, so its blocks stand on the cells of the village the walk and the gate of its door count in; null when it names nothing */
export function siteShift(house: Picture, centre: Vec2): Vec2 | null {
  const box = extentOf(house);
  if (!box) return null;
  return [Math.round(centre[0] - (box.x[0] + box.x[1]) / 2), Math.round(centre[1] - (box.z[0] + box.z[1]) / 2)];
}

/** the houses the child built, each by its id (`<plot>.<a|b>`) and the place of its middle cell in the village, where its own cell (0, 0) stands: for the doors of the walk */
export function builtSpots(progress: Progress, partsOf: PartsOf = housePartsOf): { id: string; at: Vec2 }[] {
  const layout = layoutOf(siteSizeOf(progress, partsOf));
  return PLOTS.flatMap((plot, row) =>
    builtOf(progress, plot).flatMap((built) => {
      const house = partsOf(plot, built.which, built.seed, built.examples);
      const shift = house ? siteShift(house, layout.site(row, built.which)) : null;
      return shift ? [{ id: `${plot.id}.${built.which}`, at: shift }] : [];
    }),
  );
}

/** the most of the ground that a list of sizes takes, each way */
const biggest = (sizes: readonly (Vec2 | null)[]): Vec2 | null => {
  const real = sizes.filter((size): size is Vec2 => size !== null);
  return real.length === 0 ? null : [Math.max(...real.map((s) => s[0])), Math.max(...real.map((s) => s[1]))];
};

const yardOfHouse = (house: Picture | null): Vec2 | null => (house ? yardSize(house) : null);

/** the ground of a site for a yard of the size a topic says: the yard and the room round it inside the rim, whole blocks */
export const siteOf = ([wide, deep]: Vec2): Vec2 => [Math.ceil(round(wide + 2 * YARD_PAD)), Math.ceil(round(deep + 2 * YARD_PAD))];

/** what the houses a topic can make take, which the topic of the houses says (`houseSize`): the most of its two houses */
export function topicSize(plot: Plot): Vec2 {
  return biggest(HOUSE_WHICH.map((which) => siteOf(plot.size(which)))) ?? SITE_LEAST;
}

/** what the houses that were built take, each from the seed and the examples it was built from */
const builtSize = (plot: Plot, partsOf: PartsOf, built: readonly Built[]): Vec2 | null => biggest(built.map((b) => yardOfHouse(partsOf(plot, b.which, b.seed, b.examples))));

/**
 * the size of the site of every plot of the village (.local/lesson-houses.md, 23.12.2026): every house of a training is the big house of the village's size, so the site is
 * fixed and the village does not move as houses are built; a test holds every house of every topic and every seed inside it
 */
export const SITE_SIZE: Vec2 = [16, 13];

/** the size of the site of every plot of the village: the same, whatever was built (the arguments are kept for the callers that weighed what was built) */
export function siteSizeOf(progress?: Progress, partsOf?: PartsOf): Vec2 {
  void progress;
  void partsOf;
  return SITE_SIZE;
}

/** whether what was built fits the site: for the tests, the houses that were built measured as the village had them measured before the size was fixed */
export function builtFits(progress: Progress, partsOf: PartsOf = housePartsOf): boolean {
  const sizes = PLOTS.map((plot) => builtSize(plot, partsOf, builtOf(progress, plot)));
  const most = biggest([...sizes, ...PLOTS.map(topicSize)]);
  return most === null || (most[0] <= SITE_SIZE[0] && most[1] <= SITE_SIZE[1]);
}

/** the sign of the topic of a plot, the one over the door of the house of its training (src/lib/villageHouse.ts): what the board of each of its sites shows */
const BOARD_ART: Readonly<Record<string, string>> = { addition: "add.sign", multiplication: "mul.sign", division: "div.sign" };
/** the picture on the board: a little inside the board's edges, the shape of the sign (16 points by 10) */
const BOARD_PICTURE: Vec2 = [0.96, 0.6];

/**
 * the picture on the board of the sign of a site (23.12.2026: the board stood blank in the walk, the name of the theme being only the page's, over the view from above): the sign of the
 * topic on the front face of the board, which looks to the road; null for a plot with no sign of its own
 */
function boardOf(plot: Plot, at: Vec2, size: Vec2): Word | null {
  const art = BOARD_ART[plot.houses];
  if (!art) return null;
  const face = at[1] + size[1] / 2 + SIGN_OUT + SIGN_POST / 2 + SIGN_BOARD_SIZE[2];
  return { word: "painting", art, at: [at[0], GROUND_TOP + SIGN_HEIGHT - SIGN_BOARD_SIZE[1] / 2, face], size: BOARD_PICTURE, facing: 0 };
}

/**
 * the village for the progress of a child: every plot with its two sites, marked; a built house on its site, with its
 * yard and all; and the lawns that wait for the next themes. what is built is read from the record of the engine, so
 * it stands on the next visit. by night the cat of the reward sits by each house that was built.
 */
export function villagePicture(progress: Progress, partsOf: PartsOf = housePartsOf, night = false): Picture {
  const layout = layoutOf(siteSizeOf(progress, partsOf));
  const words: Word[] = [];
  PLOTS.forEach((plot, row) => {
    const built = builtOf(progress, plot);
    for (const which of HOUSE_WHICH) {
      const at = layout.site(row, which);
      words.push({ word: "plot", at, size: layout.size, id: plot.id, state: "empty" });
      const board = boardOf(plot, at, layout.size);
      if (board) words.push(board);
      const mine = built.find((b) => b.which === which);
      const house = mine ? partsOf(plot, which, mine.seed, mine.examples) : null;
      // the cat of the reward sits by its house by day as well as by night (by day its word does not bring the night), and each site has a cat of its own coat
      const coat = (row * HOUSE_WHICH.length + HOUSE_WHICH.indexOf(which)) % COATS;
      if (house) words.push(...onSite(house, at).map((word): Word => (word.word === "finale" ? { ...word, coat, ...(night ? {} : { night: false }) } : word)));
    }
  });
  for (let row = 0; row < LAWN_ROWS; row++) words.push({ word: "plot", at: layout.lawn(row), size: layout.lawnSize, id: lawnId(row), state: "lawn" });
  return words;
}

/**
 * the points of the scene where the village hangs the name of each theme (the place over the signs of its two sites, `plotAnchor`):
 * one for a theme, halfway between its two signs. a lawn has none. the page asks the world where each lands on the screen
 */
export function plotAnchors(picture: Picture): Anchor[] {
  return PLOTS.flatMap((plot) => {
    const signs = picture.flatMap((word) => (word.word === "plot" && word.id === plot.id ? [plotAnchor(word)] : []));
    if (signs.length === 0) return [];
    const middle = (axis: 0 | 1 | 2): number => signs.reduce((sum, at) => sum + at[axis], 0) / signs.length;
    return [{ id: plot.id, at: [middle(0), middle(1), middle(2)] as Vec3 }];
  });
}

/** the plot a tap of the world means: a plot of the village, not a lawn; null for any other tap */
export function plotOfTap(tap: { kind: string; id?: string }): Plot | null {
  return tap.kind === "plot" && tap.id !== undefined ? (PLOTS.find((plot) => plot.id === tap.id) ?? null) : null;
}
