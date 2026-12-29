import type { AtlasRoomId, Box, Pt } from "./core";

/** what the atlas is given: the page makes it (src/components/CastleAtlas.tsx) from the state of the castle and the progress of the village, with the words of the approved files */

export type AtlasChest = "none" | "shut" | "hard" | "done";

export type AtlasRoom = {
  id: AtlasRoomId;
  /** the name on the map, and the short one when the full does not fit */
  name: string;
  short: string;
  /** the name and the state in words, for a reader of the screen */
  spoken: string;
  open: boolean;
  chest: AtlasChest;
  found: boolean;
  here: boolean;
  /** the room can be pressed: the page goes there */
  pressable: boolean;
  /** the note on the margin (its lines), and what kind it is: a sealed door and what opens it, or a thing that still waits */
  note: { lines: string[]; kind: "door" | "wait" } | null;
  /** the line of the list beside the map on a phone, and its kind */
  row: { text: string; kind: "door" | "wait" | "done" } | null;
};

export type AtlasTraining = { id: string; name: string; at: Pt; done: boolean; note: string[] | null; row: string };
export type AtlasSite = { id: string; at: Pt; built: boolean; name: string | null; note: string[] | null };

export type AtlasVillage = {
  trainings: AtlasTraining[];
  homes: Pt[];
  sites: AtlasSite[];
  /** where the hero stands in the village, when it is there */
  hero: Pt | null;
  /** the places of the village the hero can be taken to (each a beacon): its beacon's id, what `onPlace` is told, its point, its name */
  spots?: { id: string; place: string; at: Pt; name: string }[];
};

/** a box of the world in blocks: x to the east, z to the south */
export type AtlasRect = { x0: number; x1: number; z0: number; z1: number };

/** the whole world, for the first page: the castle and the village together (src/lib/atlasWorld.ts) */
export type AtlasWorld = {
  /** what the page shows */
  frame: AtlasRect;
  /** the river and the moat */
  water: AtlasRect[];
  terrace: AtlasRect;
  court: AtlasRect;
  towers: { at: Pt; r: number }[];
  /** the bridge over the moat to the gate */
  gateBridge: AtlasRect;
  /** the path from the village to the gate */
  path: Pt[];
  roads: AtlasRect[];
  square: AtlasRect;
  bridges: AtlasRect[];
  /** the plots of the sandbox */
  sand: AtlasRect[];
  camp: AtlasRect;
  trees: Pt[];
  castle: Pt;
  /** where the hero is set down by the castle, and in the village */
  castleLand: Pt;
  village: Pt;
  /** where the hero is on this page: in the castle (any room) it stands at the castle */
  hero: Pt | null;
  /** the hero is outside by the castle, not in a room: on the page of the castle it stands at the bridge */
  heroAtCastle: boolean;
  /**
   * the parts of the world the hero has explored (the owner's word of 23.12.2026): all the rest of the map lies under a soft fog. none given, the world's own frame is explored; a part
   * found later is one more box here, and the fog leaves it
   */
  explored?: AtlasRect[];
  /** the world past the village as it is; none given, the land beyond is the old map's own picture (mountains in the west and the sea in the east, under the fog) */
  wild?: AtlasWild;
  /** the places past the village the hero can be taken to: `on` the whole map, on the spread of the mountain, or on both */
  spots?: AtlasSpot[];
};

/** a place the hero can be taken to: its beacon's id, what `onPlace` is told, its point on the page, its name */
export type AtlasSpot = { id: string; place: string; at: Pt; name: string; on: readonly ("world" | "mountain")[] };

/** the world past the village (src/lib/atlasWild.ts) */
export type AtlasWild = {
  mountain: AtlasMountain;
  road: { points: Pt[]; wide: number };
  /** the river beyond the lawn */
  river: AtlasRect[];
  sea: AtlasRect[];
  beach: AtlasRect[];
  /** the line of the village's fence, from one end of the shore to the other, and the gate in it */
  fence: Pt[];
  wicket: Pt;
  stump: Pt;
  /** the parts out of the fog */
  open: AtlasRect[];
};

export type AtlasEggs = "ember" | "bronze" | "pearl" | "opal" | "frost";
/** the mountain of the dragons. its points are where they stand on the page: moved to the north by their height, as the rock is (`relief.tilt`) */
export type AtlasMountain = {
  /** what its own spread shows */
  frame: AtlasRect;
  /** the heights of the rock by cells `cell` blocks wide, a row from the west to the east for each step to the south, a letter (base 36) for each cell: its height in `step` blocks */
  relief: { x0: number; z0: number; cell: number; step: number; tilt: number; rows: string[] };
  /** the flat places (in the blocks of the world, not moved): a box or the round in it, and how high it lies */
  flats: (AtlasRect & { high: number; round: boolean })[];
  ways: { from: Pt; to: Pt; wide: number; steps: boolean }[];
  pools: { at: Pt; r: number }[];
  fall: { top: Pt; foot: Pt };
  gate: Pt;
  mine: Pt;
  caves: Pt[];
  nests: { at: Pt; size: number; kind: AtlasEggs }[];
  dragons: Pt[];
};

/** the kinds of things the atlas draws, each in its own colour and shape on every page; the signs on the margin name them */
export const LEGEND_KINDS = ["hero", "beacon", "training", "task", "plot", "roomOpen", "roomShut", "chest", "finds", "road", "water", "bridge", "trees"] as const;
export type LegendKind = (typeof LEGEND_KINDS)[number];

export type AtlasWords = {
  title: string;
  castleTab: string;
  villageTab: string;
  /** the page of the whole map */
  worldTab: string;
  worldAbout: string;
  /** the line under the title of each page */
  castleAbout: string;
  villageAbout: string;
  /** how many rooms are open, how many seals, how many houses */
  castleCount: string;
  seals: string;
  villageCount: string;
  toVillage: string;
  toCastle: string;
  camp: string;
  campShort: string;
  campRow: string;
  square: string;
  sandbox?: string;
  constellation: string;
  legendOpen: string;
  legendSealed: string;
  legendDoor: string;
  legendSeal: string;
  /** the title of the signs on the margin, and the name of each sign (the next version: not drawn yet) */
  legendTitle?: string;
  legend?: Record<LegendKind, string>;
  /** the words by a beacon: "go there" */
  go: string;
  close: string;
  here: string;
  empty: string;
  /** the line at the foot: how the atlas is shut, without the key */
  hint: string;
  /** the old map's warning in the unexplored land: "here be dragons"; on the spread of the mountain, the line under its title */
  dragons?: string;
  /** the mountain of the dragons: its tab, its name, and the name of the sea */
  mountainTab?: string;
  mountain?: string;
  sea?: string;
};

export type AtlasScene = {
  rooms: AtlasRoom[];
  village: AtlasVillage;
  /** the whole world, for the page of the whole map (without it that page is empty) */
  world?: AtlasWorld;
  words: AtlasWords;
  /** the seals: chests opened and finds found */
  seals: number;
  /** the hero can be set down at the castle and in the village (the page gives a way) */
  places: boolean;
};

export type AtlasKind = "world" | "castle" | "village" | "mountain";

/** a part of a page that is pressed: its id and its box in the points of the page */
/** what is pressed on a page: the way back to the whole map, the corner that turns a phone's page, the castle and the village on the whole map */
export type AtlasHot = { id: "back" | "turn" | "page-castle" | "page-village"; box: Box };

/** a beacon: a place the hero can be taken to, its point on the page, where it takes the hero, and its name */
export type AtlasBeacon = { id: string; at: Pt; go: { room: AtlasRoomId } | { place: string }; name: string };

export type AtlasPage = {
  /** the markup inside the page's svg */
  inner: string;
  /** how the map of the page is laid on it: plan units (the castle) or blocks (the village, the world) to points */
  map: { x: number; y: number; k: number };
  hot: AtlasHot[];
  /** the hero ("you are here") and the beacons, in points of the page: they are drawn over the art by the page itself */
  hero: Pt | null;
  beacons: AtlasBeacon[];
  /** the fog over what is not explored yet (the page of the whole map): the box of the map and the explored boxes, in points of the page */
  fog?: AtlasFog;
  /** what moves on the page (the Fx layer, on the compositor), in points of the page: the smoke of the chimneys, the flags of the castle */
  live?: { smoke: Pt[]; flags: Pt[] };
  /** what is drawn over the fog (the sea serpent, the whale, "here be dragons", the cartouche): markup of the svg in points of the page */
  over?: string;
};

/** the fog of a page: the box it lies in and the boxes it leaves clear, in points of the page */
export type AtlasFog = { box: Box; open: Box[] };

/** the paints of the fog: its body, its light and dark puffs, the dust of stars in it (by night) */
export type AtlasFogPaint = { body: string; light: string; dark: string; star: string; stars: number; ink: string };

/** the paints of the book: its cover (leather and its light and dark), the gilt and the stitching on it, the edges of the leaves, the tabs of the sections */
export type AtlasBookPaint = {
  leather: string;
  leatherLight: string;
  leatherDark: string;
  gilt: string;
  stitch: string;
  edge: string;
  edgeLine: string;
  back: string;
  gutter: string;
  tabs: { world: string; village: string; castle: string; mountain: string };
  tabText: string;
  shadow: string;
  /** the ground of a page (the paper before the ink of the map comes on it), the ink of the cover's compass and frames, and the glow of the ink as it is drawn */
  page: string;
  ink: string;
  inkGlow: string;
  /** the tone of the paper's age (laid over the pages) and its brown spots */
  age: string;
  spot: string;
  /** the four paints of the marbled paper inside the cover */
  marble: readonly string[];
  /** the brass of the corners, the clasp and the studs: its body, its shine, its shade */
  brass: string;
  brassLight: string;
  brassDark: string;
  /** the ribbon of the bookmark and the silk of the headbands */
  ribbon: string;
  ribbonDark: string;
  headband: readonly string[];
  /** the gem in the title of the cover */
  gem: string;
  gemLight: string;
  /** the desk the book lies on: its wood, and the light over it (a candle by day, the moon by night) and the motes in it */
  wood: string;
  woodLight: string;
  woodDark: string;
  light: string;
  mote: string;
  /** the glints of water on the map, the smoke of its chimneys, the flags of its castle */
  glint: string;
  smoke: string;
  flag: string;
};

/** the paints of the marks that lie over the art: the hero, the beacons and the words by them */
export type AtlasMarkPaint = { hero: string; heroLight: string; heroGlow: string; heroRim: string; heroShade: string; beacon: string; beaconCore: string; beaconRim: string; beaconGlow: string; tip: string; tipText: string; text: string; textRim: string };

/** a look of the atlas: by day the cartographer's parchment, by night the star atlas */
export type AtlasLook = {
  worldPage(W: number, H: number, scene: AtlasScene): AtlasPage;
  castlePage(W: number, H: number, scene: AtlasScene): AtlasPage;
  villagePage(W: number, H: number, scene: AtlasScene): AtlasPage;
  phoneWorld(W: number, H: number, scene: AtlasScene): AtlasPage;
  phoneCastle(W: number, H: number, scene: AtlasScene): AtlasPage;
  phoneVillage(W: number, H: number, scene: AtlasScene): AtlasPage;
  /** the mountain of the dragons over a whole spread, and on a phone's page */
  mountainPage(W: number, H: number, scene: AtlasScene): AtlasPage;
  phoneMountain(W: number, H: number, scene: AtlasScene): AtlasPage;
  /** sets the labels and the notes on a page that is drawn (they are measured, so this runs in the page) */
  finish(svg: SVGSVGElement, kind: AtlasKind, k: number, phone: boolean, scene: AtlasScene): void;
  marks: AtlasMarkPaint;
  fog: AtlasFogPaint;
  book: AtlasBookPaint;
};
