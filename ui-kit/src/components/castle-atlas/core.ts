/**
 * the atlas of the castle (castle-atlas.tsx): what both of its looks share, ported from the approved sketches (.local/atlas/atlas-core.js). the floors of the rooms in cells (the rooms'
 * own grids, src/castle/rooms/x/data.ts), the plan they are laid on (the neighbours are the castle's: the nest at the back in the middle, the kitchen and the library by the back wall, the throne
 * room in the middle, the bedroom and the music room at the sides, the vestibule at the gate, the greenhouse beyond the west wall, the star tower on its island in the east), the village as the
 * atlas draws it, the pixel icons, and the one rule by which labels, notes and their leaders are set: each label takes the first free place of a list, with room round it, and touches nothing.
 * the rule measures what is drawn, so it runs in a browser; where nothing can be measured (a test) each label stands at its first place.
 */

export const ATLAS_ROOM_IDS = ["nest", "kitchen", "library", "throne", "greenhouse", "tower", "bedroom", "music", "vestibule"] as const;
export type AtlasRoomId = (typeof ATLAS_ROOM_IDS)[number];

export type Pt = readonly [number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number; pref?: "above" };

export const f = (n: number): number => Math.round(n * 100) / 100;

type Floor = { w: number; h: number; icon: IconName; floor: (x: number, y: number) => boolean };

/** the floor of each room in cells, and its picture */
const FLOORS: Record<AtlasRoomId, Floor> = {
  nest: { w: 56, h: 56, icon: "flame", floor: (x, y) => Math.hypot(x - 27.5, y - 27.5) <= 26.6 && y <= 55 },
  kitchen: { w: 24, h: 18, icon: "rabbit", floor: (x, y) => (x >= 1 && x <= 22 && y >= 3 && y <= 16) || (y >= 1 && y <= 2 && ((x >= 3 && x <= 8) || (x >= 14 && x <= 19))) },
  library: { w: 24, h: 18, icon: "book", floor: (x, y) => (x >= 1 && x <= 22 && y >= 3 && y <= 16) || (x >= 8 && x <= 15 && y >= 1 && y <= 2) },
  throne: {
    w: 40,
    h: 38,
    icon: "crown",
    floor: (x, y) =>
      [
        [13, 26, 1, 8],
        [2, 37, 9, 19],
        [9, 30, 20, 25],
      ].some(([w, e, n, s]) => x >= w && x <= e && y >= n && y <= s),
  },
  greenhouse: { w: 26, h: 16, icon: "leaf", floor: (x, y) => x >= 1 && x <= 24 && y >= 1 && y <= 14 && !(x - 1 + (y - 1) < 4 || x - 1 + (14 - y) < 4) },
  tower: { w: 20, h: 20, icon: "scope", floor: (x, y) => x >= 1 && x <= 18 && y >= 1 && y <= 18 && Math.abs(x - 9.5) + Math.abs(y - 9.5) <= 12 },
  bedroom: { w: 16, h: 12, icon: "moon", floor: (x, y) => x >= 1 && x <= 14 && y >= 1 && y <= 10 },
  music: { w: 20, h: 16, icon: "note", floor: (x, y) => x >= 1 && x <= 18 && y >= 1 && y <= 14 && 18 - x + (y - 1) >= 3 && 18 - x + (14 - y) >= 3 },
  vestibule: {
    w: 30,
    h: 24,
    icon: "door",
    floor: (x, y) => {
      if (x >= 5 && x <= 24 && y >= 1 && y <= 19) return !(x - 5 + (19 - y) < 3 || 24 - x + (19 - y) < 3);
      if (y >= 11 && y <= 16 && ((x >= 1 && x <= 4) || (x >= 25 && x <= 28))) return true;
      return x >= 11 && x <= 18 && y >= 20 && y <= 22;
    },
  },
};

type Place = { at: Pt; s: number; medal: Pt; inside?: Pt; pref?: "above"; here?: Pt };

/** the plan of the castle, the same by day and by night: the rooms are big (a cell of a floor is a unit of the plan), with room between them for the labels */
export const PLAN = {
  court: { x0: 16, y0: 4, x1: 104, y1: 92 },
  moat: { x0: 9, y0: -3, x1: 111, y1: 99, rx: 7 },
  island: { cx: 123, cy: 44, r: 14 },
  gate: { x0: 56, x1: 64 },
  bridge: { x0: 56.5, x1: 63.5, y0: 93, y1: 106 },
  corners: [
    [16, 4],
    [104, 4],
    [16, 92],
    [104, 92],
  ] as Pt[],
  gateTowers: [
    [52.5, 92],
    [67.5, 92],
  ] as Pt[],
  gardens: [
    [24.5, 85],
    [95.5, 85],
  ] as Pt[],
  passWest: { x0: 5.9, x1: 16, y0: 40.6, y1: 45.4 },
  passEast: { x0: 104, x1: 109.6, y0: 40.6, y1: 45.4 },
  rooms: {
    nest: { at: [60, 11.5], s: 0.5, medal: [60, 6.8], inside: [60, 18] },
    // the kitchen and the library stand by the back wall: their label is over them (the gallery to their doors runs under them)
    kitchen: { at: [30, 25], s: 1, medal: [30, 25], pref: "above" },
    library: { at: [90, 25], s: 1, medal: [90, 25], pref: "above" },
    throne: { at: [60, 42], s: 0.86, medal: [60, 35.6], inside: [60, 45.6] },
    bedroom: { at: [30, 58], s: 1, medal: [30, 58] },
    music: { at: [90.5, 58], s: 1, medal: [90.5, 58] },
    vestibule: { at: [60, 79.5], s: 1.1, medal: [60, 73.8], inside: [60, 83.0], here: [66.6, 73.8] },
    // the annexes beyond the wall (the greenhouse, the tower on its island): their label is over them, the leaders of the notes come to them from below
    greenhouse: { at: [-5.5, 43], s: 0.95, medal: [-5.5, 43], pref: "above" },
    tower: { at: [123, 43], s: 0.95, medal: [123, 43], pref: "above" },
  } as Record<AtlasRoomId, Place>,
  /** the ways of the doors as broken lines: which rooms a stretch joins and where it runs (galleries along the sides of the throne room) */
  links: [
    { a: "vestibule", b: "throne", pts: [[60, 68], [60, 53]] },
    { a: "throne", b: "nest", pts: [[60, 31], [60, 24]] },
    { a: "vestibule", b: "bedroom", pts: [[44.6, 81.6], [43.2, 81.6], [43.2, 58], [37.2, 58]] },
    { a: "bedroom", b: "kitchen", pts: [[43.2, 58], [43.2, 25], [40.5, 25]] },
    { a: "vestibule", b: "music", pts: [[75.4, 81.6], [76.8, 81.6], [76.8, 58], [81.3, 58]] },
    { a: "music", b: "library", pts: [[76.8, 58], [76.8, 25], [79.5, 25]] },
    { a: "throne", b: "greenhouse", pts: [[44.7, 43], [6.1, 43]] },
    { a: "throne", b: "tower", pts: [[75.3, 43], [114.5, 43]] },
  ] as { a: AtlasRoomId; b: AtlasRoomId; pts: Pt[] }[],
};

/** the size of the round picture of a room */
export const medalR = (id: AtlasRoomId): number => (id === "throne" ? 4.6 : id === "nest" ? 4.2 : 3.7);

export type Placed = {
  id: AtlasRoomId;
  icon: IconName;
  cells: Pt[];
  /** the corner of the room's grid on the plan, and the units of the plan in a cell */
  o: Pt;
  s: number;
  L: Place;
  /** the box of its floor on the plan */
  box: Box;
  inFloor: (x: number, y: number) => boolean;
  on: (x: number, y: number) => boolean;
};

const placedCache = new Map<AtlasRoomId, Placed>();

/** a room on the plan: its cells, laid so the middle of its floor stands at its place */
export function placed(id: AtlasRoomId): Placed {
  const hit = placedCache.get(id);
  if (hit) return hit;
  const r = FLOORS[id];
  const L = PLAN.rooms[id];
  const cells: Pt[] = [];
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.floor(x, y)) cells.push([x, y]);
  let fx0 = 1e9,
    fy0 = 1e9,
    fx1 = -1e9,
    fy1 = -1e9;
  for (const [x, y] of cells) {
    fx0 = Math.min(fx0, x);
    fy0 = Math.min(fy0, y);
    fx1 = Math.max(fx1, x + 1);
    fy1 = Math.max(fy1, y + 1);
  }
  const s = L.s;
  const o: Pt = [L.at[0] - ((fx0 + fx1) / 2) * s, L.at[1] - ((fy0 + fy1) / 2) * s];
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < r.w && y < r.h && r.floor(x, y);
  const p: Placed = {
    id,
    icon: r.icon,
    cells,
    o,
    s,
    L,
    box: { pref: L.pref, x0: L.at[0] - ((fx1 - fx0) / 2) * s, x1: L.at[0] + ((fx1 - fx0) / 2) * s, y0: L.at[1] - ((fy1 - fy0) / 2) * s, y1: L.at[1] + ((fy1 - fy0) / 2) * s },
    inFloor: (px, py) => on(Math.floor((px - o[0]) / s), Math.floor((py - o[1]) / s)),
    on,
  };
  placedCache.set(id, p);
  return p;
}

/** the floor of a room in cells; parity 0 or 1: only the even or the odd cells (a chequer), else all */
export function cellsPath(p: Placed, parity?: 0 | 1): string {
  let d = "";
  for (const [x, y] of p.cells) {
    if (parity !== undefined && (x + y) % 2 !== parity) continue;
    d += `M${f(p.o[0] + x * p.s)} ${f(p.o[1] + y * p.s)}h${f(p.s)}v${f(p.s)}h${f(-p.s)}z`;
  }
  return d;
}

/** the outline of a floor, in steps of its cells */
export function outlinePath(p: Placed): string {
  let d = "";
  const s = p.s;
  for (const [x, y] of p.cells) {
    const mx = p.o[0] + x * s,
      my = p.o[1] + y * s;
    if (!p.on(x, y - 1)) d += `M${f(mx)} ${f(my)}h${f(s)}`;
    if (!p.on(x, y + 1)) d += `M${f(mx)} ${f(my + s)}h${f(s)}`;
    if (!p.on(x - 1, y)) d += `M${f(mx)} ${f(my)}v${f(s)}`;
    if (!p.on(x + 1, y)) d += `M${f(mx + s)} ${f(my)}v${f(s)}`;
  }
  return d;
}

/** the stretches of the ways of the doors, without what lies under the rooms (with a gap m); `lit`: both rooms are open. only the rooms that are shown are walked round */
export function linkRuns(shown: (id: AtlasRoomId) => boolean, open: (id: AtlasRoomId) => boolean, m = 0.9): { a: AtlasRoomId; b: AtlasRoomId; lit: boolean; d: string }[] {
  const P = ATLAS_ROOM_IDS.filter(shown).map(placed);
  const under = (x: number, y: number) =>
    P.some((p) =>
      [
        [0, 0],
        [m, 0],
        [-m, 0],
        [0, m],
        [0, -m],
      ].some(([dx, dy]) => p.inFloor(x + dx, y + dy)),
    );
  const out: { a: AtlasRoomId; b: AtlasRoomId; lit: boolean; d: string }[] = [];
  for (const l of PLAN.links) {
    if (!shown(l.a) || !shown(l.b)) continue;
    const lit = open(l.a) && open(l.b);
    const dense: Pt[] = [];
    for (let i = 0; i < l.pts.length - 1; i++) {
      const [x0, y0] = l.pts[i],
        [x1, y1] = l.pts[i + 1];
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.2));
      for (let k = i ? 1 : 0; k <= n; k++) dense.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    let run: Pt[] = [];
    const flush = () => {
      if (run.length > 1) out.push({ a: l.a, b: l.b, lit, d: "M" + run.map((q) => q.map(f).join(" ")).join("L") });
      run = [];
    };
    for (const [x, y] of dense) {
      if (under(x, y)) flush();
      else run.push([x, y]);
    }
    flush();
  }
  return out;
}

/* ---------------------------------------------------------------- pictures */

export const ICONS = {
  crown: ["........", "#..##..#", "##.##.##", "########", "#.#..#.#", "########", "........", "........"],
  moon: ["...###..", "..##....", ".##.....", ".##.....", ".##.....", "..##....", "...###..", "........"],
  note: ["....###.", "....#.##", "....#..#", "....#...", "..###...", ".####...", "..##....", "........"],
  book: ["........", ".##..##.", "#..##..#", "#..##..#", "#..##..#", "#.####.#", ".##..##.", "........"],
  rabbit: [".#...#..", ".#...#..", ".##.##..", ".#####..", "##.#.##.", ".#####..", "..###...", "........"],
  leaf: ["...##...", "..####..", "...##...", ".#.##.#.", "..####..", "...##...", "...##...", "..####.."],
  scope: ["......##", ".....###", "....###.", "...###..", "..###...", ".#.#....", "#..#....", "..#.#..."],
  flame: ["...#....", "...##...", "..###.#.", ".#####..", ".######.", "########", ".######.", "..####.."],
  door: ["..####..", ".#....#.", "#......#", "#..##..#", "#..##..#", "#......#", "########", "........"],
  house: ["...##...", "..####..", ".######.", "########", ".#....#.", ".#.##.#.", ".#.##.#.", ".######."],
  tent: ["...#....", "...#....", "..###...", "..#.#...", ".#...#..", ".#.#.#..", "#..#..#.", "########"],
  chest: ["........", ".######.", "#......#", "########", "#..##..#", "#......#", "########", "........"],
  cat: ["#.....#.", "##...##.", "#######.", "#.#.#.#.", "#######.", ".#####..", ".#...#..", "........"],
} as const;
export type IconName = keyof typeof ICONS;

export function icon(name: IconName, cx: number, cy: number, px: number): string {
  let d = "";
  const x0 = cx - 4 * px,
    y0 = cy - 4 * px;
  ICONS[name].forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c === "#") d += `M${f(x0 + i * px)} ${f(y0 + j * px)}h${f(px)}v${f(px)}h${f(-px)}z`;
    }),
  );
  return d;
}

export const sparkle = (cx: number, cy: number, r: number, k = 0.18): string =>
  `M${f(cx)} ${f(cy - r)}Q${f(cx + r * k)} ${f(cy - r * k)} ${f(cx + r)} ${f(cy)}Q${f(cx + r * k)} ${f(cy + r * k)} ${f(cx)} ${f(cy + r)}Q${f(cx - r * k)} ${f(cy + r * k)} ${f(cx - r)} ${f(cy)}Q${f(cx - r * k)} ${f(cy - r * k)} ${f(cx)} ${f(cy - r)}Z`;

export function star5(cx: number, cy: number, r: number, inner = 0.45): string {
  const p: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    p.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`);
  }
  return "M" + p.join("L") + "Z";
}

export function wavyCircle(cx: number, cy: number, r: number, bumps = 14, amp = 0.08): string {
  const p: string[] = [];
  const n = bumps * 6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + amp * Math.sin(a * bumps));
    p.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`);
  }
  return "M" + p.join("L") + "Z";
}

/**
 * the trees of the atlas: the mixed wood (the owner's choice of 23.12.2026, variant Г of .local/atlas/trees.html), a round crown, a poplar, a fir in its own cooler green and a bush, with
 * their shares of the wood. letters: a the crown, b its light, d its shade, t the trunk
 */
export type Tree = { map: readonly string[]; fir: boolean };
export const TREES: readonly (Tree & { share: number })[] = [
  { map: ["..aaa..", ".abbaa.", "abbaaaa", "abaaaad", "aaaaaad", ".aaaad.", "..ddd..", "...t...", "...t..."], fir: false, share: 0.3 },
  { map: ["..aa..", ".abba.", ".abaa.", "abaaad", "abaaad", "aaaaad", ".aaad.", "..dd..", "..t...", "..t..."], fir: false, share: 0.2 },
  { map: ["...a...", "..aba..", "..aad..", ".abaad.", ".aaaad.", "abaaadd", "aaaaadd", "...t...", "...t..."], fir: true, share: 0.25 },
  { map: ["..aaaaaa..", ".abbaaaaa.", "abbaaaaaad", "aaaaaaaadd", ".aaaaaadd.", "..dddddd.."], fir: false, share: 0.25 },
];
/** the tree of the mixed wood for a number in [0, 1) */
export function pickTree(u: number): Tree {
  for (const t of TREES) {
    if (u < t.share) return t;
    u -= t.share;
  }
  return TREES[TREES.length - 1];
}

/** a pixel sprite: rows of letters, a colour for each letter; its middle at (cx, cy), px the size of a dot */
export function sprite(map: readonly string[], cx: number, cy: number, px: number, colors: Record<string, string>): string {
  return Object.entries(spriteInto({}, map, cx, cy, px, colors))
    .map(([c, p]) => `<path d="${p}" fill="${colors[c]}"/>`)
    .join("");
}
/** the dots of a pixel sprite added to the paths `d` by letter (many sprites in one path of each colour, as the wood of the whole map is drawn); gives `d` */
export function spriteInto(d: Record<string, string>, map: readonly string[], cx: number, cy: number, px: number, colors: Record<string, string>): Record<string, string> {
  const h = map.length,
    w = map[0].length,
    x0 = cx - (w / 2) * px,
    y0 = cy - (h / 2) * px;
  map.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (colors[c]) d[c] = (d[c] || "") + `M${f(x0 + i * px)} ${f(y0 + j * px)}h${f(px)}v${f(px)}h${f(-px)}z`;
    }),
  );
  return d;
}

/** the outline of a sprite in one paint (for its shadow) */
export function silhouette(map: readonly string[], cx: number, cy: number, px: number): string {
  const h = map.length,
    w = map[0].length,
    x0 = cx - (w / 2) * px,
    y0 = cy - (h / 2) * px;
  let d = "";
  map.forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c !== ".") d += `M${f(x0 + i * px)} ${f(y0 + j * px)}h${f(px)}v${f(px)}h${f(-px)}z`;
    }),
  );
  return d;
}

/** a row of numbers with a fixed seed, so the stars and the trees stand where they stood */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/** text that is safe in markup */
export const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ---------------------------------------------------------------- the village as the atlas draws it (x to the east, z to the south, in blocks of the world) */

export const VILLAGE = {
  square: { x0: -11, x1: 11, z0: 3, z1: 19 },
  roads: [
    { x: [-1, 1], z: [-11, 2] },
    { x: [-1, 1], z: [20, 50] },
    { x: [-41, -12], z: [18, 19] },
    { x: [12, 41], z: [18, 19] },
    { x: [12, 23], z: [3, 4] },
    { x: [-41, 41], z: [34, 35] },
    { x: [2, 23], z: [-11, -10] },
    { x: [21, 23], z: [-22, -12] },
    { x: [-1, 1], z: [-33, -12] },
  ] as { x: Pt; z: Pt }[],
  camp: [22, -27] as Pt,
  river: -17,
  beds: [
    [-9, 7],
    [9, 7],
    [-9, 15],
    [9, 15],
  ] as Pt[],
};
export const riverY = (x: number): number => VILLAGE.river + 1.6 * Math.sin(x / 9) + 0.8 * Math.sin(x / 3.7);

/* ---------------------------------------------------------------- the one rule of the labels (measured on what is drawn, in points of the screen) */
/*
 * data-ob="fill|stroke|both|box": a thing a label may not touch (fill and stroke by its real shape, box by its frame); data-k="label": a label; data-k="leader": the line of a note (data-to: the
 * room it goes to); data-pass: a thing a leader may cross (the water of the moat, a wall); data-deco: an ornament (stars, trees), taken from under the labels
 */

type El = SVGGraphicsElement & { dataset: DOMStringMap };

/** whether what is drawn can be measured here: in a test it cannot, and each label stands at its first place */
export const canMeasure = (el: Element): boolean =>
  typeof SVGGeometryElement !== "undefined" &&
  typeof SVGGeometryElement.prototype.isPointInFill === "function" &&
  typeof (el as SVGGraphicsElement).getBBox === "function" &&
  typeof (el as SVGGraphicsElement).getScreenCTM === "function";

/*
 * the rule is measured once and then counted: the frame of each thing on the screen is read once (a read makes the browser lay the page out, and a page laid out again for each place of
 * each label froze the game for seconds), and the shape of each thing is read once from its markup (a rect, a circle, the cells of a floor, a broken line) and met by plain geometry in its own
 * units. a label is laid out once for each way it is anchored; its other places are the same frame moved. only a thing of another shape is still asked of the browser, point by point.
 */

/**
 * the way from the units of a thing to the screen. a thing with no transform of its own has the way of what holds it, so it is read once for each group, and kept while the page is set
 * (until the end of the task: the next drawing, after a resize, reads it again)
 */
let ways = new WeakMap<Element, DOMMatrix | null>();
let waysKept = false;
function ctmOf(el: Element): DOMMatrix | null {
  if (!waysKept) {
    waysKept = true;
    queueMicrotask(() => {
      ways = new WeakMap();
      waysKept = false;
    });
  }
  const up = el.parentElement;
  const key = !el.hasAttribute("transform") && up && typeof (up as unknown as SVGGraphicsElement).getScreenCTM === "function" ? up : el;
  if (!ways.has(key)) ways.set(key, (key as SVGGraphicsElement).getScreenCTM?.() ?? null);
  return ways.get(key) ?? null;
}

/**
 * a label is measured by the letters themselves (a canvas measures a line of text without laying out the page): its frame in its own units when it stands at (x, y) with the anchor a, as
 * the browser gives it for a text (from the top of the face to its foot, from the start of the line to its end). every read of the page lays the whole page out again when anything in it
 * was changed, and the labels change it all the time, so the page is not asked. null where there is no canvas.
 */
let pen: CanvasRenderingContext2D | null | undefined;
let inherited = new WeakMap<Element, { family: string; weight: string; style: string }>();
let inheritedKept = false;
export function textFrame(root: Element, el: Element, x: number, y: number, a: string, scale: number): Box | null {
  if (pen === undefined) pen = typeof document !== "undefined" ? (document.createElement("canvas").getContext?.("2d") ?? null) : null;
  if (!pen || !(scale > 0)) return null;
  if (!inheritedKept) {
    inheritedKept = true;
    queueMicrotask(() => {
      inherited = new WeakMap();
      inheritedKept = false;
    });
  }
  let base = inherited.get(root);
  if (!base) {
    const cs = getComputedStyle(root);
    inherited.set(root, (base = { family: cs.fontFamily, weight: cs.fontWeight, style: cs.fontStyle }));
  }
  const fs = parseFloat(el.getAttribute("font-size") ?? "");
  if (!(fs > 0)) return null;
  // measured at its size on the screen, where the letters are drawn
  pen.font = `${el.getAttribute("font-style") ?? base.style} ${el.getAttribute("font-weight") ?? base.weight} ${fs * scale}px ${base.family}`;
  const spans = [...el.querySelectorAll("tspan")];
  const lines = spans.length ? spans.map((t) => ({ s: t.textContent ?? "", dy: parseFloat(t.getAttribute("dy") ?? "0") || 0 })) : [{ s: el.textContent ?? "", dy: 0 }];
  const k = a === "middle" ? 0.5 : a === "end" ? 1 : 0;
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    ly = y;
  for (const { s, dy } of lines) {
    ly += dy;
    const t = pen.measureText(s);
    const w = t.width / scale;
    x0 = Math.min(x0, x - w * k);
    x1 = Math.max(x1, x - w * k + w);
    y0 = Math.min(y0, ly - t.fontBoundingBoxAscent / scale);
    y1 = Math.max(y1, ly + t.fontBoundingBoxDescent / scale);
  }
  return Number.isFinite(x0) && Number.isFinite(y0) ? { x0, y0, x1, y1 } : null;
}

/** the frame of a thing on the screen, read once (a label sets its own, as it is moved) */
const frames = new WeakMap<Element, Box>();
/** the frame of a label in its own units, as it was set (for the leader of a note) */
const ownFrames = new WeakMap<Element, Box>();
const readFrame = (el: Element): Box => {
  // a thing is read the way a label is measured: its own frame through the matrix of the screen. the frame the browser gives for the box of an element also takes in the turn and the
  // scale of the book round it (the cover opening, a leaf in the air), which a label's matrix does not, and the two did not meet (the castle's name over the camp, a name of a room
  // over the towers of the gate, 24.12.2026)
  const g = el as SVGGraphicsElement;
  const m = el.tagName !== "text" && typeof g.getBBox === "function" ? ctmOf(el) : null;
  if (m) {
    const bb = g.getBBox();
    // the matrix of its parent, or its own where it has a transform of its own (`ctmOf`)
    const own = m;
    const pts = [
      [bb.x, bb.y],
      [bb.x + bb.width, bb.y],
      [bb.x, bb.y + bb.height],
      [bb.x + bb.width, bb.y + bb.height],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(own));
    return { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
  }
  const r = el.getBoundingClientRect();
  const b = { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom };
  if (el.tagName === "text") {
    const m = ctmOf(el);
    const fs = (parseFloat(el.getAttribute("font-size") ?? "") || parseFloat(getComputedStyle(el).fontSize)) * (m ? Math.hypot(m.a, m.b) : 1);
    b.y0 += fs * 0.2;
    b.y1 -= fs * 0.06;
  }
  return b;
};
const box = (el: Element): Box => {
  let b = frames.get(el);
  if (!b) frames.set(el, (b = readFrame(el)));
  return b;
};
const grow = (b: Box, p: number): Box => ({ x0: b.x0 - p, y0: b.y0 - p, x1: b.x1 + p, y1: b.y1 + p });
const meet = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const within = (a: Box, b: Box) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;

/* ---- plain geometry: a frame (x0 y0 x1 y1), a point, a stretch */

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** from a point to a frame (0 inside it) */
const ptBox = (x: number, y: number, b: Box) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
/** between two frames (0 when they meet) */
const boxBox = (a: Box, b: Box) => Math.hypot(Math.max(b.x0 - a.x1, 0, a.x0 - b.x1), Math.max(b.y0 - a.y1, 0, a.y0 - b.y1));
/** from a point to a stretch */
function ptSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax,
    dy = by - ay,
    l = dx * dx + dy * dy;
  const t = l ? clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
/** whether a stretch goes through a frame (Liang and Barsky) */
function segCrosses(ax: number, ay: number, bx: number, by: number, b: Box): boolean {
  let t0 = 0,
    t1 = 1;
  const dx = bx - ax,
    dy = by - ay;
  for (const [p, q] of [
    [-dx, ax - b.x0],
    [dx, b.x1 - ax],
    [-dy, ay - b.y0],
    [dy, b.y1 - ay],
  ]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}
/** from a stretch to a frame (0 when it goes through it) */
const segBox = (ax: number, ay: number, bx: number, by: number, b: Box) =>
  segCrosses(ax, ay, bx, by, b)
    ? 0
    : Math.min(ptBox(ax, ay, b), ptBox(bx, by, b), ptSeg(b.x0, b.y0, ax, ay, bx, by), ptSeg(b.x1, b.y0, ax, ay, bx, by), ptSeg(b.x0, b.y1, ax, ay, bx, by), ptSeg(b.x1, b.y1, ax, ay, bx, by));
const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
/** between two stretches (0 when they cross) */
function segSeg(a: readonly number[], b: readonly number[]): number {
  const [ax, ay, bx, by] = a,
    [cx, cy, dx, dy] = b;
  if (side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0) return 0;
  return Math.min(ptSeg(ax, ay, cx, cy, dx, dy), ptSeg(bx, by, cx, cy, dx, dy), ptSeg(cx, cy, ax, ay, bx, by), ptSeg(dx, dy, ax, ay, bx, by));
}
/** whether a point lies in a frame with round corners of radius r */
const inRound = (x: number, y: number, b: Box, r: number) => b.x1 - b.x0 >= 2 * r && b.y1 - b.y0 >= 2 * r && ptBox(x, y, { x0: b.x0 + r, y0: b.y0 + r, x1: b.x1 - r, y1: b.y1 - r }) <= r;

/**
 * the shape of a thing in its own units: whether its fill or its stroke meets a frame (`meets`) or comes within g of a stretch (`near`), and for a floor whether a frame lies whole on it
 * (`holds`). `m` takes its units to the screen (a scale and a shift: a thing that is turned has no shape here and is asked of the browser).
 */
type Shape = {
  m: { a: number; d: number; e: number; f: number };
  meets: (fill: boolean, stroke: boolean, r: Box) => boolean;
  near: (fill: boolean, stroke: boolean, s: readonly number[], g: number) => boolean;
  holds?: (r: Box) => boolean;
};

function roundRectShape(x: number, y: number, w: number, h: number, rx: number, hw: number): Omit<Shape, "m"> {
  const r = clamp(rx, 0, Math.min(w, h) / 2);
  const core: Box = { x0: x + r, y0: y + r, x1: x + w - r, y1: y + h - r };
  // the inside of the stroke, shrunk by g: a point there is clear of it
  const clear = (px: number, py: number, g: number) => inRound(px, py, { x0: x + hw + g, y0: y + hw + g, x1: x + w - hw - g, y1: y + h - hw - g }, Math.max(r - hw - g, 0));
  return {
    meets: (fill, stroke, q) => {
      const d = boxBox(q, core);
      if (fill && d <= r) return true;
      return stroke && d <= r + hw && !(clear(q.x0, q.y0, 0) && clear(q.x1, q.y0, 0) && clear(q.x0, q.y1, 0) && clear(q.x1, q.y1, 0));
    },
    near: (fill, stroke, [ax, ay, bx, by], g) => {
      const d = segBox(ax, ay, bx, by, core);
      if (fill && d <= r + g) return true;
      return stroke && d <= r + hw + g && !(clear(ax, ay, g) && clear(bx, by, g));
    },
  };
}

function circleShape(cx: number, cy: number, r: number, hw: number): Omit<Shape, "m"> {
  const far = (q: Box) => Math.max(Math.hypot(q.x0 - cx, q.y0 - cy), Math.hypot(q.x1 - cx, q.y0 - cy), Math.hypot(q.x0 - cx, q.y1 - cy), Math.hypot(q.x1 - cx, q.y1 - cy));
  return {
    meets: (fill, stroke, q) => {
      const d = ptBox(cx, cy, q);
      return (fill && d <= r) || (stroke && d <= r + hw && far(q) >= r - hw);
    },
    near: (fill, stroke, [ax, ay, bx, by], g) => {
      const d = ptSeg(cx, cy, ax, ay, bx, by);
      return (fill && d <= r + g) || (stroke && d <= r + hw + g && Math.max(Math.hypot(ax - cx, ay - cy), Math.hypot(bx - cx, by - cy)) >= r - hw - g);
    },
  };
}

/** the floor of a room by its cells: its fill is the cells, its outline the edges between a cell of the floor and one that is not */
function floorShape(p: Placed, hw: number): Omit<Shape, "m"> {
  const s = p.s,
    [ox, oy] = p.o;
  // the cells a frame lies on: none, some, or all of them on the floor
  const count = (q: Box): { on: number; all: number } => {
    const i0 = Math.floor((q.x0 - ox) / s),
      i1 = Math.floor((q.x1 - ox) / s),
      j0 = Math.floor((q.y0 - oy) / s),
      j1 = Math.floor((q.y1 - oy) / s);
    let on = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (p.on(i, j)) on++;
    return { on, all: (i1 - i0 + 1) * (j1 - j0 + 1) };
  };
  const meets = (fill: boolean, stroke: boolean, q: Box) => {
    if (fill && count(q).on > 0) return true;
    if (!stroke) return false;
    const c = count(grow(q, hw));
    return c.on > 0 && c.on < c.all;
  };
  return {
    meets,
    near: (fill, stroke, [ax, ay, bx, by], g) => {
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (s / 3)));
      for (let k = 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n,
          y = ay + ((by - ay) * k) / n;
        if (meets(fill, stroke, { x0: x - g, y0: y - g, x1: x + g, y1: y + g })) return true;
      }
      return false;
    },
    holds: (q) => {
      const c = count(q);
      return c.on === c.all;
    },
  };
}

/** the stretches of a path drawn of straight lines only (M L H V Z), or null */
function stretches(d: string): number[][] | null {
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g);
  if (!tok) return null;
  const out: number[][] = [];
  let x = 0,
    y = 0,
    sx = 0,
    sy = 0,
    cmd = "",
    i = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    if (!/^[MmLlHhVvZz]$/.test(cmd)) return null;
    const rel = cmd === cmd.toLowerCase();
    const was = [x, y];
    if (cmd === "Z" || cmd === "z") {
      if (x !== sx || y !== sy) out.push([x, y, sx, sy]);
      x = sx;
      y = sy;
      continue;
    }
    if (i >= tok.length || Number.isNaN(Number(tok[i]))) return null;
    if (cmd === "M" || cmd === "m") {
      x = num() + (rel ? x : 0);
      y = num() + (rel ? y : 0);
      sx = x;
      sy = y;
      // the pairs after a move are lines
      cmd = rel ? "l" : "L";
      continue;
    }
    if (cmd === "L" || cmd === "l") {
      x = num() + (rel ? x : 0);
      y = num() + (rel ? y : 0);
    } else if (cmd === "H" || cmd === "h") x = num() + (rel ? x : 0);
    else y = num() + (rel ? y : 0);
    out.push([was[0], was[1], x, y]);
  }
  return out;
}

function lineShape(segs: number[][], hw: number): Omit<Shape, "m"> {
  const spans = segs.map(([ax, ay, bx, by]) => ({ x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by) }));
  return {
    meets: (_fill, stroke, q) => stroke && segs.some((s, k) => boxBox(spans[k], q) <= hw && segBox(s[0], s[1], s[2], s[3], q) <= hw),
    near: (_fill, stroke, t, g) => {
      if (!stroke) return false;
      const span = { x0: Math.min(t[0], t[2]), y0: Math.min(t[1], t[3]), x1: Math.max(t[0], t[2]), y1: Math.max(t[1], t[3]) };
      return segs.some((s, k) => boxBox(spans[k], span) <= hw + g && segSeg(s, t) <= hw + g);
    },
  };
}

const shapes = new WeakMap<Element, Shape | null>();
const num = (el: Element, a: string, d = 0) => {
  const v = parseFloat(el.getAttribute(a) ?? "");
  return Number.isFinite(v) ? v : d;
};
/** the shape of a thing, read once; null for a thing that has none here (it is asked of the browser) */
function shapeOf(el: El): Shape | null {
  if (shapes.has(el)) return shapes.get(el) ?? null;
  let out: Shape | null = null;
  const m = ctmOf(el);
  if (m && Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9 && m.a && m.d) {
    const hw = num(el, "stroke-width", 1) / 2;
    const mode = el.dataset.ob;
    let s: Omit<Shape, "m"> | null = null;
    if (el.tagName === "rect") s = roundRectShape(num(el, "x"), num(el, "y"), num(el, "width"), num(el, "height"), num(el, "rx", num(el, "ry")), hw);
    else if (el.tagName === "circle") s = circleShape(num(el, "cx"), num(el, "cy"), num(el, "r"), hw);
    else if (el.tagName === "path") {
      const floor = el.dataset.floor as AtlasRoomId | undefined;
      if (floor && (ATLAS_ROOM_IDS as readonly string[]).includes(floor) && (mode === "fill" || mode === "stroke")) s = floorShape(placed(floor), mode === "stroke" ? hw : 0);
      else if (mode === "stroke") {
        const segs = stretches(el.getAttribute("d") ?? "");
        if (segs) s = lineShape(segs, hw);
      }
    }
    if (s) out = { m: { a: m.a, d: m.d, e: m.e, f: m.f }, ...s };
  }
  shapes.set(el, out);
  return out;
}
/** a frame of the screen in the units of a shape */
const toUnits = (sh: Shape, R: Box): Box => {
  const { a, d, e, f: ff } = sh.m;
  const x0 = (R.x0 - e) / a,
    x1 = (R.x1 - e) / a,
    y0 = (R.y0 - ff) / d,
    y1 = (R.y1 - ff) / d;
  return { x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) };
};

/** a point of the screen on a thing of another shape, asked of the browser */
function pointOn(el: Element, mode: string, sx: number, sy: number): boolean {
  const g = el as SVGGeometryElement;
  const m = ctmOf(el);
  if (!m || typeof g.isPointInFill !== "function") return false;
  const p = new DOMPoint(sx, sy).matrixTransform(m.inverse());
  if ((mode === "fill" || mode === "both") && g.isPointInFill(p)) return true;
  if ((mode === "stroke" || mode === "both") && g.isPointInStroke(p)) return true;
  return false;
}

/** a thing a label may not touch, with what is asked of it read once */
type Ob = { o: El; mode: string; owner?: string; k?: string; floor?: string; pass: boolean };
const obstacles = (root: Element): Ob[] =>
  [...root.querySelectorAll<El>("[data-ob]")].map((o) => ({ o, mode: o.dataset.ob || "box", owner: o.dataset.owner, k: o.dataset.k, floor: o.dataset.floor, pass: o.dataset.pass !== undefined }));

function touches(el: El, mode: string, R: Box): boolean {
  const b = box(el);
  const sw = mode === "stroke" || mode === "both" ? 8 : 0.5;
  if (!meet(grow(b, sw), R)) return false;
  if (mode === "box" || typeof (el as unknown as SVGGeometryElement).isPointInFill !== "function") return true;
  if (within(b, R)) return true;
  const sh = shapeOf(el);
  if (sh) return sh.meets(mode === "fill" || mode === "both", mode === "stroke" || mode === "both", toUnits(sh, R));
  for (let x = R.x0; x <= R.x1; x += 1) if (pointOn(el, mode, x, R.y0) || pointOn(el, mode, x, R.y1)) return true;
  for (let y = R.y0; y <= R.y1; y += 1) if (pointOn(el, mode, R.x0, y) || pointOn(el, mode, R.x1, y)) return true;
  for (let y = R.y0 + 2; y < R.y1; y += 2.5) for (let x = R.x0 + 2; x < R.x1; x += 2.5) if (pointOn(el, mode, x, y)) return true;
  return false;
}

/** how many things a label with the frame R (on the screen, with its room round it) touches */
/** the things a label is set among: not itself, not what holds it, not the leader of its own note */
const labelObstacles = (obs: readonly Ob[], el: El): Ob[] => {
  const owner = el.dataset.owner;
  return obs.filter(({ o, owner: ow, k }) => !(o === el || el.contains(o) || o.contains(el)) && !(ow && ow === owner && k === "leader"));
};

function labelHits(obs: readonly Ob[], el: El, R: Box): number {
  let n = 0;
  const inside = el.dataset.inside !== undefined,
    owner = el.dataset.owner;
  for (const { o, mode, floor } of obs) {
    // a label inside its own room: allowed when it lies whole on the floor of the room, with room round it
    if (inside && floor && floor === owner) {
      if (mode === "stroke") continue;
      const sh = shapeOf(o);
      let all = true;
      if (sh?.holds) all = sh.holds(toUnits(sh, R));
      else {
        for (let x = R.x0; x <= R.x1 && all; x += 1.5) all = pointOn(o, "fill", x, R.y0) && pointOn(o, "fill", x, R.y1);
        for (let y = R.y0; y <= R.y1 && all; y += 1.5) all = pointOn(o, "fill", R.x0, y) && pointOn(o, "fill", R.x1, y);
      }
      if (!all) n++;
      continue;
    }
    if (touches(o, mode, R)) n++;
  }
  return n;
}

export type Cand = readonly [number, number, ("start" | "middle" | "end")?];

const setAt = (el: Element, x: number, y: number, anchor?: string) => {
  el.setAttribute("x", String(f(x)));
  el.setAttribute("y", String(f(y)));
  if (anchor) el.setAttribute("text-anchor", anchor);
  for (const t of el.querySelectorAll("tspan[data-dx]")) t.setAttribute("x", String(f(x)));
};

/** sets a label at the first free place of a list; false (and the place that touches least) when none is free */
export function place(root: Element, el: El, cands: readonly Cand[], pad = 3): boolean {
  if (!canMeasure(el)) {
    const [x, y, a] = cands[0];
    setAt(el, x, y, a);
    el.dataset.ob = "box";
    return true;
  }
  const obs = labelObstacles(obstacles(root), el);
  // the label is laid out once for each way it is anchored; at another place its frame is the same, moved
  const m0 = ctmOf(el);
  const m = m0 && !m0.b && !m0.c ? m0 : null;
  const read = new Map<string, { x: number; y: number; b: Box; own?: Box }>();
  let anchor = el.getAttribute("text-anchor") ?? "start";
  const fs = parseFloat(el.getAttribute("font-size") ?? "") || 0;
  /** the frame of the label on the screen when it stands at c, and in its own units (when it was measured on the ruler) */
  const frameAt = (c: Cand): { b: Box; own?: Box } => {
    const a = c[2] ?? anchor;
    anchor = a;
    const r = read.get(a);
    if (!r || !m) {
      // the label is measured by its letters, and stays where it is until its place is chosen
      const L = m && fs ? textFrame(root, el, c[0], c[1], a, Math.abs(m.a)) : null;
      let b: Box, own: Box | undefined;
      if (L && m) {
        own = L;
        const xa = m.a * own.x0 + m.e,
          xb = m.a * own.x1 + m.e,
          ya = m.d * own.y0 + m.f,
          yb = m.d * own.y1 + m.f;
        // as readFrame: the frame of the letters without the room over the capitals and under the line
        const k = fs * Math.abs(m.a);
        b = { x0: Math.min(xa, xb), x1: Math.max(xa, xb), y0: Math.min(ya, yb) + k * 0.2, y1: Math.max(ya, yb) - k * 0.06 };
      } else {
        setAt(el, c[0], c[1], a);
        b = readFrame(el);
      }
      read.set(a, { x: c[0], y: c[1], b, own });
      return { b, own };
    }
    const dx = (c[0] - r.x) * m.a,
      dy = (c[1] - r.y) * m.d;
    const ox = c[0] - r.x,
      oy = c[1] - r.y;
    return {
      b: { x0: r.b.x0 + dx, y0: r.b.y0 + dy, x1: r.b.x1 + dx, y1: r.b.y1 + dy },
      own: r.own && { x0: r.own.x0 + ox, y0: r.own.y0 + oy, x1: r.own.x1 + ox, y1: r.own.y1 + oy },
    };
  };
  let best: { c: Cand; n: number; b: Box; own?: Box; a: string } | null = null;
  for (const c of cands) {
    const { b, own } = frameAt(c);
    const n = labelHits(obs, el, grow(b, pad));
    if (!best || n < best.n) best = { c, n, b, own, a: anchor };
    if (!n) break;
  }
  if (best) {
    setAt(el, best.c[0], best.c[1], best.a);
    frames.set(el, best.b);
    if (best.own) ownFrames.set(el, best.own);
  }
  el.dataset.ob = "box";
  return !!best && best.n === 0;
}

/** the ends of each leader on the screen, as it was set (a leader is one straight stretch) */
const leaderEnds = new WeakMap<Element, readonly number[]>();

/** points along a stretch of the screen, a step apart */
function along(s: readonly number[], step = 1.5): { x: number; y: number }[] {
  const [ax, ay, bx, by] = s;
  const len = Math.hypot(bx - ax, by - ay);
  const pts: { x: number; y: number }[] = [];
  for (let t = 0; t <= len; t += step) pts.push({ x: ax + ((bx - ax) * t) / (len || 1), y: ay + ((by - ay) * t) / (len || 1) });
  return pts;
}

/** how many things a leader (the stretch s on the screen) runs over */
type LeaderOb = { o: El; mode: string; b: Box };
/** the things a leader may not run over, with their frames grown: not itself, not what it may cross, not the room it goes to, not its own note */
function leaderObstacles(obs: readonly Ob[], ln: El): LeaderOb[] {
  const to = ln.dataset.to,
    owner = ln.dataset.owner;
  return obs
    .filter(({ o, pass, floor, owner: ow }) => !(o === ln || pass || (to && floor === to) || (ow && ow === owner)))
    .map(({ o, mode }) => ({ o, mode, b: grow(box(o), mode === "stroke" || mode === "both" ? 8 : 4) }));
}

function leaderHits(obs: readonly LeaderOb[], s: readonly number[]): number {
  let n = 0;
  let pts: { x: number; y: number }[] | null = null;
  for (const { o, mode, b } of obs) {
    // the points of the leader must come into its frame (inside it, not on its edge)
    if (!segCrosses(s[0], s[1], s[2], s[3], b)) continue;
    pts ??= along(s);
    if (!pts.some((p) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1)) continue;
    if (mode === "box" || typeof (o as unknown as SVGGeometryElement).isPointInFill !== "function") {
      n++;
      continue;
    }
    const sh = shapeOf(o);
    if (sh) {
      const { a, d, e, f: ff } = sh.m;
      if (sh.near(mode === "fill" || mode === "both", mode === "stroke" || mode === "both", [(s[0] - e) / a, (s[1] - ff) / d, (s[2] - e) / a, (s[3] - ff) / d], 2.5 / Math.abs(a))) n++;
      continue;
    }
    const bad = pts.some((p) => {
      if (!(p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1)) return false;
      return [
        [0, 0],
        [2.5, 0],
        [-2.5, 0],
        [0, 2.5],
        [0, -2.5],
      ].some(([dx, dy]) => pointOn(o, mode, p.x + dx, p.y + dy));
    });
    if (bad) n++;
  }
  return n;
}

const NS = "http://www.w3.org/2000/svg";

/** a strip of paper under a label set over the drawing (trees, a field), so its letters are read on a light ground; laid under it in the same group */
export function bandUnder(el: El, fill: string, opacity: number): void {
  if (typeof (el as SVGGraphicsElement).getBBox !== "function" || !el.parentNode) return;
  const b = (el as SVGGraphicsElement).getBBox();
  if (!(b.width > 0)) return;
  const fs = parseFloat(el.getAttribute("font-size") ?? "") || b.height;
  const padX = fs * 0.35,
    padY = fs * 0.08;
  const r = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  r.setAttribute("x", String(f(b.x - padX)));
  r.setAttribute("y", String(f(b.y + fs * 0.12 - padY)));
  r.setAttribute("width", String(f(b.width + padX * 2)));
  r.setAttribute("height", String(f(b.height - fs * 0.12 + padY * 2)));
  r.setAttribute("rx", String(f(fs * 0.3)));
  r.setAttribute("fill", fill);
  r.setAttribute("opacity", String(opacity));
  r.setAttribute("data-band", "");
  el.parentNode.insertBefore(r, el);
}

/** a text of one line or more; attrs are its attributes, lh the step of its lines */
export function makeText(parent: Element, lines: readonly string[], attrs: Record<string, string | number | null | undefined>, lh = 0): El {
  const t = document.createElementNS(NS, "text") as unknown as El;
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) t.setAttribute(k, String(v));
  if (lines.length === 1) t.textContent = lines[0];
  else
    lines.forEach((s, i) => {
      const sp = document.createElementNS(NS, "tspan");
      sp.setAttribute("data-dx", "");
      sp.setAttribute("x", "0");
      sp.setAttribute("dy", String(i ? f(lh) : 0));
      sp.textContent = s;
      t.appendChild(sp);
    });
  t.dataset.k = "label";
  parent.appendChild(t);
  return t;
}

/** the lines that must end by a width of their own (data-fit, in units of the page): a long one is made smaller, to three quarters at most, and is pressed together when that is not enough */
export function fitTexts(root: Element): void {
  for (const el of root.querySelectorAll<SVGTextElement>("text[data-fit]")) {
    if (typeof el.getComputedTextLength !== "function") continue;
    const room = Number(el.dataset.fit);
    const len = el.getComputedTextLength();
    if (!len || !(room > 0) || len <= room) continue;
    const fs = Number(el.getAttribute("font-size")) || 15;
    el.setAttribute("font-size", String(f(Math.max((fs * room) / len, fs * 0.75))));
    if (el.getComputedTextLength() > room) {
      el.setAttribute("textLength", String(f(room)));
      el.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
  }
}

/** the places round a box by the one rule: under its middle, over it, to the right, to the left */
export function around(b: Box, n: number, fs: number, lh: number, gap: number): Cand[] {
  const cx = (b.x0 + b.x1) / 2,
    cy = (b.y0 + b.y1) / 2,
    mid = cy + fs * 0.32 - ((n - 1) * lh) / 2;
  const below = b.y1 + gap + fs * 0.74,
    above = b.y0 - gap - fs * 0.2 - (n - 1) * lh;
  if (b.pref === "above")
    return [
      [cx, above, "middle"],
      [b.x0, above, "start"],
      [b.x1, above, "end"],
      [cx, below, "middle"],
      [b.x1 + gap, mid, "start"],
      [b.x0 - gap, mid, "end"],
    ];
  return [
    [cx, below, "middle"],
    [cx, above, "middle"],
    [b.x1 + gap, mid, "start"],
    [b.x0 - gap, mid, "end"],
    [b.x0, below, "start"],
    [b.x1, below, "end"],
    [b.x0, above, "start"],
    [b.x1, above, "end"],
  ];
}

/** the labels of the rooms on the plan, in one order; the big rooms are named inside when a name fits there */
export function roomLabels(
  root: Element,
  opt: {
    g: Element;
    fs: number;
    lh: number;
    gap: number;
    pad: number;
    ids: readonly AtlasRoomId[];
    names: (id: AtlasRoomId) => string[][];
    attrs: (id: AtlasRoomId, inside: boolean) => Record<string, string | number | null | undefined>;
    boxOf: (p: Placed) => Box;
  },
): void {
  const order: AtlasRoomId[] = ["throne", "vestibule", "nest", "kitchen", "library", "bedroom", "music", "greenhouse", "tower"];
  // a name is read as the name of the room it stands nearest: a place round a room that is as near another room is not taken (the coordinator's word of 24.12.2026, the names
  // of the throne room and of the hall stood in a stack between the two)
  const boxes = new Map(order.map((id) => [id, opt.boxOf(placed(id))] as const));
  const nearest = (id: AtlasRoomId, lines: string[]) => {
    const wide = Math.max(...lines.map((l) => l.length)) * opt.fs * 0.55;
    return (c: Cand): boolean => {
      const cx = c[2] === "start" ? c[0] + wide / 2 : c[2] === "end" ? c[0] - wide / 2 : c[0];
      const cy = c[1] - opt.fs * 0.32 + ((lines.length - 1) * opt.lh) / 2;
      const own = boxes.get(id) as Box;
      const mine = ptBox(cx, cy, own);
      return order.every((o) => o === id || ptBox(cx, cy, boxes.get(o) as Box) > mine * 2 + opt.fs);
    };
  };
  // a place is also asked of the page itself, as the eye sees it: the name set there, its frame on the screen beside the frames of the things kept off and of the names set
  // already (the measure of the frames above let a name of a room stand on the towers of the gate, 24.12.2026)
  const things = canMeasure(opt.g) ? [...root.querySelectorAll<Element>('[data-ob="box"]')].filter((o) => o.tagName !== "text" && !o.closest('[data-part="labels"]')).map((o) => o.getBoundingClientRect()) : [];
  /** how many things and names a name set at c covers on the screen */
  const seenHits = (el: El, c: Cand): number => {
    if (!things.length) return 0;
    setAt(el, c[0], c[1], c[2]);
    const L = el.getBoundingClientRect();
    const hit = (q: DOMRect) => q.width > 0 && L.left < q.right + 1 && q.left < L.right + 1 && L.top < q.bottom + 1 && q.top < L.bottom + 1;
    return things.filter(hit).length + [...opt.g.querySelectorAll("text")].filter((t) => t !== el && hit(t.getBoundingClientRect())).length;
  };
  const seenClean = (el: El) => (c: Cand): boolean => seenHits(el, c) === 0;
  // a name written inside a room keeps within its floor, end to end (the tail of «Тронный зал» stood past the hall on a phone, 24.12.2026)
  const withinFloor = (el: El, p: Placed): boolean => {
    if (typeof (el as SVGGraphicsElement).getBBox !== "function") return true;
    const t = (el as SVGGraphicsElement).getBBox(),
      b = opt.boxOf(p),
      m = 0;
    return !(t.width > 0) || (t.x >= b.x0 - m && t.x + t.width <= b.x1 + m);
  };
  const roundOf = (id: AtlasRoomId, p: Placed, lines: string[]): Cand[] => {
    const all = around(opt.boxOf(p), lines.length, opt.fs, opt.lh, opt.gap);
    const clear = all.filter(nearest(id, lines));
    return clear.length ? clear : all;
  };
  for (const id of order) {
    if (!opt.ids.includes(id)) continue;
    const p = placed(id);
    let ok = false;
    if (p.L.inside)
      for (const lines of opt.names(id).filter((v) => v.length === 1)) {
        const el = makeText(opt.g, lines, opt.attrs(id, true), opt.lh);
        el.dataset.owner = id;
        el.dataset.inside = "";
        if (place(root, el, [[p.L.inside[0], p.L.inside[1], "middle"]], opt.pad) && withinFloor(el, p)) {
          ok = true;
          break;
        }
        el.remove();
      }
    if (!ok)
      for (const lines of opt.names(id)) {
        const el = makeText(opt.g, lines, opt.attrs(id, false), opt.lh);
        el.dataset.owner = id;
        // only the places that are this room's own: where none is clean, the next way of breaking the name is tried
        const own = around(opt.boxOf(p), lines.length, opt.fs, opt.lh, opt.gap).filter(nearest(id, lines)).filter(seenClean(el));
        if (own.length && place(root, el, own, opt.pad)) {
          ok = true;
          break;
        }
        el.remove();
      }
    // no clean place of its own round the room (the hall on a phone: the throne room's name above it, the lamps at its sides, the gate below): the name is written inside the room,
    // in its lines, along the upper or the lower edge of its floor
    // a name of one line is also tried broken in two at the space nearest its middle ("Hall / d'entrée")
    const broken = (v: string[]): string[][] => {
      if (v.length !== 1 || !v[0].includes(" ")) return [];
      const s = v[0];
      const cut = [...s].map((c, i) => (c === " " ? i : -1)).filter((i) => i > 0).sort((a, z) => Math.abs(a - s.length / 2) - Math.abs(z - s.length / 2))[0];
      return [[s.slice(0, cut), s.slice(cut + 1)]];
    };
    // at most two lines, clear of the medal of the room as it is seen (a name lying on its floor is let over the floor, not over the medal: «Salle / du / trône»), a little
    // smaller if it must be
    if (!ok && p.L.inside)
      // at full size only: 0.88 of the size on a phone came out about 10.5 px on the screen, too small to read (24.12.2026); where it does not fit, the name goes outside
      outer: for (const s of [1])
        for (const lines of [...opt.names(id), ...opt.names(id).flatMap(broken)]) {
          const n = lines.length;
          if (n > 2) continue;
          const fs = opt.fs * s,
            lh = opt.lh * s;
          const b = opt.boxOf(p);
          const cx = (b.x0 + b.x1) / 2;
          const [ix, iy] = p.L.inside;
          const spots: Cand[] = [
            [ix, iy - ((n - 1) * lh) / 2 + fs * 0.3, "middle"],
            [ix, iy - ((n - 1) * lh) / 2 + fs * 0.7, "middle"],
            [cx, b.y1 - fs * 0.45 - (n - 1) * lh, "middle"],
            [cx, b.y0 + fs * 1.05, "middle"],
          ];
          const el = makeText(opt.g, lines, { ...opt.attrs(id, true), "font-size": f(fs) }, lh);
          el.dataset.owner = id;
          el.dataset.inside = "";
          const clean = spots.filter(seenClean(el));
          if (clean.length && place(root, el, clean, opt.pad) && withinFloor(el, p)) {
            ok = true;
            break outer;
          }
          el.remove();
        }
    if (!ok && things.length) {
      // still no clean place: every way of writing the name, round the room and inside it, is set on the page, and the one that covers the fewest things and names is kept
      let best: { lines: string[]; c: Cand; inside: boolean; n: number } | null = null;
      for (const lines of [...opt.names(id), ...opt.names(id).flatMap(broken)]) {
        const n = lines.length;
        if (n > 2) continue;
        const b = opt.boxOf(p);
        const spots: [Cand, boolean][] = [
          ...around(b, n, opt.fs, opt.lh, opt.gap)
            .filter(nearest(id, lines))
            .map((c) => [c, false] as [Cand, boolean]),
          ...(p.L.inside ? ([[[p.L.inside[0], p.L.inside[1] - ((n - 1) * opt.lh) / 2 + opt.fs * 0.3, "middle"], true]] as [Cand, boolean][]) : []),
        ];
        const el = makeText(opt.g, lines, opt.attrs(id, false), opt.lh);
        for (const [c, inside] of spots) {
          const hits = seenHits(el, c);
          if (inside && !withinFloor(el, p)) continue;
          if (!best || hits < best.n) best = { lines, c, inside, n: hits };
        }
        el.remove();
      }
      if (best) {
        const el = makeText(opt.g, best.lines, opt.attrs(id, best.inside), opt.lh);
        el.dataset.owner = id;
        if (best.inside) el.dataset.inside = "";
        place(root, el, [best.c], opt.pad);
        // a name set outside, beside its room: a thin line to the room shows whose it is (the throne room on a phone, where two lines do not fit under the medal)
        if (!best.inside) {
          const fill = String(opt.attrs(id, false).fill ?? "currentColor");
          leader(root, opt.g, el, opt.boxOf(p), "room-" + id, { stroke: fill, "stroke-width": f(opt.fs * 0.07), fill: "none", opacity: 0.75 });
        }
        ok = true;
      }
    }
    if (!ok) {
      const lines = opt.names(id)[0];
      const el = makeText(opt.g, lines, opt.attrs(id, false), opt.lh);
      el.dataset.owner = id;
      place(root, el, roundOf(id, p, lines), opt.pad);
    }
  }
}

/** the leader from a note to what it is about: the shortest clean line from an edge of the note to an edge of the thing */
export function leader(root: Element, g: Element, note: El, target: Box, toId: string, attrs: Record<string, string | number>, endDot?: (x: number, y: number) => string): boolean {
  if (!canMeasure(note)) return true;
  const own = ownFrames.get(note);
  const nb = own ? { x: own.x0, y: own.y0, width: own.x1 - own.x0, height: own.y1 - own.y0 } : note.getBBox(),
    m = 1.2;
  const starts: Pt[] = [
    [nb.x + nb.width / 2, nb.y + nb.height + m],
    [nb.x + nb.width / 2, nb.y - m],
    [nb.x - m, nb.y + nb.height / 2],
    [nb.x + nb.width + m, nb.y + nb.height / 2],
    [nb.x + nb.width * 0.2, nb.y + nb.height + m],
    [nb.x + nb.width * 0.8, nb.y + nb.height + m],
    [nb.x + nb.width * 0.2, nb.y - m],
    [nb.x + nb.width * 0.8, nb.y - m],
    [nb.x, nb.y + nb.height + m],
    [nb.x + nb.width, nb.y + nb.height + m],
    [nb.x, nb.y - m],
    [nb.x + nb.width, nb.y - m],
  ];
  const b = target,
    ends: Pt[] = [],
    o = 1.2;
  for (let t = 0.1; t <= 0.91; t += 0.1) {
    ends.push([b.x0 + (b.x1 - b.x0) * t, b.y0 - o], [b.x0 + (b.x1 - b.x0) * t, b.y1 + o], [b.x0 - o, b.y0 + (b.y1 - b.y0) * t], [b.x1 + o, b.y0 + (b.y1 - b.y0) * t]);
  }
  const pairs: [Pt, Pt, number][] = [];
  for (const s of starts) for (const e of ends) pairs.push([s, e, Math.hypot(s[0] - e[0], s[1] - e[1])]);
  pairs.sort((a, c) => a[2] - c[2]);
  const ln = document.createElementNS(NS, "path") as unknown as SVGGeometryElement & El;
  for (const [k, v] of Object.entries(attrs)) ln.setAttribute(k, String(v));
  ln.dataset.k = "leader";
  ln.dataset.ob = "stroke";
  if (note.dataset.owner) ln.dataset.owner = note.dataset.owner;
  ln.dataset.to = toId;
  g.insertBefore(ln, note);
  const ctm = ctmOf(ln);
  const { a = 1, b: mb = 0, c = 0, d = 1, e: me = 0, f: mf = 0 } = ctm ?? {};
  const onScreen = (s: Pt, e: Pt): number[] => [a * s[0] + c * s[1] + me, mb * s[0] + d * s[1] + mf, a * e[0] + c * e[1] + me, mb * e[0] + d * e[1] + mf];
  const obs = leaderObstacles(obstacles(root), ln);
  let best: { s: Pt; e: Pt; n: number } | null = null;
  let clean = false;
  // the nearest pairs first; the search stops at the first clean line, and looks at no more than a few hundred
  for (const [s, e] of pairs.slice(0, 400)) {
    const n = leaderHits(obs, onScreen(s, e));
    if (!n) {
      clean = true;
      best = { s, e, n };
      break;
    }
    if (!best || n < best.n) best = { s, e, n };
  }
  if (!clean) {
    // no clean line: the note goes with its leader rather than lie over the map
    ln.remove();
    return false;
  }
  if (best) {
    ln.setAttribute("d", `M${f(best.s[0])} ${f(best.s[1])}L${f(best.e[0])} ${f(best.e[1])}`);
    const s = onScreen(best.s, best.e);
    leaderEnds.set(ln, s);
    // its frame on the screen, as the browser gives it for a line (without its stroke): it is not read again
    frames.set(ln, { x0: Math.min(s[0], s[2]), y0: Math.min(s[1], s[3]), x1: Math.max(s[0], s[2]), y1: Math.max(s[1], s[3]) });
  }
  if (endDot && best) g.insertAdjacentHTML("beforeend", endDot(best.e[0], best.e[1]));
  return true;
}

/** takes the ornaments (stars, trees) from under the labels, the notes and the leaders */
export function clearDeco(root: Element, pad = 4): void {
  if (!canMeasure(root)) return;
  const keep = [...root.querySelectorAll('[data-k="label"], [data-k="note"]')].map((e) => grow(box(e), pad));
  const lines = [...root.querySelectorAll('[data-k="leader"]')].flatMap((l) => {
    const s = leaderEnds.get(l);
    return s ? along(s, 3) : [];
  });
  // every frame is read first and only then are the ornaments taken away: a page changed between two reads is laid out again for the second
  const deco = [...root.querySelectorAll("[data-deco]")].map((d) => ({ d, b: grow(box(d), 1) }));
  for (const { d, b } of deco) {
    if (keep.some((k) => meet(k, b)) || lines.some((p) => p.x > b.x0 - pad && p.x < b.x1 + pad && p.y > b.y0 - pad && p.y < b.y1 + pad)) d.remove();
  }
}
