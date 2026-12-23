import { pickTree, around, f, icon, makeText, place, rng, silhouette, spriteInto, type Box, type Pt, type Tree } from "./core";
import type { EntityPaint } from "./palette";
import { bridgeArt, houseArt, plotArt, treeArt } from "./shared";
import type { AtlasBeacon, AtlasFog, AtlasHot, AtlasRect, AtlasScene as Scene, AtlasWorld } from "./types";

type AtlasScene = Scene & { world: AtlasWorld };

/**
 * the map of the whole world fitted into a box of a page (in points of the page): its markup, its place and scale, what is pressed on it (the castle, the village), the hero and the
 * beacons. the page round it (the paper, the title, the tabs) is the look's own. a scene without the world draws nothing
 */
export function worldPageOf(E: EntityPaint, scene: Scene, box: Box): { art: string; map: M; hot: AtlasHot[]; hero: Pt | null; beacons: AtlasBeacon[]; fog?: AtlasFog } {
  if (!scene.world) return { art: "", map: { x: 0, y: 0, k: 1 }, hot: [], hero: null, beacons: [] };
  const s = widened(scene as AtlasScene, (box.x1 - box.x0) / (box.y1 - box.y0));
  const F = s.world.frame;
  const k = Math.min((box.x1 - box.x0) / (F.x1 - F.x0), (box.y1 - box.y0) / (F.z1 - F.z0));
  const map = { x: (box.x0 + box.x1) / 2 - ((F.x0 + F.x1) / 2) * k, y: (box.y0 + box.y1) / 2 - ((F.z0 + F.z1) / 2) * k, k };
  const art = `<g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})">${worldArt(E, s, 1.2 / k)}</g>
    <rect data-ob="stroke" x="${f(map.x + F.x0 * k)}" y="${f(map.y + F.z0 * k)}" width="${f((F.x1 - F.x0) * k)}" height="${f((F.z1 - F.z0) * k)}" fill="none" stroke="${E.ink}" stroke-width="1"/>`;
  const toPage = (q: AtlasRect): Box => ({ x0: f(map.x + q.x0 * k), x1: f(map.x + q.x1 * k), y0: f(map.y + q.z0 * k), y1: f(map.y + q.z1 * k) });
  // with no word of what is explored, the world's own frame is, with room at its sides for the names that stand out past it (the camp's)
  const W0 = scene.world.frame,
    side = (W0.x1 - W0.x0) * OPEN_SIDE;
  const explored = scene.world.explored ?? [{ ...W0, x0: W0.x0 - side, x1: W0.x1 + side }];
  const fog = { box: toPage(F), open: explored.map(toPage) };
  return { art, map, hot: worldHot(s, map), hero: worldHero(s, map), beacons: worldBeacons(s, map), fog };
}

/**
 * how far apart the trees of the wood are set beyond the world's own wood, in blocks, how far they keep off the water, and how far beyond the explored land they grow: past it the
 * land is under the fog (the owner's word of 23.12.2026), and only a fringe of wood goes in under its edge
 */
const WIDE_TREES = { step: 4.4, jitter: 1.6, offWater: 1.8, fringe: 7 } as const;
/** with no word of what is explored, how much land beside the world's own frame is out of the fog, as a share of its width: room for the names standing out past it */
const OPEN_SIDE = 0.18;

/**
 * the world widened to the shape of the page (the owner's word of 23.12.2026: the whole map fills the spread, and on a phone the page): the land goes on east and west of the world's
 * own frame, the river runs on to the new edges, and the wood grows on there. so the map fills its box at the scale the height allows, with nothing cut off
 */
function widened(scene: AtlasScene, ratio: number): AtlasScene {
  const w = scene.world,
    F = w.frame;
  const wide = (F.x1 - F.x0) / (F.z1 - F.z0);
  if (wide >= ratio) return scene;
  const more = ((F.z1 - F.z0) * ratio - (F.x1 - F.x0)) / 2;
  const frame = { ...F, x0: F.x0 - more, x1: F.x1 + more };
  const water = w.water.map((q) => ({ ...q, x0: q.x0 <= F.x0 + 0.01 ? frame.x0 : q.x0, x1: q.x1 >= F.x1 - 0.01 ? frame.x1 : q.x1 }));
  const wet = (x: number, z: number) => water.some((q) => x > q.x0 - WIDE_TREES.offWater && x < q.x1 + WIDE_TREES.offWater && z > q.z0 - WIDE_TREES.offWater && z < q.z1 + WIDE_TREES.offWater);
  const r = rng(29);
  const trees: Pt[] = [...w.trees];
  const reach = (F.x1 - F.x0) * OPEN_SIDE + WIDE_TREES.fringe;
  for (const [a, b] of [
    [Math.max(frame.x0, F.x0 - reach), F.x0],
    [F.x1, Math.min(frame.x1, F.x1 + reach)],
  ])
    for (let x = a + WIDE_TREES.step / 2; x < b - 1; x += WIDE_TREES.step)
      for (let z = F.z0 + WIDE_TREES.step / 2; z < F.z1 - 1; z += WIDE_TREES.step) {
        const tx = x + (r() - 0.5) * WIDE_TREES.jitter,
          tz = z + (r() - 0.5) * WIDE_TREES.jitter;
        if (!wet(tx, tz)) trees.push([f(tx), f(tz)]);
      }
  return { ...scene, world: { ...w, frame, water, trees } };
}

/** the names on the map of the world, for the look's `finish` (nothing without the world); `ratio`: the shape of the map's box, as given to `worldPageOf` */
export function worldFinish(svg: Element, g: Element, fs: number, scene: Scene, E: EntityPaint, phone: boolean): void {
  if (scene.world) worldLabels(svg, g, fs, scene as AtlasScene, E, phone);
}

/** the light shade of the spine of the book, down the middle of a spread */
export const spineShade = (W: number, H: number, id: string, shade: string): string =>
  `<defs><linearGradient id="spineW${id}" x1="0" x2="1"><stop offset="0" stop-color="${shade}" stop-opacity="0"/><stop offset="0.5" stop-color="${shade}" stop-opacity="0.28"/><stop offset="1" stop-color="${shade}" stop-opacity="0"/></linearGradient></defs>
  <rect x="${f(W / 2 - 26)}" y="0" width="52" height="${H}" fill="url(#spineW${id})"/>`;

/**
 * the page of the whole world in the atlas (the owner's decision of 23.12.2026, "Атлас, следующая версия"): the whole world on one map, the castle in the north, the river with its bridges, the camp,
 * the village with its houses, its square and its sandbox in the south. in blocks of the world; the day and the night draw it alike, each in its own paints (EntityPaint). from it the
 * page turns to the village or to the castle, by a press on either or by the buttons under it.
 */

type M = { x: number; y: number; k: number };
/** how far round a named place (the castle, the square, the camp, the sandbox) its trees stay each its own, to be taken from under its name; in blocks */
const NAME_ROOM = 9;
/** the size of a dot of a tree of the whole map, in blocks */
const TREE_DOT = 0.36;

/**
 * the wood of the whole map as one picture: the many dots of its trees are drawn once on a canvas, in a free moment before the atlas is opened (the walk asks for it,
 * castle-atlas.tsx `prepareCastleAtlas`), and the page lays the picture under the rest instead of the paths, so the opening reads and paints little. the picture is the same dots,
 * scaled with no smoothing. by its paints, its frame and its trees
 */
type WoodTree = { x: number; z: number; t: Tree };
/** a key's picture (an address of the browser), null while it is drawn or where it cannot be */
const WOOD = new Map<string, string | null>();
let woodMade = 0;
/** how many pictures of the wood are ready: a page built before one was keeps its paths, so its key in the cache of pages has this in it */
export const woodVersion = (): number => woodMade;
/** pixels of the picture for a dot of a tree; less where the picture would be too wide */
const WOOD_PX = { dot: 4, widest: 4096 } as const;
const woodKey = (E: EntityPaint, F: AtlasRect, n: number): string => `${E.grass}|${E.tree.a}|${f(F.x0)}|${f(F.x1)}|${f(F.z0)}|${f(F.z1)}|${n}`;

function wantWood(key: string, E: EntityPaint, F: AtlasRect, trees: WoodTree[]): void {
  if (typeof document === "undefined" || typeof window === "undefined" || typeof window.requestIdleCallback !== "function") return;
  WOOD.set(key, null);
  window.requestIdleCallback(
    () => {
      const done = (url: string | null) => {
        WOOD.set(key, url);
        if (url) woodMade++;
      };
      try {
        drawWood(E, F, trees, done);
      } catch {
        done(null);
      }
    },
    { timeout: 3000 },
  );
}

function drawWood(E: EntityPaint, F: AtlasRect, trees: WoodTree[], done: (url: string | null) => void): void {
  const fw = F.x1 - F.x0,
    fh = F.z1 - F.z0;
  const dot = Math.max(1, Math.min(WOOD_PX.dot, Math.floor((WOOD_PX.widest * TREE_DOT) / fw)));
  const ppb = dot / TREE_DOT;
  const W = Math.ceil(fw * ppb),
    H = Math.ceil(fh * ppb);
  const canvas = document.createElement("canvas"),
    shadow = document.createElement("canvas");
  canvas.width = shadow.width = W;
  canvas.height = shadow.height = H;
  const g = canvas.getContext("2d"),
    sg = shadow.getContext("2d");
  if (!g || !sg || typeof canvas.toBlob !== "function") return done(null);
  // where a tree's dots begin, in whole pixels, so every dot is a clean square
  const at = (t: WoodTree, shift: number) => {
    const m = t.t.map;
    return [Math.round((t.x - F.x0 - (m[0].length / 2) * TREE_DOT) * ppb + shift), Math.round((t.z - F.z0 - (m.length / 2) * TREE_DOT) * ppb + shift)];
  };
  // the shades all in one paint on their own canvas, laid on at once (as one path is), then the trees
  sg.fillStyle = E.ink;
  for (const t of trees) {
    const [x0, y0] = at(t, dot * 0.75);
    t.t.map.forEach((row, j) => [...row].forEach((c, i) => c !== "." && sg.fillRect(x0 + i * dot, y0 + j * dot, dot, dot)));
  }
  g.globalAlpha = 0.4;
  g.drawImage(shadow, 0, 0);
  g.globalAlpha = 1;
  for (const t of trees) {
    const paint = (t.t.fir ? E.fir : E.tree) as Record<string, string>;
    const [x0, y0] = at(t, 0);
    t.t.map.forEach((row, j) =>
      [...row].forEach((c, i) => {
        if (!paint[c]) return;
        g.fillStyle = paint[c];
        g.fillRect(x0 + i * dot, y0 + j * dot, dot, dot);
      }),
    );
  }
  canvas.toBlob((b) => done(b ? URL.createObjectURL(b) : null), "image/png");
}
const rect = (r: AtlasRect, attrs: string): string => `<rect x="${f(r.x0)}" y="${f(r.z0)}" width="${f(r.x1 - r.x0)}" height="${f(r.z1 - r.z0)}" ${attrs}/>`;

/** the part of the world that is the village (a press on it turns to its page): south of the river */
export const villageArea = (scene: AtlasScene): AtlasRect => {
  const w = scene.world;
  return { x0: w.frame.x0, x1: w.frame.x1, z0: Math.min(...w.roads.map((r) => r.z0)) - 2, z1: w.frame.z1 };
};
/** the part of the world that is the castle: its terrace with the moat round it */
export const castleArea = (scene: AtlasScene): AtlasRect => {
  const t = scene.world.terrace;
  return { x0: t.x0 - 6, x1: t.x1 + 6, z0: scene.world.frame.z0, z1: t.z1 + 6 };
};

/** the map of the world, in blocks; `hatch`: the id of the pencil pattern of the day (the empty sites), if any */
export function worldArt(E: EntityPaint, scene: AtlasScene, sw: number): string {
  const w = scene.world,
    V = scene.village,
    F = w.frame,
    r = rng(17);
  let s = rect(F, `fill="${E.grass}"`);
  // the trees: those near a name are ornaments of their own, taken from under the labels; the wood away from the names is drawn in one path of each colour, so the whole map is light to
  // draw and to turn
  const named = [w.terrace, w.square, w.camp, ...w.sand].map((q) => ({ x0: q.x0 - NAME_ROOM, x1: q.x1 + NAME_ROOM, z0: q.z0 - NAME_ROOM, z1: q.z1 + NAME_ROOM }));
  // drawn from the back row to the front
  const trees = w.trees.map(([x, z]) => ({ x, z, t: pickTree(r()) })).sort((a, b) => a.z - b.z);
  const far: WoodTree[] = [];
  for (const tree of trees) {
    const { x, z, t } = tree;
    if (named.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)) s += `<g data-deco>${treeArt(E, t, x, z, TREE_DOT)}</g>`;
    else far.push(tree);
  }
  // the wood is a picture once it is drawn (in a free moment, wantWood); till then it is paths
  const key = woodKey(E, F, far.length);
  const picture = WOOD.get(key);
  if (typeof picture === "string") s += `<image href="${picture}" x="${f(F.x0)}" y="${f(F.z0)}" width="${f(F.x1 - F.x0)}" height="${f(F.z1 - F.z0)}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`;
  else {
    const wood: Record<string, string> = {},
      firs: Record<string, string> = {};
    let shade = "";
    for (const { x, z, t } of far) {
      shade += silhouette(t.map, x + TREE_DOT * 0.75, z + TREE_DOT * 0.75, TREE_DOT);
      spriteInto(t.fir ? firs : wood, t.map, x, z, TREE_DOT, t.fir ? E.fir : E.tree);
    }
    const paths = (d: Record<string, string>, paint: Record<string, string>) => Object.entries(d).map(([c, p]) => `<path d="${p}" fill="${paint[c]}"/>`).join("");
    s += `<path d="${shade}" fill="${E.ink}" opacity="0.4"/>` + paths(wood, E.tree) + paths(firs, E.fir);
    if (picture === undefined) wantWood(key, E, F, far);
  }
  // the water: the river and the moat
  for (const q of w.water) s += rect(q, `data-ob="fill" data-pass fill="${E.water}"`);
  for (const q of w.water) s += rect(q, `fill="none" stroke="${E.waterEdge}" stroke-width="${f(sw * 0.5)}" opacity="0.6"`);
  // the castle: its terrace, its court in its walls, its towers, its bridge over the moat
  s += rect(w.terrace, `fill="${E.terrace}" stroke="${E.ink}" stroke-width="${f(sw * 0.5)}"`);
  s += rect(w.court, `data-ob="fill" fill="${E.court}" stroke="${E.ink}" stroke-width="${f(sw * 1.4)}"`);
  for (const t of w.towers) s += `<circle cx="${f(t.at[0])}" cy="${f(t.at[1])}" r="${f(t.r)}" fill="${E.tower}" stroke="${E.ink}" stroke-width="${f(sw)}"/><circle cx="${f(t.at[0])}" cy="${f(t.at[1])}" r="${f(t.r * 0.5)}" fill="${E.roof}"/>`;
  s += `<g data-ob="box">${bridgeArt(E, w.gateBridge.x0, w.gateBridge.z0, w.gateBridge.x1, w.gateBridge.z1, true, sw * 0.6)}</g>`;
  s += `<path d="${icon("crown", w.castle[0], w.castle[1], 1.1)}" fill="${E.ink}" opacity="0.75"/>`;
  // the path to the gate, the roads and the square
  const path = "M" + w.path.map((p) => `${f(p[0])} ${f(p[1])}`).join("L");
  s += `<path d="${path}" fill="none" stroke="${E.roadEdge}" stroke-width="3.6" stroke-linejoin="round" opacity="0.5"/><path d="${path}" fill="none" stroke="${E.road}" stroke-width="3" stroke-linejoin="round"/>`;
  for (const q of w.roads) s += rect(q, `fill="${E.road}"`);
  s += rect(w.square, `fill="${E.square}" stroke="${E.roadEdge}" stroke-width="${f(sw * 0.5)}"`);
  // the bridges over the river
  for (const q of w.bridges) s += `<g data-ob="box">${bridgeArt(E, q.x0, q.z0, q.x1, q.z1, true, sw * 0.6)}</g>`;
  // the camp and the sandbox
  s += `<g data-ob="box">${rect(w.camp, `fill="${E.camp}" stroke="${E.ink}" stroke-width="${f(sw * 0.6)}" stroke-dasharray="${f(sw * 2)} ${f(sw * 1.4)}"`)}<path d="${icon("tent", (w.camp.x0 + w.camp.x1) / 2, (w.camp.z0 + w.camp.z1) / 2, 1)}" fill="${E.ink}" opacity="0.8"/></g>`;
  for (const q of w.sand) s += rect(q, `data-ob="box" fill="${E.sand}" stroke="${E.sandEdge}" stroke-width="${f(sw * 0.6)}"`);
  // the village: the houses of the villagers, of the trainings (violet), of the tasks (yellow), the empty sites (dashed)
  for (const [x, z] of V.homes) s += `<g data-ob="box">${houseArt(E, x, z, 0.5, E.home)}</g>`;
  for (const st of V.sites) s += `<g data-ob="box" data-sign="${st.built ? "task" : "plot"}">${st.built ? houseArt(E, st.at[0], st.at[1], 0.6, E.task) : plotArt(E, st.at[0], st.at[1], 2.6)}</g>`;
  for (const h of V.trainings) s += `<g data-ob="box" data-sign="training">${houseArt(E, h.at[0], h.at[1], 0.7, E.training)}</g>`;
  return s;
}

/** the beacons of the world, the same as on the pages of the castle and the village: the castle (by its road past the moat), the square of the village, the sandbox, the camp */
export function worldBeacons(scene: AtlasScene, m: M): AtlasBeacon[] {
  if (!scene.places) return [];
  const at = (p: Pt): Pt => [f(m.x + p[0] * m.k), f(m.y + p[1] * m.k)];
  const spots = scene.village.spots ?? [];
  return [
    { id: "to-castle", at: at(scene.world.castleLand), go: { place: "castle" }, name: scene.words.toCastle },
    // the square is where "to the village" takes the hero: one beacon for both
    ...(spots.length ? spots.map((s) => ({ id: s.id, at: at(s.at), go: { place: s.place }, name: s.name })) : [{ id: "to-village", at: at(scene.world.village), go: { place: "village" }, name: scene.words.toVillage }]),
  ];
}
export const worldHero = (scene: AtlasScene, m: M): Pt | null => (scene.world.hero ? [f(m.x + scene.world.hero[0] * m.k), f(m.y + scene.world.hero[1] * m.k)] : null);

/** a press on the village or on the castle turns to its page */
export function worldHot(scene: AtlasScene, m: M): AtlasHot[] {
  const box = (q: AtlasRect): Box => ({ x0: m.x + q.x0 * m.k, x1: m.x + q.x1 * m.k, y0: m.y + q.z0 * m.k, y1: m.y + q.z1 * m.k });
  return [
    { id: "page-castle", box: box(castleArea(scene)) },
    { id: "page-village", box: box(villageArea(scene)) },
  ];
}

/** the names on the map of the world: the castle, the village, the camp, the sandbox */
export function worldLabels(svg: Element, g: Element, fs: number, scene: AtlasScene, E: EntityPaint, phone: boolean): void {
  const w = scene.world,
    words = scene.words;
  const attrs = (size: number, weight = 700) => ({ "font-size": f(size), "font-weight": weight, "font-style": "italic", fill: E.text, stroke: E.halo, "stroke-width": f(size * 0.26), "stroke-linejoin": "round", "paint-order": "stroke" });
  const lh = fs * 1.05;
  const put = (text: string, size: number, b: Box, weight?: number) => {
    const el = makeText(g, [text], attrs(size, weight), lh);
    place(svg, el, around(b, 1, size, size * 1.05, size * 0.4), 2);
  };
  const q = (r: AtlasRect): Box => ({ x0: r.x0, x1: r.x1, y0: r.z0, y1: r.z1 });
  put(words.castleTab, fs * 1.25, { ...q(w.terrace), pref: "above" });
  put(words.villageTab, fs * 1.25, q(w.square));
  put(phone ? words.campShort : words.camp, fs, q(w.camp), 600);
  const sand = w.sand.reduce((b, r) => ({ x0: Math.min(b.x0, r.x0), x1: Math.max(b.x1, r.x1), y0: Math.min(b.y0, r.z0), y1: Math.max(b.y1, r.z1) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity } as Box);
  put(words.sandbox ?? "", fs, sand, 600);
}
