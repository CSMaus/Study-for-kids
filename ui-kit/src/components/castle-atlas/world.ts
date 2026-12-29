import { pickTree, around, esc, f, makeText, place, rng, silhouette, spriteInto, type Box, type Cand, type Pt } from "./core";
import { depths, landMade, landVersion, wantLand, type LandSpec } from "./land";
import type { EntityPaint } from "./palette";
import { mix } from "./pix";
import { roughWidth } from "./shared";
import { bridgeSvg, campSvg, castleSvg, chimneyOf, houseSvg, plotSketch, sandSvg, treeSvg } from "./sketch";
import { dwellingSvg, edgeSvg } from "./dwelling";
import type { AtlasBeacon, AtlasFog, AtlasHot, AtlasRect, AtlasScene as Scene, AtlasSpot, AtlasWild, AtlasWorld } from "./types";

type AtlasScene = Scene & { world: AtlasWorld };

/**
 * the map of the whole world fitted into a box of a page (in points of the page): its markup, its place and scale, what is pressed on it (the castle, the village), the hero and the
 * beacons, what moves on it (smoke, flags) and what stands over its fog (the sea serpent, the whale, "here be dragons"). the page round it (the paper, the title, the tabs) is the look's own.
 * a scene without the world draws nothing
 */
export function worldPageOf(
  E: EntityPaint,
  scene: Scene,
  box: Box,
): { art: string; map: M; hot: AtlasHot[]; hero: Pt | null; beacons: AtlasBeacon[]; fog?: AtlasFog; live?: { smoke: Pt[]; flags: Pt[] }; over?: string } {
  if (!scene.world) return { art: "", map: { x: 0, y: 0, k: 1 }, hot: [], hero: null, beacons: [] };
  if (scene.world.wild) return truePageOf(E, scene as AtlasScene, scene.world.wild, box, "world");
  const s = widened(scene as AtlasScene, (box.x1 - box.x0) / (box.y1 - box.y0));
  const F = s.world.frame;
  const k = Math.min((box.x1 - box.x0) / (F.x1 - F.x0), (box.y1 - box.y0) / (F.z1 - F.z0));
  const map = { x: (box.x0 + box.x1) / 2 - ((F.x0 + F.x1) / 2) * k, y: (box.y0 + box.y1) / 2 - ((F.z0 + F.z1) / 2) * k, k };
  // with no word of what is explored, the world's own frame is, with room at its sides for the names that stand out past it (the camp's)
  const W0 = scene.world.frame,
    side = (W0.x1 - W0.x0) * OPEN_SIDE;
  const explored = scene.world.explored ?? [{ ...W0, x0: W0.x0 - side, x1: W0.x1 + side }];
  const open = explored.reduce((b, q) => ({ x0: Math.min(b.x0, q.x0), x1: Math.max(b.x1, q.x1), z0: Math.min(b.z0, q.z0), z1: Math.max(b.z1, q.z1) }), { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
  const drawn = worldArt(E, s, 1.2 / k, W0, open);
  const art = `<g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})">${drawn.svg}</g>
    <rect data-ob="stroke" x="${f(map.x + F.x0 * k)}" y="${f(map.y + F.z0 * k)}" width="${f((F.x1 - F.x0) * k)}" height="${f((F.z1 - F.z0) * k)}" fill="none" stroke="${E.ink}" stroke-width="1"/>`;
  const toPage = (q: AtlasRect): Box => ({ x0: f(map.x + q.x0 * k), x1: f(map.x + q.x1 * k), y0: f(map.y + q.z0 * k), y1: f(map.y + q.z1 * k) });
  const pt = (p: Pt): Pt => [f(map.x + p[0] * k), f(map.y + p[1] * k)];
  const fog = { box: toPage(F), open: explored.map(toPage) };
  const live = { smoke: drawn.smoke.map(pt), flags: drawn.flags.map(pt) };
  const over = wildOver(E, scene, toPage(F), toPage(open), k);
  return { art, map, hot: worldHot(s, map), hero: worldHero(s, map), beacons: worldBeacons(s, map), fog, live, over };
}

type WorldPage = ReturnType<typeof worldPageOf>;

/** the spread of the mountain of the dragons: the same map as the whole world's, nearer (nothing where there is no mountain) */
export function mountainPageOf(E: EntityPaint, scene: Scene, box: Box): WorldPage {
  const wild = scene.world?.wild;
  if (!wild) return { art: "", map: { x: 0, y: 0, k: 1 }, hot: [], hero: null, beacons: [] };
  return truePageOf(E, scene as AtlasScene, wild, box, "mountain");
}

/** a box of the world made as wide or as deep as the page is, its middle where it was */
function filled(F: AtlasRect, ratio: number): AtlasRect {
  const [w, d] = [F.x1 - F.x0, F.z1 - F.z0];
  const [wide, deep] = w / d < ratio ? [d * ratio, d] : [w, w / ratio];
  return { x0: F.x0 - (wide - w) / 2, x1: F.x1 + (wide - w) / 2, z0: F.z0 - (deep - d) / 2, z1: F.z1 + (deep - d) / 2 };
}

/** the map of the world as it is, fitted into a box of a page: the whole of it, or the mountain of the dragons alone. what lies outside the world one can walk is under the fog */
function truePageOf(E: EntityPaint, scene: AtlasScene, wild: AtlasWild, box: Box, on: "world" | "mountain"): WorldPage {
  const W = box.x1 - box.x0,
    H = box.y1 - box.y0;
  const F = filled(on === "world" ? scene.world.frame : wild.mountain.frame, W / H);
  const k = W / (F.x1 - F.x0);
  const map = { x: box.x0 - F.x0 * k, y: box.y0 - F.z0 * k, k };
  const s: AtlasScene = { ...scene, world: { ...scene.world, frame: F, water: [...scene.world.water, ...wild.river] } };
  const drawn = on === "world" ? worldArt(E, s, 1.2 / k) : { ...mountainArt(E, s, wild), flags: [] as Pt[] };
  const id = `true-${on}`;
  // (what stands at the edge of the map is cut by its frame)
  const art = `<defs><clipPath id="${id}"><rect x="${f(F.x0)}" y="${f(F.z0)}" width="${f(F.x1 - F.x0)}" height="${f(F.z1 - F.z0)}"/></clipPath></defs>
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})"><g clip-path="url(#${id})">${drawn.svg}</g></g>
    <rect data-ob="stroke" x="${f(box.x0)}" y="${f(box.y0)}" width="${f(W)}" height="${f(H)}" fill="none" stroke="${E.ink}" stroke-width="1"/>`;
  const pt = (p: Pt): Pt => [f(map.x + p[0] * k), f(map.y + p[1] * k)];
  const inside = (p: Pt): boolean => p[0] > F.x0 && p[0] < F.x1 && p[1] > F.z0 && p[1] < F.z1;
  const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
  const open = wild.open.map((q): Box => ({ x0: f(clamp(map.x + q.x0 * k, box.x0, box.x1)), x1: f(clamp(map.x + q.x1 * k, box.x0, box.x1)), y0: f(clamp(map.y + q.z0 * k, box.y0, box.y1)), y1: f(clamp(map.y + q.z1 * k, box.y0, box.y1)) }));
  const hero = scene.world.hero;
  return {
    art,
    map,
    hot: on === "world" ? worldHot(s, map) : [],
    hero: hero && inside(hero) ? pt(hero) : null,
    beacons: on === "world" ? worldBeacons(s, map) : scene.places ? spotsOn(s, "mountain", map) : [],
    fog: { box, open: open.filter((q) => q.x1 > q.x0 && q.y1 > q.y0) },
    live: { smoke: drawn.smoke.filter(inside).map(pt), flags: drawn.flags.map(pt) },
    over: on === "world" ? beastsOver(E, wild, F, pt, k) : undefined,
  };
}

/** the serpent and the whale in the sea, and a dragon in flight over its mountain: over the art, in points of the page */
function beastsOver(E: EntityPaint, wild: AtlasWild, F: AtlasRect, pt: (p: Pt) => Pt, k: number): string {
  const L = E.land;
  const sea = wild.sea[0];
  const u = Math.min(1, Math.max(0.55, k * 0.26));
  const middle = (Math.min(F.x1, sea.x1) + sea.x0) / 2 + 3;
  const [sx, sy] = pt([middle, sea.z0 + 16]);
  const [wx, wy] = pt([middle, sea.z0 + 74]);
  const [dx, dy] = pt([wild.mountain.gate[0] - 62, wild.mountain.gate[1] - 47]);
  return `<g data-part="wild" aria-hidden="true">${serpent(L, sx, sy, u)}${whale(L, wx, wy, u)}${dragon(L, dx, dy, u * 1.5)}</g>`;
}

/** how much land beside the world's own frame is out of the fog when no word of what is explored is given, as a share of its width: room for the names standing out past it */
const OPEN_SIDE = 0.18;

/**
 * the world widened to the shape of the page (the owner's word of 23.12.2026: the whole map fills the spread, and on a phone the page): the land goes on east and west of the world's
 * own frame, and the river runs on to the new edges. what grows there (groves, mountains in the west, the sea in the east) is the picture of the land's own (land.ts)
 */
function widened(scene: AtlasScene, ratio: number): AtlasScene {
  const w = scene.world,
    F = w.frame;
  const wide = (F.x1 - F.x0) / (F.z1 - F.z0);
  if (wide >= ratio) return scene;
  const more = ((F.z1 - F.z0) * ratio - (F.x1 - F.x0)) / 2;
  const frame = { ...F, x0: F.x0 - more, x1: F.x1 + more };
  const water = w.water.map((q) => ({ ...q, x0: q.x0 <= F.x0 + 0.01 ? frame.x0 : q.x0, x1: q.x1 >= F.x1 - 0.01 ? frame.x1 : q.x1 }));
  return { ...scene, world: { ...w, frame, water } };
}

/** the picture of the land laid in the frame, and the water under it, unseen, for the labels to keep off */
const laid = (E: EntityPaint, picture: string, F: AtlasRect, water: AtlasRect[]): string =>
  `<image href="${picture}" x="${f(F.x0)}" y="${f(F.z0)}" width="${f(F.x1 - F.x0)}" height="${f(F.z1 - F.z0)}" preserveAspectRatio="none" style="image-rendering:pixelated"/>${water.map((q) => rect(q, `data-ob="fill" data-pass fill="${E.water}" opacity="0"`)).join("")}`;

/** the rock and the sea in flat paints, while the picture of the land is drawn (and where nothing is drawn on a canvas) */
function flatWild(E: EntityPaint, wild: AtlasWild): string {
  const L = E.land;
  const { mountain: m, road } = wild;
  const deep = m.relief.rows.length * m.relief.cell,
    wide = (m.relief.rows[0]?.length ?? 0) * m.relief.cell;
  const way = (a: Pt, b: Pt, w: number) => `<path d="M${a.map(f).join(" ")}L${b.map(f).join(" ")}" stroke="${E.road}" stroke-width="${f(w)}" stroke-linecap="round"/>`;
  return `${wild.beach.map((q) => rect(q, `fill="${L.beach}"`)).join("")}${wild.sea.map((q) => rect(q, `fill="${L.sea}"`)).join("")}
    ${rect({ x0: m.relief.x0, x1: m.relief.x0 + wide, z0: m.relief.z0, z1: m.relief.z0 + deep }, `fill="${L.rock}"`)}
    ${m.flats.map((q) => rect({ ...q, z0: q.z0 - q.high * m.relief.tilt, z1: q.z1 - q.high * m.relief.tilt }, `fill="${E.square}"${q.round ? ` rx="${f((q.x1 - q.x0) / 2)}"` : ""}`)).join("")}
    ${m.ways.map((w) => way(w.from, w.to, w.wide)).join("")}
    <path d="M${road.points.map((p) => p.map(f).join(" ")).join("L")}" fill="none" stroke="${E.road}" stroke-width="${f(road.wide)}" stroke-linejoin="round"/>`;
}

/** the spread of the mountain, in blocks: the land with the rock and the dwelling cut in it, and over it what stands there */
function mountainArt(E: EntityPaint, scene: AtlasScene, wild: AtlasWild): { svg: string; smoke: Pt[] } {
  const w = scene.world;
  const spec = landSpec(E, scene, w.frame, w.frame, () => false);
  const picture = landMade(spec.key);
  if (picture === undefined) wantLand(spec, E);
  const land = typeof picture === "string" ? laid(E, picture, w.frame, w.water) : rect(w.frame, `fill="${E.grass}"`) + flatWild(E, wild);
  const things = dwellingSvg(E, wild.mountain, false);
  return { svg: land + things.svg, smoke: things.smoke };
}

/** the names on the spread of the mountain: each place one can be taken to has its name by its beacon */
export function mountainFinish(svg: Element, g: Element, fs: number, scene: Scene, E: EntityPaint): void {
  for (const spot of scene.world?.spots ?? []) if (spot.on.includes("mountain")) spotLabel(svg, g, fs, spot, E);
}
/** the name of a place under its beacon, or over it, or beside it: on the first of these sides that is free */
function spotLabel(svg: Element, g: Element, fs: number, spot: AtlasSpot, E: EntityPaint): void {
  const el = makeText(g, [spot.name], { "font-size": f(fs), "font-weight": 700, "font-style": "italic", fill: E.text, stroke: E.halo, "stroke-width": f(fs * 0.3), "stroke-linejoin": "round", "paint-order": "stroke" }, fs * 1.05);
  el.setAttribute("data-for", spot.id);
  const [x, z] = spot.at;
  const off = fs * 1.15;
  place(svg, el, [[x, z + off + fs, "middle"], [x, z - off - fs * 0.2, "middle"], [x + off, z + fs * 0.35, "start"], [x - off, z + fs * 0.35, "end"]], 2);
}

/** the names on the map of the world, for the look's `finish` (nothing without the world) */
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
/** the size of a cell of the picture of the land, in blocks (and of a tree's cell drawn by the page) */
const CELL = 0.4;

/** the pictures of the land are kept by land.ts; a page built before one was ready keeps the flat land, so the key of the cache of pages has this in it */
export const woodVersion = (): number => landVersion();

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

/** the sizes of the houses of the whole map, in blocks */
const HOUSE = { home: 3.6, task: 4.4, training: 5.4 } as const;

/** what the picture of the land of the whole map is drawn from */
function landSpec(E: EntityPaint, scene: AtlasScene, W0: AtlasRect, open: AtlasRect, named: (x: number, z: number) => boolean): LandSpec {
  const w = scene.world,
    V = scene.village,
    F = w.frame;
  const keepAt = [...V.homes.map((at) => ({ at, r: HOUSE.home * 0.7 })), ...V.sites.map((s) => ({ at: s.at, r: 3.4 })), ...V.trainings.map((h) => ({ at: h.at, r: HOUSE.training * 0.7 }))];
  const mountEnd = open.x0 - (open.x0 - F.x0) * 0.2;
  const coast = open.x1 + (F.x1 - open.x1) * 0.18;
  const groves: AtlasRect[] = [];
  const wild = w.wild;
  if (wild) {
    // the wood outside the fence of the village: on all its sides, and along the road to the mountain
    const xs = wild.fence.map((p) => p[0]),
      zs = wild.fence.map((p) => p[1]);
    const V0 = { x0: Math.min(...xs) - 2, x1: Math.max(...xs) + 2, z0: Math.min(...zs) - 3, z1: Math.max(...zs) + 3 };
    groves.push({ x0: F.x0, x1: V0.x0, z0: F.z0, z1: F.z1 }, { x0: V0.x0, x1: F.x1, z0: F.z0, z1: V0.z0 }, { x0: V0.x0, x1: F.x1, z0: V0.z1, z1: F.z1 }, { x0: V0.x1, x1: F.x1, z0: V0.z0, z1: V0.z1 });
  } else {
    if (F.x0 < W0.x0 - 1) groves.push({ x0: mountEnd - 6, x1: W0.x0 + 1, z0: F.z0, z1: F.z1 });
    if (F.x1 > W0.x1 + 1) groves.push({ x0: W0.x1 - 1, x1: coast - 3, z0: F.z0, z1: F.z1 });
  }
  return {
    key: `${wild ? "true" : "world"}|${E.grass}|${E.tree.a}|${f(F.x0)}|${f(F.x1)}|${f(F.z0)}|${f(F.z1)}|${w.trees.length}|${f(open.x0)}|${f(open.x1)}|${V.sites.map((s) => (s.built ? 1 : 0)).join("")}`,
    F,
    ppb: 1 / CELL,
    seed: 17,
    water: w.water,
    roads: w.roads,
    path: { pts: w.path, w: 3 },
    paved: [w.square],
    keep: [
      { x0: w.terrace.x0 - 1, x1: w.terrace.x1 + 1, z0: w.terrace.z0 - 3, z1: w.terrace.z1 + 1 },
      w.camp,
      ...w.sand,
      ...w.bridges,
      w.gateBridge,
    ],
    keepAt,
    trees: w.trees,
    skip: named,
    groves,
    wild: !wild && F.x0 < W0.x0 - 1 ? { inner: W0, open } : undefined,
    beyond: wild,
    // (the world has no fields and no hills: they were the old map's own)
    fields: wild ? 0 : 4,
    hills: wild ? 0 : 5,
  };
}

/**
 * the map of the world, in blocks: the picture of the land (when it is drawn; till then the flat land of before), and over it in paths what is named and pressed: the castle, the bridges,
 * the camp, the sandbox, the houses, the sites, the trees by the names. gives also where its chimneys smoke and its flags fly
 */
export function worldArt(E: EntityPaint, scene: AtlasScene, sw: number, W0: AtlasRect = scene.world.frame, open: AtlasRect = scene.world.frame): { svg: string; smoke: Pt[]; flags: Pt[] } {
  const w = scene.world,
    V = scene.village,
    F = w.frame;
  const namedBoxes = [w.terrace, w.square, w.camp, ...w.sand].map((q) => ({ x0: q.x0 - NAME_ROOM, x1: q.x1 + NAME_ROOM, z0: q.z0 - NAME_ROOM, z1: q.z1 + NAME_ROOM }));
  const named = (x: number, z: number) => namedBoxes.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
  const spec = landSpec(E, scene, W0, open, named);
  const picture = landMade(spec.key);
  let s = "";
  if (typeof picture === "string") {
    s += laid(E, picture, F, w.water);
  } else {
    s += flatLand(E, scene, sw, named);
    if (w.wild) s += flatWild(E, w.wild);
    if (picture === undefined) wantLand(spec, E);
  }
  // the trees by the names: each its own, so a label takes it from under itself
  const deep = depths(w.trees);
  w.trees
    .map((p, i) => ({ p, d: deep[i] }))
    .filter(({ p }) => named(p[0], p[1]))
    .sort((a, b) => a.p[1] - b.p[1])
    .forEach(({ p, d }) => (s += `<g data-deco>${treeSvg(E, p[0], p[1], d, CELL)}</g>`));
  // the edge of the village, and far behind it the mountain with its gate and its dragons
  const smoke: Pt[] = [];
  if (w.wild) {
    s += edgeSvg(E, w.wild);
    const things = dwellingSvg(E, w.wild.mountain, true);
    s += things.svg;
    smoke.push(...things.smoke);
  }
  // the castle
  const castle = castleSvg(E, w.terrace, w.court, w.towers, w.castle);
  s += `<g data-ob="box">${bridgeSvg(E, w.gateBridge.x0, w.gateBridge.z0, w.gateBridge.x1, w.gateBridge.z1)}</g>`;
  s += castle.svg;
  // the bridges over the river
  for (const q of w.bridges) s += `<g data-ob="box">${bridgeSvg(E, q.x0, q.z0, q.x1, q.z1)}</g>`;
  // the camp and the sandbox
  s += `<g data-ob="box" data-place="camp">${campSvg(E, w.camp.x0, w.camp.z0, w.camp.x1, w.camp.z1)}</g>`;
  for (const q of w.sand) s += `<g data-ob="box" data-place="sandbox">${sandSvg(E, q.x0, q.z0, q.x1, q.z1)}</g>`;
  // the square of the village, unseen: the place its name belongs to (the measure of the names, scripts/browser/atlas-art.mjs)
  s += `<rect data-place="village" x="${f(w.square.x0)}" y="${f(w.square.z0)}" width="${f(w.square.x1 - w.square.x0)}" height="${f(w.square.z1 - w.square.z0)}" fill="none"/>`;
  // the village: the houses of the villagers, of the trainings (violet roofs), of the tasks (yellow roofs), the sites not built yet (a pencil sketch)
  for (const [x, z] of V.homes) {
    s += `<g data-ob="box">${houseSvg(E, "home", x, z, HOUSE.home)}</g>`;
    smoke.push(chimneyOf("home", x, z, HOUSE.home));
  }
  for (const st of V.sites) s += `<g data-ob="box" data-sign="${st.built ? "task" : "plot"}">${st.built ? houseSvg(E, "task", st.at[0], st.at[1], HOUSE.task) : plotSketch(E, st.at[0], st.at[1], 2.4)}</g>`;
  for (const h of V.trainings) {
    s += `<g data-ob="box" data-sign="training">${houseSvg(E, "training", h.at[0], h.at[1], HOUSE.training)}</g>`;
    smoke.push(chimneyOf("training", h.at[0], h.at[1], HOUSE.training));
  }
  return { svg: s, smoke, flags: castle.flags };
}

/** the flat land of before, while the picture is drawn (and where nothing is drawn on a canvas: the tests) */
function flatLand(E: EntityPaint, scene: AtlasScene, sw: number, named: (x: number, z: number) => boolean): string {
  const w = scene.world,
    F = w.frame,
    r = rng(17);
  let s = rect(F, `fill="${E.grass}"`);
  const far = w.trees.map(([x, z]) => ({ x, z, t: pickTree(r()) })).filter(({ x, z }) => !named(x, z));
  const wood: Record<string, string> = {},
    firs: Record<string, string> = {};
  let shade = "";
  for (const { x, z, t } of far) {
    shade += silhouette(t.map, x + 0.27, z + 0.27, 0.36);
    spriteInto(t.fir ? firs : wood, t.map, x, z, 0.36, t.fir ? E.fir : E.tree);
  }
  const paths = (d: Record<string, string>, paint: Record<string, string>) => Object.entries(d).map(([c, p]) => `<path d="${p}" fill="${paint[c]}"/>`).join("");
  s += `<path d="${shade}" fill="${E.ink}" opacity="0.4"/>` + paths(wood, E.tree) + paths(firs, E.fir);
  for (const q of w.water) s += rect(q, `data-ob="fill" data-pass fill="${E.water}"`);
  for (const q of w.water) s += rect(q, `fill="none" stroke="${E.waterEdge}" stroke-width="${f(sw * 0.5)}" opacity="0.6"`);
  const path = "M" + w.path.map((p) => `${f(p[0])} ${f(p[1])}`).join("L");
  s += `<path d="${path}" fill="none" stroke="${E.roadEdge}" stroke-width="3.6" stroke-linejoin="round" opacity="0.5"/><path d="${path}" fill="none" stroke="${E.road}" stroke-width="3" stroke-linejoin="round"/>`;
  for (const q of w.roads) s += rect(q, `fill="${E.road}"`);
  s += rect(w.square, `fill="${E.square}" stroke="${E.roadEdge}" stroke-width="${f(sw * 0.5)}"`);
  return s;
}

/**
 * what stands over the fog of the whole map, in points of the page (the coordinator's word of 24.12.2026: "at the edges mountains, a wood, the sea with a sea serpent or a whale, 'here be
 * dragons'"): the serpent and the whale in the sea of the east, the old warning over the mountains of the west on a ribbon. `F` the box of the map, `open` the explored land, `k` points
 * for a block
 */
function wildOver(E: EntityPaint, scene: Scene, F: Box, open: Box, k: number): string {
  const L = E.land;
  const westW = open.x0 - F.x0,
    eastW = F.x1 - open.x1;
  if (westW < 40 || eastW < 40) return "";
  const H = F.y1 - F.y0;
  let s = "";
  // the sea serpent: three humps out of the water and its head, in ink with a light belly and scales
  const sea0 = open.x1 + eastW * 0.18 + 10;
  const sx = sea0 + (F.x1 - sea0) * 0.45,
    sy = F.y0 + H * 0.36,
    u = Math.min(1.6, Math.max(0.7, k * 0.32));
  s += serpent(L, sx, sy, u);
  s += whale(L, sea0 + (F.x1 - sea0) * 0.5, F.y0 + H * 0.78, u);
  // the warning over the mountains, on a ribbon
  const words = scene.words.dragons;
  if (words) {
    const cx = F.x0 + westW * 0.5,
      cy = F.y0 + H * 0.56;
    const room = westW - 24;
    const fs = Math.max(9, Math.min(15, (room - 26) / Math.max(1, roughWidth(words, 1))));
    const tw = roughWidth(words, fs) + 22;
    const x0 = cx - tw / 2,
      x1 = cx + tw / 2;
    const rib = mix(L.wall, L.flag, 0.12);
    s += `<g data-part="dragons">
      <path d="M${f(x0 - 12)} ${f(cy - 4)}l10 -5v18l-10 -5l5 -4z" fill="${mix(rib, L.outline, 0.25)}" stroke="${L.outline}" stroke-width="0.9"/>
      <path d="M${f(x1 + 12)} ${f(cy - 4)}l-10 -5v18l10 -5l-5 -4z" fill="${mix(rib, L.outline, 0.25)}" stroke="${L.outline}" stroke-width="0.9"/>
      <path d="M${f(x0)} ${f(cy - 11)}Q${f(cx)} ${f(cy - 15)} ${f(x1)} ${f(cy - 11)}V${f(cy + 9)}Q${f(cx)} ${f(cy + 5)} ${f(x0)} ${f(cy + 9)}Z" fill="${rib}" stroke="${L.outline}" stroke-width="1.1"/>
      <text x="${f(cx)}" y="${f(cy + fs * 0.32 - 1)}" text-anchor="middle" font-size="${f(fs)}" font-style="italic" font-weight="700" fill="${L.outline}">${esc(words)}</text>
      ${dragon(L, cx, cy - 34, u)}
    </g>`;
  }
  return `<g data-part="wild" aria-hidden="true">${s}</g>`;
}

/** the sea serpent: its middle at (x, y), `u` its scale */
function serpent(L: EntityPaint["land"], x: number, y: number, u: number): string {
  const body = L.serpent,
    light = L.serpentLight;
  const hump = (cx: number, r: number) => `M${f(cx - r)} ${f(y)}A${f(r)} ${f(r * 1.05)} 0 0 1 ${f(cx + r)} ${f(y)}`;
  const humps: [number, number][] = [
    [x - 30 * u, 7 * u],
    [x - 8 * u, 9 * u],
    [x + 14 * u, 7.5 * u],
  ];
  let s = "";
  for (const [cx, r] of humps) {
    s += `<path d="${hump(cx, r)}" fill="none" stroke="${L.outline}" stroke-width="${f(6.4 * u)}" stroke-linecap="round"/>
      <path d="${hump(cx, r)}" fill="none" stroke="${body}" stroke-width="${f(4.2 * u)}" stroke-linecap="round"/>
      <path d="M${f(cx - r * 0.7)} ${f(y - r * 0.55)}A${f(r * 0.9)} ${f(r * 0.9)} 0 0 1 ${f(cx + r * 0.2)} ${f(y - r * 0.98)}" fill="none" stroke="${light}" stroke-width="${f(1.1 * u)}" stroke-linecap="round"/>
      <path d="M${f(cx - r * 0.3)} ${f(y - r - 2.4 * u)}l${f(1.2 * u)} ${f(-2.2 * u)}l${f(1.2 * u)} ${f(2.2 * u)}M${f(cx + r * 0.25)} ${f(y - r - 1.8 * u)}l${f(1 * u)} ${f(-1.8 * u)}l${f(1 * u)} ${f(1.8 * u)}" fill="${light}" stroke="${L.outline}" stroke-width="${f(0.6 * u)}" stroke-linejoin="round"/>`;
  }
  // the head rising at the front, with an eye and a fin, and the tail's tip curling at the back
  const hx = x + 30 * u,
    hy = y - 12 * u;
  s += `<path d="M${f(x + 22 * u)} ${f(y)}C${f(x + 22 * u)} ${f(y - 8 * u)} ${f(hx - 6 * u)} ${f(hy - 2 * u)} ${f(hx)} ${f(hy)}" fill="none" stroke="${L.outline}" stroke-width="${f(6.4 * u)}" stroke-linecap="round"/>
    <path d="M${f(x + 22 * u)} ${f(y)}C${f(x + 22 * u)} ${f(y - 8 * u)} ${f(hx - 6 * u)} ${f(hy - 2 * u)} ${f(hx)} ${f(hy)}" fill="none" stroke="${body}" stroke-width="${f(4.2 * u)}" stroke-linecap="round"/>
    <path d="M${f(hx - 3 * u)} ${f(hy - 3.6 * u)}Q${f(hx + 8 * u)} ${f(hy - 6 * u)} ${f(hx + 10 * u)} ${f(hy + 0.5 * u)}Q${f(hx + 4 * u)} ${f(hy + 3.6 * u)} ${f(hx - 3 * u)} ${f(hy + 2.6 * u)}Z" fill="${body}" stroke="${L.outline}" stroke-width="${f(1.1 * u)}" stroke-linejoin="round"/>
    <circle cx="${f(hx + 2.6 * u)}" cy="${f(hy - 1.2 * u)}" r="${f(1 * u)}" fill="${L.foam}" stroke="${L.outline}" stroke-width="${f(0.5 * u)}"/>
    <path d="M${f(hx - 2 * u)} ${f(hy - 3.4 * u)}l${f(-2 * u)} ${f(-4.6 * u)}l${f(3.8 * u)} ${f(2.4 * u)}" fill="${light}" stroke="${L.outline}" stroke-width="${f(0.8 * u)}" stroke-linejoin="round"/>
    <path d="M${f(x - 40 * u)} ${f(y)}q${f(-3 * u)} ${f(-6 * u)} ${f(-7 * u)} ${f(-4 * u)}q${f(-2 * u)} ${f(2.5 * u)} ${f(1.5 * u)} ${f(3 * u)}" fill="none" stroke="${L.outline}" stroke-width="${f(2.2 * u)}" stroke-linecap="round"/>`;
  // the water round it: little arcs where it breaks the surface
  let ripples = "";
  for (const [cx, r] of [...humps, [x + 22 * u, 3 * u] as [number, number], [x - 40 * u, 3 * u] as [number, number]]) ripples += `M${f(cx - r - 4 * u)} ${f(y + 1.6 * u)}q${f(2 * u)} ${f(-1.6 * u)} ${f(4 * u)} 0M${f(cx + r + 0.5 * u)} ${f(y + 1.6 * u)}q${f(2 * u)} ${f(-1.6 * u)} ${f(4 * u)} 0`;
  s += `<path d="${ripples}" fill="none" stroke="${L.foam}" stroke-width="${f(1.2 * u)}" stroke-linecap="round"/><path d="${ripples}" fill="none" stroke="${L.outline}" stroke-width="${f(0.5 * u)}" stroke-linecap="round" opacity="0.6" transform="translate(0 ${f(1 * u)})"/>`;
  return `<g data-part="serpent">${s}</g>`;
}

/** a whale with its spout, its back out of the water */
function whale(L: EntityPaint["land"], x: number, y: number, u: number): string {
  const body = mix(L.seaDeep, L.outline, 0.35),
    belly = mix(L.seaDeep, L.foam, 0.45);
  return `<g data-part="whale">
    <path d="M${f(x - 20 * u)} ${f(y)}C${f(x - 18 * u)} ${f(y - 10 * u)} ${f(x + 10 * u)} ${f(y - 12 * u)} ${f(x + 18 * u)} ${f(y)}Z" fill="${body}" stroke="${L.outline}" stroke-width="${f(1.2 * u)}" stroke-linejoin="round"/>
    <path d="M${f(x - 14 * u)} ${f(y - 2 * u)}C${f(x - 8 * u)} ${f(y - 5 * u)} ${f(x + 6 * u)} ${f(y - 5 * u)} ${f(x + 12 * u)} ${f(y - 1.5 * u)}" fill="none" stroke="${belly}" stroke-width="${f(1 * u)}"/>
    <circle cx="${f(x + 10 * u)}" cy="${f(y - 4.2 * u)}" r="${f(0.9 * u)}" fill="${L.outline}"/>
    <path d="M${f(x - 20 * u)} ${f(y - 1 * u)}l${f(-6 * u)} ${f(-6 * u)}l${f(2 * u)} ${f(5.5 * u)}l${f(-5 * u)} ${f(1 * u)}z" fill="${body}" stroke="${L.outline}" stroke-width="${f(1 * u)}" stroke-linejoin="round"/>
    <path d="M${f(x + 2 * u)} ${f(y - 10 * u)}q${f(-1 * u)} ${f(-6 * u)} ${f(-5 * u)} ${f(-8 * u)}M${f(x + 2 * u)} ${f(y - 10 * u)}q${f(0)} ${f(-7 * u)} ${f(1 * u)} ${f(-10 * u)}M${f(x + 2 * u)} ${f(y - 10 * u)}q${f(1.5 * u)} ${f(-6 * u)} ${f(6 * u)} ${f(-8 * u)}" fill="none" stroke="${L.foam}" stroke-width="${f(1.5 * u)}" stroke-linecap="round"/>
    <path d="M${f(x - 26 * u)} ${f(y + 1.5 * u)}q${f(2.5 * u)} ${f(-1.6 * u)} ${f(5 * u)} 0t${f(5 * u)} 0M${f(x + 14 * u)} ${f(y + 1.5 * u)}q${f(2.5 * u)} ${f(-1.6 * u)} ${f(5 * u)} 0t${f(5 * u)} 0" fill="none" stroke="${L.foam}" stroke-width="${f(1.1 * u)}" stroke-linecap="round"/>
  </g>`;
}

/** a little dragon in flight over the mountains, a silhouette in ink with its wings up */
function dragon(L: EntityPaint["land"], x: number, y: number, u: number): string {
  const body = mix(L.flag, L.outline, 0.35);
  return `<g data-part="dragon">
    <path d="M${f(x - 10 * u)} ${f(y + 2 * u)}C${f(x - 4 * u)} ${f(y - 1 * u)} ${f(x + 4 * u)} ${f(y - 1 * u)} ${f(x + 9 * u)} ${f(y - 3 * u)}l${f(3 * u)} ${f(-1 * u)}l${f(-1 * u)} ${f(2.4 * u)}C${f(x + 4 * u)} ${f(y + 3 * u)} ${f(x - 4 * u)} ${f(y + 4 * u)} ${f(x - 10 * u)} ${f(y + 2 * u)}Z" fill="${body}" stroke="${L.outline}" stroke-width="${f(0.8 * u)}" stroke-linejoin="round"/>
    <path d="M${f(x - 2 * u)} ${f(y)}L${f(x - 8 * u)} ${f(y - 11 * u)}L${f(x - 5 * u)} ${f(y - 8 * u)}L${f(x - 3 * u)} ${f(y - 12 * u)}L${f(x - 1 * u)} ${f(y - 8 * u)}L${f(x + 2 * u)} ${f(y - 11 * u)}L${f(x + 3 * u)} ${f(y - 1 * u)}Z" fill="${body}" stroke="${L.outline}" stroke-width="${f(0.8 * u)}" stroke-linejoin="round"/>
    <path d="M${f(x - 10 * u)} ${f(y + 2 * u)}q${f(-5 * u)} ${f(1 * u)} ${f(-7 * u)} ${f(-3 * u)}l${f(-1.6 * u)} ${f(1.6 * u)}" fill="none" stroke="${L.outline}" stroke-width="${f(1 * u)}" stroke-linecap="round"/>
  </g>`;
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
    ...spotsOn(scene, "world", m),
  ];
}
/** the beacons of the places past the village that a map shows */
const spotsOn = (scene: AtlasScene, on: "world" | "mountain", m: M): AtlasBeacon[] => (scene.world.spots ?? []).filter((s) => s.on.includes(on)).map((s) => ({ id: s.id, at: [f(m.x + s.at[0] * m.k), f(m.y + s.at[1] * m.k)], go: { place: s.place }, name: s.name }));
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
  const attrs = (size: number, weight = 700) => ({ "font-size": f(size), "font-weight": weight, "font-style": "italic", fill: E.text, stroke: E.halo, "stroke-width": f(size * 0.3), "stroke-linejoin": "round", "paint-order": "stroke" });
  const lh = fs * 1.05;
  // the houses of the village in the units of the map, with a little room round them: a name is set beside them, never over one (the frames of the screen may be read before the
  // page has come to rest, so this is asked in the units of the map, 24.12.2026)
  // they are read from what is drawn (the houses, the sketches of the sites, the camp, the sandbox and the bridges: the things of the map kept off), in the units of the map
  const map = g.parentElement;
  const houses: Box[] = [];
  if (map)
    for (const h of map.querySelectorAll<SVGGraphicsElement>(':scope > g[data-ob="box"]')) {
      if (typeof h.getBBox !== "function") continue;
      const r = h.getBBox();
      if (r.width > 0 && r.height > 0) houses.push({ x0: r.x - 0.3, x1: r.x + r.width + 0.3, y0: r.y - 0.3, y1: r.y + r.height + 0.3 });
    }
  /** the places round b for a name of the size given, the ones clear of the things drawn first; `clear` tells whether there is one at all. `own`: places on the ground of the place itself */
  const placesFor = (el: SVGTextElement, text: string, size: number, b: Box, own: (s: number) => Cand[] = () => []): { all: Cand[]; clear: Cand[] } => {
    const measured = typeof el.getComputedTextLength === "function" ? el.getComputedTextLength() : 0;
    const wide = measured > 0 ? measured : text.length * size * 0.62;
    const frame = ([x, y, a]: Cand): Box => {
      const x0 = a === "middle" ? x - wide / 2 : a === "end" ? x - wide : x;
      return { x0, x1: x0 + wide, y0: y - size * 0.95, y1: y + size * 0.35 };
    };
    // how much of the things drawn a place would cover (0 when it is clear of them all)
    const covers = (c: Cand) => {
      const r = frame(c);
      return houses.reduce((sum, h) => sum + Math.max(0, Math.min(r.x1, h.x1) - Math.max(r.x0, h.x0)) * Math.max(0, Math.min(r.y1, h.y1) - Math.max(r.y0, h.y0)), 0);
    };
    // round the square of the village the houses stand close: the places a line farther out (above and below it, past the houses at its sides) are offered too
    const near = around(b, 1, size, size * 1.05, size * 0.4);
    const far = around(b, 1, size, size * 1.05, size * 1.5);
    const all = near.map((c) => ({ c, n: covers(c) })).sort((a, z) => a.n - z.n).map((x) => x.c);
    // a name stays on the map, inside its frame (the castle's name is not set up in the margin of the page)
    const F = scene.world.frame;
    const onMap = (c: Cand) => frame(c).x0 >= F.x0 && frame(c).x1 <= F.x1 && frame(c).y0 >= F.z0 && frame(c).y1 <= F.z1;
    // a name stands by its own place, so it is read as its name (the coordinator's word of 24.12.2026: the castle's name stood over the camp): the places are taken nearest first, and
    // none farther than a line or two from the place's edge
    const away = (c: Cand) => {
      const r = frame(c);
      return Math.hypot(Math.max(b.x0 - r.x1, 0, r.x0 - b.x1), Math.max(b.y0 - r.y1, 0, r.y0 - b.y1));
    };
    const byNear = (list: Cand[]) => list.filter((c) => away(c) <= size * 1.6).sort((p, q) => away(p) - away(q));
    const fits = (c: Cand) => frame(c).x0 >= b.x0 && frame(c).x1 <= b.x1;
    const mine = own(size).filter((c) => onMap(c) && covers(c) === 0);
    const clear = byNear([...near, ...far].filter((c) => onMap(c) && covers(c) === 0));
    // where the houses stand close all round (the square of the village on a phone), the name is written on its own ground, along its upper edge, as on an old map: its beacon
    // stands in its middle, below the name
    const inside: Cand[] = [[(b.x0 + b.x1) / 2, b.y0 + size * 1.05, "middle"]];
    return { all, clear: [...mine, ...(clear.length ? clear : inside.filter((c) => fits(c) && covers(c) === 0))] };
  };
  const put = (id: string, text: string, size: number, b: Box, weight?: number, own?: (s: number) => Cand[], floor?: string) => {
    const el = makeText(g, [text], attrs(size, weight), lh);
    el.setAttribute("data-for", id);
    // a name that may be written on the ground of its place (the castle on its court): a label inside its own floor (core.ts `labelHits`)
    if (floor) {
      el.setAttribute("data-inside", "");
      el.setAttribute("data-owner", floor);
    }
    const ruler = el as unknown as SVGTextElement;
    // the name keeps its size where a place clear of the houses is found round it; else it is made a little smaller (on a phone the houses stand close round the square), and only
    // when no size finds one is it set where it covers the least of them. the measure of the screen is then asked only among the clear places
    for (const k of [1, 0.86, 0.74]) {
      const s = size * k;
      el.setAttribute("font-size", String(f(s)));
      el.setAttribute("stroke-width", String(f(s * 0.3)));
      const { clear } = placesFor(ruler, text, s, b, own);
      if (clear.length) {
        place(svg, el, clear, 2);
        return;
      }
    }
    el.setAttribute("font-size", String(f(size)));
    el.setAttribute("stroke-width", String(f(size * 0.3)));
    place(svg, el, placesFor(ruler, text, size, b, own).all.slice(0, 1), 2);
  };
  const q = (r: AtlasRect): Box => ({ x0: r.x0, x1: r.x1, y0: r.z0, y1: r.z1 });
  // the castle's name on its court, above the keep, inside the walls (the band of the wall lies half over the edge of the court)
  const C = w.court,
    wall = Math.max(0.9, (C.x1 - C.x0) * 0.05);
  put("castle", words.castleTab, fs * 1.25, { ...q(w.terrace), pref: "above" }, 700, (s) => [[(C.x0 + C.x1) / 2, C.z0 + wall * 0.7 + s * 0.95, "middle"]], "castle-court");
  put("village", words.villageTab, fs * 1.25, q(w.square));
  put("camp", phone ? words.campShort : words.camp, fs, q(w.camp), 600);
  const sand = w.sand.reduce((b, r) => ({ x0: Math.min(b.x0, r.x0), x1: Math.max(b.x1, r.x1), y0: Math.min(b.y0, r.z0), y1: Math.max(b.y1, r.z1) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity } as Box);
  put("sandbox", words.sandbox ?? "", fs, sand, 600);
  // (the gate of the dragons is here the whole of their settlement, and has its name)
  for (const spot of w.spots ?? []) {
    const home = spot.place === "dragons";
    if (spot.on.includes("world")) spotLabel(svg, g, fs * (home ? 1.2 : 1), { ...spot, name: home ? (words.mountain ?? spot.name) : spot.name }, E);
  }
}
