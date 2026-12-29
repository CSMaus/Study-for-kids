import type { AtlasRect, AtlasWorld } from "@kit/components/castle-atlas";
import { MOAT_WATER, TERRACE, WX, WZ } from "@/castle/outer/castle/data";
import { CASTLE_AT, CASTLE_HALF, GATE_OFFSET_Z, toWorld } from "@/castle/outer/place";
import { BRIDGES, CAMP_YARD, PATH, RINGS, RIVER } from "@/castle/outer/site/data";
import type { Progress } from "@/lessons/engine";
import { siteSizeOf } from "@/lessons/topics/plots";
import { WORLD_SEEN, atlasWild, onPage } from "./atlasWild";
import { BUILD_PLOTS, ROADS, VILLAGE_BOUNDS, VILLAGE_LAND, squareRect, woodTrees } from "./villageMap";

/** the trees of the wood, by the size of the sites they keep off (all the progress they hang on): they are placed by tries, too slow for the moment the atlas opens */
const TREES = new Map<string, [number, number][]>();
export const treesOf = (progress: Progress): [number, number][] => {
  const key = siteSizeOf(progress).join("x");
  const kept = TREES.get(key);
  if (kept) return kept;
  const made = woodTrees(progress).map((t) => [t.at[0], t.at[1]] as [number, number]);
  TREES.set(key, made);
  return made;
};

/**
 * the whole world as the page of the whole map in the atlas draws it (the owner's decision of 23.12.2026, "Атлас, следующая версия"): the castle with its moat and its bridge in the north, the river
 * with its bridges, the camp beyond it, the village with its roads, its square, its sand and its wood in the south. all in blocks of the world (x to the east, z to the south), from the
 * world's own data, so the map looks like the world.
 */

/** the room of lawn round what the page shows, in blocks */
const MARGIN = 3;
/** how far south of the gate the hero is set down, on the road past the moat (as src/lib/worldPlaces.ts) */
const GATE_ROAD = 13;

const castleRect = (x0: number, x1: number, z0: number, z1: number): AtlasRect => {
  const [a, b] = [toWorld(x0, z0), toWorld(x1, z1)];
  return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
};
const half = (x: readonly [number, number], z: readonly [number, number]): AtlasRect => ({ x0: x[0] - 0.5, x1: x[1] + 0.5, z0: z[0] - 0.5, z1: z[1] + 0.5 });

export function atlasWorld(progress: Progress, hero: { x: number; z: number } | null, inCastle: boolean): AtlasWorld {
  const near: AtlasRect = {
    x0: Math.min(CASTLE_AT.x - CASTLE_HALF.x, VILLAGE_BOUNDS.x0) - MARGIN,
    x1: Math.max(CASTLE_AT.x + CASTLE_HALF.x, VILLAGE_BOUNDS.x1, CAMP_YARD.x[1]) + MARGIN,
    z0: CASTLE_AT.z - CASTLE_HALF.z - MARGIN,
    z1: VILLAGE_BOUNDS.z1 + MARGIN,
  };
  // with the mountain of the dragons and the sea (the new look) the map goes on to them
  const wild = atlasWild();
  const frame: AtlasRect = wild ? { x0: WORLD_SEEN.x0, x1: WORLD_SEEN.x1, z0: near.z0, z1: Math.max(near.z1, WORLD_SEEN.z1) } : near;
  const gate = toWorld(0, GATE_OFFSET_Z);
  const moatOut = MOAT_WATER.reduce((z, w) => Math.max(z, w.z1), 0);
  const inFrame = (x: number, z: number) => x > frame.x0 && x < frame.x1 && z > frame.z0 && z < frame.z1;
  const castle = castleRect(-CASTLE_HALF.x, CASTLE_HALF.x, -CASTLE_HALF.z, CASTLE_HALF.z);
  const land = toWorld(0, GATE_OFFSET_Z + GATE_ROAD);
  return {
    frame,
    water: [...RIVER.map((r) => ({ x0: Math.max(r.x0, frame.x0), x1: Math.min(r.x1, frame.x1), z0: r.z0, z1: r.z1 })).filter((r) => r.x0 < r.x1), ...MOAT_WATER.map((r) => castleRect(r.x0, r.x1, r.z0, r.z1))],
    terrace: castleRect(-TERRACE.x, TERRACE.x, -TERRACE.z, TERRACE.z),
    court: castleRect(-WX, WX, -WZ, WZ),
    towers: RINGS.map((r) => ({ at: toWorld(r.at[0], r.at[1]), r: r.radius })),
    gateBridge: { x0: gate[0] - 2, x1: gate[0] + 2, z0: CASTLE_AT.z + TERRACE.z, z1: CASTLE_AT.z + moatOut + 0.5 },
    path: [...PATH.points, gate],
    roads: ROADS.map((road) => half(road.x, road.z)),
    square: squareRect(),
    bridges: BRIDGES.map((one) => half(one.x, one.z)),
    sand: BUILD_PLOTS.map((plot) => half(plot.x, plot.z)),
    camp: half(CAMP_YARD.x, CAMP_YARD.z),
    trees: treesOf(progress).filter(([x, z]) => inFrame(x, z)),
    castle: [CASTLE_AT.x, CASTLE_AT.z],
    castleLand: land,
    village: VILLAGE_LAND,
    hero: inCastle ? [CASTLE_AT.x, CASTLE_AT.z] : hero && inFrame(hero.x, hero.z) ? onPage(hero.x, hero.z) : null,
    wild,
    heroAtCastle: !inCastle && !!hero && hero.x >= castle.x0 && hero.x <= castle.x1 && hero.z >= castle.z0 && hero.z <= castle.z1 + GATE_ROAD,
  };
}
