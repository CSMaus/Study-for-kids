import type { AtlasRoomId } from "./core";

/** the paints of the atlas: the night's (the star atlas, sketch A) and the day's (the cartographer's parchment, sketch B), as the owner approved them on 23.12.2026 */

export const NIGHT = {
  ink: "#100d28",
  cream: "#fbefd6",
  gold: "#e2ac58",
  lilac: "#b3a9ee",
  lilacDim: "#8a80c8",
  water: "#2b5aa0",
  waterEdge: "#9cc2ff",
  ripple: "#c4dbff",
  // the owner's choice of 23.12.2026: the ground of the night is deep blue-violet, not green
  grass: "#231b74",
  grassLine: "#1c5846",
  stone: "#e8dec8",
  tower: "#3d3a72",
  roof: "#5b74c4",
  wood: "#b88148",
  woodEdge: "#f4dcaa",
  plank: "#6b4520",
  sealed: "#191736",
  lit: "#ffd98a",
  wax: "#f07fb0",
  note: "#f6d7a0",
  noteSeal: "#cfc6ff",
  noteChest: "#ffb3d1",
  hard: "#ff6b7a",
  soft: "#ddd3f2",
  star: "#f3dfc0",
  dust: "#e9defa",
  haze: "#7a68dc",
  paper0: "#2c2768",
  paper1: "#211d52",
  paper2: "#14112f",
  border: "#ecd3b0",
  shade: "#07061a",
  curl0: "#cdbd9c",
  curl1: "#f3e6c8",
  curl2: "#fff6e2",
  seal: "#fff4f8",
  sealRim: "#2a2756",
  gate: "#4a3420",
  teal: "#3f9f8f",
  garden: "#3d7a58",
  gardenEdge: "#9fe0b4",
  pool: "#6fa7ff",
  medal: "#fff6e6",
  pink: "#f6c1dc",
  road: "#5c547a",
  roadEdge: "#c2b6ea",
  square: "#3e386b",
  squareEdge: "#d6cbf4",
  squareWord: "#e4dcf7",
  home: "#cdbfa6",
  built: "#f6a8cf",
  site: "#f4c86a",
  tabOn: "#7a68dc",
  tabOff: "#3a336f",
  tabText: "#f8efe6",
  tree: { a: "#2f7a55", b: "#66b884", d: "#1d5a3c", t: "#8a5a32" },
  fir: { a: "#2a6a5a", b: "#5aa890", d: "#18483c", t: "#8a5a32" },
  legendOpen: "#f4c86a",
  black: "#000000",
  white: "#ffffff",
};

export const DAY = {
  ink: "#47365c",
  pencil: "#8d8299",
  gold: "#b07a2a",
  wax: "#d0577a",
  waxDark: "#7a2d45",
  waxRim: "#a83d5f",
  waxStar: "#ffd9e4",
  paper: "#f6ead0",
  parch0: "#f8ecd2",
  parch1: "#f0dcb4",
  parch2: "#d9b682",
  stain: "#5a3a1a",
  gridLine: "#a88a5c",
  ribbon: "#b5506f",
  ribbonFace: "#e07a98",
  ribbonText: "#fff4e8",
  water: "#a9cde8",
  ripple: "#4c7fb0",
  islandGrass: "#d4e7ae",
  court: "#e3edc0",
  gate: "#8a5a32",
  wood: "#c9965a",
  tower: "#efe0bf",
  roof: "#8fa9d6",
  teal: "#3f9f8f",
  garden: "#a6d8a8",
  pool: "#6fa7e0",
  sealed: "#efe2c6",
  medal: "#fff6e2",
  white: "#ffffff",
  note: "#6a5c7a",
  hard: "#c8413f",
  chest: "#d99a3a",
  grass: "#dcebb8",
  grassWash: "#cfe5a8",
  river: "#8fc0e8",
  road: "#d8b98a",
  square: "#e6cfa4",
  bed: "#86cf8f",
  fountain: "#8fbbe0",
  home: "#c7b59a",
  site: "#e8b64a",
  building: "#ad86e6",
  curl: "#fbf2de",
  curlShade: "#3a2a1a",
  tabOff: "#c9b48f",
  multNote: "#7d5aa8",
  tree: { a: "#6fae6f", b: "#a9d99a", d: "#4f8a4f", t: "#8a5a2b" },
  fir: { a: "#4f9a6a", b: "#8fcf98", d: "#356f4c", t: "#8a5a2b" },
  black: "#000000",
};

/**
 * the paints of the kinds of things (the owner's decision of 23.12.2026, "Атлас, следующая версия"): each kind has one colour and one shape on every page, and the signs on the margin
 * name them. a house of a training is violet, a house of a task is yellow, an empty site is dashed; an open room is peach, a shut one is dashed; a chest is orange, the finds are a pink
 * star; roads, water, bridges and trees are their own colours.
 */
export type EntityPaint = {
  ink: string;
  training: string;
  task: string;
  home: string;
  plotFill: string;
  plotLine: string;
  roomOpen: string;
  roomShut: string;
  roomShutLine: string;
  chest: string;
  hard: string;
  finds: string;
  road: string;
  roadEdge: string;
  water: string;
  waterEdge: string;
  ripple: string;
  wood: string;
  plank: string;
  tree: { a: string; b: string; d: string; t: string };
  /** the firs of the mixed wood, a cooler green */
  fir: { a: string; b: string; d: string; t: string };
  grass: string;
  court: string;
  terrace: string;
  tower: string;
  roof: string;
  square: string;
  sand: string;
  sandEdge: string;
  camp: string;
  text: string;
  soft: string;
  halo: string;
  /** the illustrated land (land.ts, pix.ts): the light and dark of the grass and its tufts and flowers, rocks and snow of the mountains, the sea and its beach, fields, foam, smoke, the ink of the outlines, the roofs, walls and windows of the houses */
  land: LandPaint;
};

export type LandPaint = {
  light: string;
  dark: string;
  tuft: string;
  flower: string;
  flower2: string;
  hill: string;
  rock: string;
  rockLight: string;
  rockDark: string;
  snow: string;
  sea: string;
  seaDeep: string;
  beach: string;
  field: string;
  field2: string;
  foam: string;
  smoke: string;
  outline: string;
  roof: string;
  roofDark: string;
  wall: string;
  wallDark: string;
  window: string;
  door: string;
  flag: string;
  birch: string;
  pencil: string;
  serpent: string;
  serpentLight: string;
};

export const DAY_ENT: EntityPaint = {
  ink: "#47365c",
  training: "#9b6fe0",
  task: "#f0b63c",
  home: "#c7b59a",
  plotFill: "#efe2c6",
  plotLine: "#8d8299",
  roomOpen: "#f39b7a",
  roomShut: "#efe2c6",
  roomShutLine: "#8d8299",
  chest: "#d98a2a",
  hard: "#c8413f",
  finds: "#e0457b",
  road: "#d8b98a",
  roadEdge: "#47365c",
  water: "#8fc0e8",
  waterEdge: "#47365c",
  ripple: "#4c7fb0",
  wood: "#c9965a",
  plank: "#47365c",
  tree: { a: "#6fae6f", b: "#a9d99a", d: "#4f8a4f", t: "#8a5a2b" },
  fir: { a: "#4f9a6a", b: "#8fcf98", d: "#356f4c", t: "#8a5a2b" },
  grass: "#dcebb8",
  court: "#e3edc0",
  terrace: "#d9cfae",
  tower: "#efe0bf",
  roof: "#8fa9d6",
  square: "#e6cfa4",
  sand: "#f2d98f",
  sandEdge: "#b08a3a",
  camp: "#e9d7ae",
  text: "#47365c",
  soft: "#8d8299",
  halo: "#f6ead0",
  land: {
    light: "#eaf4c6",
    dark: "#bfd894",
    tuft: "#8fb86c",
    flower: "#fff3a0",
    flower2: "#f2a2bd",
    hill: "#cde39c",
    rock: "#a8987e",
    rockLight: "#ddd0b4",
    rockDark: "#6e5f52",
    snow: "#ffffff",
    sea: "#86b9e4",
    seaDeep: "#5f97cf",
    beach: "#efdcaa",
    field: "#e9cd72",
    field2: "#c9a94e",
    foam: "#ffffff",
    smoke: "#b7aec2",
    outline: "#3f2f52",
    roof: "#c8604a",
    roofDark: "#8f3f33",
    wall: "#f3e6c8",
    wallDark: "#cdb894",
    window: "#8fc0e8",
    door: "#6b4226",
    flag: "#d0577a",
    birch: "#fbf6ea",
    pencil: "#7d7290",
    serpent: "#4f9a8a",
    serpentLight: "#a8dccf",
  },
};

export const NIGHT_ENT: EntityPaint = {
  ink: "#100d28",
  training: "#c9a0ff",
  task: "#ffd45c",
  home: "#cdbfa6",
  plotFill: "#191736",
  plotLine: "#b3a9ee",
  roomOpen: "#ffb08a",
  roomShut: "#191736",
  roomShutLine: "#b3a9ee",
  chest: "#f0a24a",
  hard: "#ff6b7a",
  finds: "#ff8fc0",
  road: "#5c547a",
  roadEdge: "#c2b6ea",
  water: "#2b5aa0",
  waterEdge: "#9cc2ff",
  ripple: "#c4dbff",
  wood: "#b88148",
  plank: "#6b4520",
  tree: { a: "#2f7a55", b: "#66b884", d: "#1d5a3c", t: "#8a5a32" },
  fir: { a: "#2a6a5a", b: "#5aa890", d: "#18483c", t: "#8a5a32" },
  grass: "#231b74",
  // the court of the castle by night: the owner's ground colour (23.12.2026)
  court: "#231b74",
  terrace: "#2f3a5a",
  tower: "#3d3a72",
  roof: "#5b74c4",
  square: "#3e386b",
  sand: "#b89a5a",
  sandEdge: "#f4dcaa",
  camp: "#3a3560",
  text: "#fbefd6",
  soft: "#ddd3f2",
  halo: "#100d28",
  land: {
    light: "#2e2590",
    dark: "#1a145a",
    tuft: "#3d33a6",
    flower: "#f3dfc0",
    flower2: "#b3a9ee",
    hill: "#2a2282",
    rock: "#4a4682",
    rockLight: "#7c76ba",
    rockDark: "#221f4a",
    snow: "#e9defa",
    sea: "#1f4384",
    seaDeep: "#152e60",
    beach: "#5c547a",
    field: "#4d4190",
    field2: "#3a3174",
    foam: "#c4dbff",
    smoke: "#8a80c8",
    outline: "#09071a",
    roof: "#5b74c4",
    roofDark: "#3a4c8a",
    wall: "#cdbfa6",
    wallDark: "#8f8270",
    window: "#ffd98a",
    door: "#3a2414",
    flag: "#f07fb0",
    birch: "#e8dec8",
    pencil: "#b3a9ee",
    serpent: "#3f9f8f",
    serpentLight: "#9fe0c4",
  },
};

/** the marks over the art: the hero (a little man of glowing warm gold with a dark outline, the same by day and by night) and the beacons (glowing green), so they are seen on any ground */
export const MARKS = {
  hero: "#ffc23a",
  heroLight: "#fff3b0",
  heroGlow: "#ffd25e",
  heroRim: "#3b2206",
  heroShade: "#1a1030",
  beacon: "#22d36b",
  beaconCore: "#ffffff",
  beaconRim: "#0a4a28",
  beaconGlow: "#5dff9e",
  tip: "#0e4a2a",
  tipText: "#ffffff",
  text: "#ffffff",
  textRim: "#1a1030",
};
/** the marks by day (the owner's word of 23.12.2026): on the light parchment the beacons are a soft light lime, not acid and not dark, with a soft glow */
export const DAY_MARKS = {
  ...MARKS,
  beacon: "#a6dc6a",
  beaconRim: "#4f7a2a",
  beaconGlow: "#d4f2a8",
  tip: "#4f7a2a",
};
/** the marks by night, as the owner chose them on 23.12.2026: a brighter yellow hero, a greener glow of the beacons */
export const NIGHT_MARKS = {
  ...MARKS,
  hero: "#fffb00",
  heroLight: "#f2f7b7",
  beaconRim: "#024a19",
  beaconGlow: "#6aff78",
};

/** the fog over what is not explored (the owner's word of 23.12.2026): by day milky like the paper, by night blue-violet with a haze of stars */
export const DAY_FOG = { body: "#efe4cc", light: "#fbf5e6", dark: "#bdb6ac", star: "#ffffff", stars: 0, ink: "#7a6a86" };
export const NIGHT_FOG = { body: "#2a2466", light: "#4a3fa6", dark: "#0e0b2c", star: "#e9defa", stars: 1, ink: "#b3a9ee" };

/** the book: by day a cover of red-brown leather with gilt and cream stitching, by night of deep blue leather with gold and lilac; the edges of the leaves, the tabs of the sections */
export const DAY_BOOK = {
  leather: "#7b3a2c",
  leatherLight: "#a5574a",
  leatherDark: "#3f1a13",
  gilt: "#e0b866",
  stitch: "#f0d9a8",
  edge: "#f3e6c8",
  edgeLine: "#c8b086",
  back: "#efe2c4",
  gutter: "#5a3a1a",
  tabs: { world: "#d0577a", village: "#6f9a4a", castle: "#7a68c0", mountain: "#c9783a" },
  tabText: "#fff8ec",
  shadow: "#120a06",
  page: "#f6ead0",
  ink: "#47365c",
  inkGlow: "#ffcf6a",
  age: "#a3753c",
  spot: "#7a4a22",
  marble: ["#2d4a73", "#c4863a", "#8f2f3a", "#efe0bd"],
  brass: "#c99a3e",
  brassLight: "#ffe9a8",
  brassDark: "#6e4a14",
  ribbon: "#a8263a",
  ribbonDark: "#5e1220",
  headband: ["#b8323f", "#f1d58a"],
  gem: "#2fae8f",
  gemLight: "#c8fff0",
  wood: "#6a4127",
  woodLight: "#8c5c38",
  woodDark: "#3a2013",
  light: "#ffcf86",
  mote: "#fff0c9",
  glint: "#ffffff",
  smoke: "#b7aec2",
  flag: "#d0577a",
};
export const NIGHT_BOOK = {
  leather: "#1f1b52",
  leatherLight: "#3a3485",
  leatherDark: "#0a0822",
  gilt: "#e2ac58",
  stitch: "#b3a9ee",
  edge: "#d9ccae",
  edgeLine: "#8f8166",
  back: "#1c1848",
  gutter: "#05040f",
  tabs: { world: "#7a68dc", village: "#3f9f8f", castle: "#c0609a", mountain: "#b8643c" },
  tabText: "#fbefd6",
  shadow: "#000000",
  page: "#211d52",
  ink: "#e2ac58",
  inkGlow: "#ffe2a0",
  age: "#9a8cff",
  spot: "#e9defa",
  marble: ["#14113d", "#d9a54e", "#4b3aa8", "#c9b8ff"],
  brass: "#c99a3e",
  brassLight: "#fff0c0",
  brassDark: "#4f3410",
  ribbon: "#d9a54e",
  ribbonDark: "#7a5418",
  headband: ["#4b3aa8", "#e2ac58"],
  gem: "#9b7bff",
  gemLight: "#f0e6ff",
  wood: "#2a2340",
  woodLight: "#3d3460",
  woodDark: "#120e22",
  light: "#a9c4ff",
  mote: "#dfe8ff",
  glint: "#cfe4ff",
  smoke: "#8a80c8",
  flag: "#f07fb0",
};

/** the colour of each room: by night the room's own light, by day its wash of paint on paper */
export const ROOM_LIGHT: Record<AtlasRoomId, string> = {
  nest: "#ff9d5c",
  kitchen: "#f2a27a",
  library: "#8fd0c8",
  throne: "#f4c86a",
  greenhouse: "#9fe0a8",
  tower: "#a9b8ff",
  bedroom: "#8fb0ff",
  music: "#c9a0ff",
  vestibule: "#e7b8ff",
};
export const ROOM_WASH: Record<AtlasRoomId, string> = {
  nest: "#f0935a",
  throne: "#e8b64a",
  bedroom: "#7d9ee8",
  music: "#ad86e6",
  vestibule: "#d79ae8",
  kitchen: "#e99a78",
  library: "#6fbfb5",
  greenhouse: "#86cf8f",
  tower: "#8d9cf0",
};
