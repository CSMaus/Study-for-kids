import { c } from "../../palette";

/** the colours of the library, from the prototype: pale boards under red cloth, a floor of long planks of middle tone, red books with gold on them */

/** the red of the room: the cover of most books, the field of the rug, the heart of a panel */
export const RED = c(150, 36, 52);

/** the covers of the books: ten colours; the dark gap between books; the gold of the marks on a spine; the edge of a book is this much darker */
export const BOOK_COVERS = [c(150, 36, 52), c(112, 24, 40), c(176, 60, 56), c(98, 60, 40), c(140, 92, 54), c(232, 214, 180), c(196, 150, 70), c(40, 60, 96), c(52, 84, 62), c(84, 40, 70)] as const;
export const BOOK_GAP = c(30, 18, 16);
export const BOOK_MARK = c(226, 180, 80);
export const BOOK_EDGE_SHADE = 0.75;
export const BOOK_SPECULAR = 0x222018;

/** the floor: planks of two shades with a darker seam */
export const PLANK = { low: c(168, 118, 76), high: c(184, 132, 88), seam: c(130, 88, 56) } as const;
export const PLANK_SPECULAR = 0x1c1712;

/** the boards of the wall below: vertical, with a groove between them; the top row has a cornice board */
export const BOARD = { low: c(190, 138, 90), high: c(208, 156, 104), groove: c(156, 108, 68), capLow: c(200, 148, 98), capHigh: c(216, 164, 112), capLine: c(150, 104, 64) } as const;
export const BOARD_SPECULAR = 0x2a2018;

/** the panel of the furniture: smooth wood, a sunk frame, a small gold diamond with a red heart */
export const PANEL = { low: c(128, 80, 50), high: c(142, 92, 58), edge: c(104, 64, 40), rimLow: c(146, 96, 60), rimHigh: c(160, 106, 68), sink: c(100, 62, 38), gold: c(214, 170, 70) } as const;
export const PANEL_SPECULAR = 0x443322;
export const SMOOTH_SPECULAR = 0x554433;

/** the red cloth above the boards: a field with a small diamond and a cross in each panel */
export const CLOTH = { body: c(146, 40, 52), mark: c(162, 54, 62), heart: c(180, 72, 70) } as const;
export const CLOTH_SPECULAR = 0x111111;

export const CURTAIN = { low: c(98, 16, 34), high: c(170, 42, 60), trimLow: c(190, 140, 40), trimHigh: c(250, 214, 96) } as const;

/** the rug of the set: a red field with a gold edge, a round middle with a star, a diamond in each corner */
export const RUG = { field: c(150, 36, 52), field2: c(168, 48, 60), gold: c(214, 170, 70), goldDark: c(170, 126, 44), dark: c(92, 18, 34), cream: c(240, 224, 190), speck: c(196, 96, 90) } as const;

/** the wood of the furniture: the kit's wood with a tint; the back of a shelf; cream cloth; a lamp shade and the glow of a book */
export const WOOD_TINT = 0x9a7a66;
export const WOOD_SPECULAR = 0x443322;
export const BACK = 0x2a1a16;
export const CREAM = 0xfff3e6;
export const SHADE = 0xffe6c8;
export const SHADE_SHINE = 0xffb070;
export const BOOK_GLOW = 0xffe08a;
export const BOOK_GLOW_SHINE = 0xffc040;

/** the tint of the fog in the open doorway: the light of the vestibule beyond */
export const FOG_TINT = c(244, 226, 200);

/** the lamps of the room: two at once (over the table, in the reading bay), three with the set (the fire, the table lamp, the floor lamp) */
export const LAMP_CEILING = 0xffe2c8;
export const LAMP_FIRE = 0xff9a3c;
export const LAMP_WARM = 0xffc890;

/** the globe: a dark sea, gold islands, a grid, and points of light that are stars and are pink */
export const GLOBE = { seaLow: c(24, 40, 96), seaHigh: c(40, 84, 130), land: c(206, 160, 80), landHigh: c(240, 206, 120), grid: c(150, 170, 220), star: 0xfff0a0, starPink: 0xff9cc2, starCore: 0xffffff } as const;
export const GLOBE_SPECULAR = 0x444444;
export const GLOBE_WHITE = 0xffffff;
export const SPHERE_SPECULAR = 0x444444;

/** "the tree", over the fireplace: a golden tree grows from an open book, with a star at the end of each branch */
export const TREE = {
  skyTop: c(30, 10, 22),
  skyLow: c(92, 30, 40),
  glow: c(255, 214, 130),
  starPale: 0xffe6d0,
  starDim: 0xc08a8a,
  trunk: 0xe8b840,
  twig: 0xffd860,
  pink: 0xff9cc2,
  pinkCore: 0xffe6f0,
  gold: 0xffe08a,
  goldCore: 0xfffbe0,
  cover: 0x7c1228,
  page: 0xfff6d2,
  spine: 0xe8cf90,
  line: 0xd8b870,
} as const;

/** "the isles", over the chest: a map of four golden isles by night, a dotted pink path from one to the next, a compass rose */
export const ISLES = {
  skyTop: c(24, 18, 48),
  skyLow: c(64, 30, 60),
  haze: c(80, 50, 90),
  land: 0xd8a848,
  shore: 0xf0cc78,
  path: 0xff9cc2,
  star: 0xfffbe0,
  starCore: 0xffffff,
  compass: 0xffe08a,
  compassDark: 0xc89a48,
  needle: 0xff7fb0,
} as const;
